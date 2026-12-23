import http from "node:http";
import {
  assertPersonalKeyAllowed,
  CONFIG_PATH,
  loadConfig,
  publicConfig,
  requireAiEnabled,
  requireWritable,
  saveConfig,
} from "./lib/config.mjs";
import {
  callCode,
  callDiagram,
  callEdit,
  callImage,
  callText,
} from "./lib/providers.mjs";
import { BEAUTIFY_SYSTEM, MERMAID_SYSTEM } from "./lib/prompts.mjs";
import { handleMcpRequest } from "./lib/mcp.mjs";
import { emitAIStreamEvents, splitReply } from "./lib/streaming.mjs";
import {
  createEmptyScene,
  deleteScene,
  listScenes,
  readScene,
  renameScene,
  writeScene,
} from "./lib/scenes.mjs";

const PORT = Number(process.env.PORT || 3016);
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY = 50 * 1024 * 1024;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
};

function send(res, status, body, headers = {}) {
  const payload =
    typeof body === "string" || Buffer.isBuffer(body)
      ? body
      : JSON.stringify(body);
  res.writeHead(status, {
    ...cors,
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  });
  res.end(payload);
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error("请求体过大");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const sseHeaders = {
  ...cors,
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
  "X-Ratelimit-Limit": "1000",
  "X-Ratelimit-Remaining": "999",
};

async function streamEvents(res, events, delayMs = 0) {
  res.writeHead(200, sseHeaders);
  for (const event of events) {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    if (delayMs) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  res.end();
}

function streamSSE(res, text) {
  return streamEvents(res, [
    ...splitReply(text, 160).map((delta) => ({ type: "content", delta })),
    { type: "done", finishReason: "stop" },
  ]);
}

async function route(req, res) {
  const url = new URL(
    req.url || "/",
    `http://${req.headers.host || "localhost"}`,
  );
  const path = url.pathname;

  if (req.method === "OPTIONS") return send(res, 204, "");
  if (path === "/health") return send(res, 200, { ok: true, now: Date.now() });

  if (path === "/v1/ai/config" && req.method === "GET") {
    return send(res, 200, publicConfig());
  }
  if (path === "/v1/ai/config" && req.method === "PUT") {
    const body = await readBody(req);
    assertPersonalKeyAllowed(body);
    saveConfig(body);
    return send(res, 200, publicConfig());
  }
  if (path === "/v1/ai/config/test" && req.method === "POST") {
    const config = loadConfig();
    if (config.provider === "mock") {
      return send(res, 200, {
        ok: true,
        mode: "mock",
        message: "Mock provider 无需密钥。",
      });
    }
    try {
      const reply = await callText([
        { role: "user", content: "Reply with OK only." },
      ]);
      return send(res, 200, {
        ok: true,
        message: reply?.slice(0, 80) || "连接成功",
      });
    } catch (error) {
      return send(res, 200, { ok: false, message: error.message });
    }
  }

  if (
    path === "/v1/ai/text-to-diagram/chat-streaming" &&
    req.method === "POST"
  ) {
    requireAiEnabled();
    const body = await readBody(req);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const withSystem = [
      { role: "system", content: MERMAID_SYSTEM },
      ...messages,
    ];
    const mermaid = await callDiagram(withSystem);
    return streamSSE(res, mermaid);
  }

  if (
    path === "/v1/ai/diagram-to-code/generate-streaming" &&
    req.method === "POST"
  ) {
    requireAiEnabled();
    const body = await readBody(req);
    const html = await callCode(body.texts, body.image);
    return streamSSE(res, html);
  }

  if (path === "/v1/ai/edit-diagram" && req.method === "POST") {
    requireWritable();
    const body = await readBody(req);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const elements = Array.isArray(body.elements) ? body.elements : [];
    const result = await callEdit(messages, elements);
    return send(res, 200, result);
  }

  if (path === "/v1/ai/edit-diagram/streaming" && req.method === "POST") {
    requireWritable();
    const body = await readBody(req);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const elements = Array.isArray(body.elements) ? body.elements : null;
    res.socket?.setNoDelay?.(true);
    res.writeHead(200, sseHeaders);
    await emitAIStreamEvents({
      messages,
      elements,
      emit: (event) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      },
    });
    if (!res.writableEnded) {
      res.end();
    }
    return;
  }

  if (path === "/v1/ai/beautify" && req.method === "POST") {
    requireAiEnabled();
    const body = await readBody(req);
    const prompt = `${BEAUTIFY_SYSTEM}\n\n用户要求：${
      body.prompt || "将草图美化为生产级产品界面"
    }`;
    const image = await callImage(prompt, body.image);
    return send(res, 200, { image });
  }

  if (path === "/v1/ai/mcp/scenes" && req.method === "GET") {
    return send(res, 200, { scenes: listScenes() });
  }
  if (path === "/v1/ai/mcp/scenes" && req.method === "POST") {
    requireWritable();
    const body = await readBody(req);
    try {
      return send(res, 200, createEmptyScene(body.name || "未命名页面"));
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }
  const sceneMatch = path.match(/^\/v1\/ai\/mcp\/scenes\/(.+)$/);
  if (sceneMatch && req.method === "GET") {
    try {
      return send(res, 200, readScene(decodeURIComponent(sceneMatch[1])));
    } catch (error) {
      return send(res, 404, { error: error.message });
    }
  }
  if (sceneMatch && req.method === "PATCH") {
    requireWritable();
    const from = decodeURIComponent(sceneMatch[1]);
    const body = await readBody(req);
    try {
      return send(res, 200, renameScene(from, body.name));
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }
  if (sceneMatch && (req.method === "PUT" || req.method === "POST")) {
    requireWritable();
    const name = decodeURIComponent(sceneMatch[1]);
    const body = await readBody(req);
    const scene = body.scene || body;
    try {
      return send(res, 200, writeScene(name, scene));
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }
  if (sceneMatch && req.method === "DELETE") {
    requireWritable();
    const name = decodeURIComponent(sceneMatch[1]);
    try {
      return send(res, 200, deleteScene(name));
    } catch (error) {
      return send(res, 404, { error: error.message });
    }
  }

  if (path === "/mcp") {
    if (req.method !== "POST") {
      return send(res, 405, { error: "MCP endpoint requires POST" });
    }
    const payload = await readBody(req);
    const response = await handleMcpRequest(payload);
    if (!response) return send(res, 202, "");
    return send(res, 200, response, { "Mcp-Session-Id": "local-ai-session" });
  }

  return send(res, 404, { error: `Not found: ${path}` });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((error) => {
    console.error("[ai-server]", error);
    if (!res.headersSent) {
      send(res, error.status || 500, { error: error.message });
    } else {
      res.end();
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Excalidraw AI server: http://${HOST}:${PORT}`);
  console.log(`MCP endpoint:          http://${HOST}:${PORT}/mcp`);
  console.log(`Config file:           ${CONFIG_PATH}`);
});
