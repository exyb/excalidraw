import { loadConfig } from "./config.mjs";
import { mockBeautify, mockCode, mockEdit, mockMermaid } from "./mock.mjs";

const json = async (res) => {
  const text = await res.text();
  if (!res.ok)
    throw new Error(`AI provider ${res.status}: ${text.slice(0, 500)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`AI provider returned non-JSON: ${text.slice(0, 200)}`);
  }
};

export function normalizeMessages(messages) {
  return (messages || [])
    .filter((m) => m && m.content)
    .map((m) => ({
      role:
        m.role === "assistant"
          ? "assistant"
          : m.role === "system"
          ? "system"
          : "user",
      content: String(m.content),
    }));
}

function withBase(baseUrl, suffix) {
  return `${String(baseUrl || "").replace(/\/+$/, "")}${suffix}`;
}

async function openAIText(config, messages) {
  const res = await fetch(withBase(config.baseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: normalizeMessages(messages),
    }),
  });
  const data = await json(res);
  return data.choices?.[0]?.message?.content || "";
}

async function anthropicText(config, messages) {
  const normalized = normalizeMessages(messages);
  const system = normalized
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const chat = normalized
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));
  const res = await fetch(withBase(config.baseUrl, "/messages"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 4096,
      ...(system ? { system } : {}),
      messages: chat,
    }),
  });
  const data = await json(res);
  return data.content?.map((part) => part.text || "").join("") || "";
}

async function geminiText(config, messages) {
  const contents = normalizeMessages(messages)
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
  const system = normalizeMessages(messages)
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const url = withBase(
    config.baseUrl,
    `/v1beta/models/${encodeURIComponent(
      config.model,
    )}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
  );
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    }),
  });
  const data = await json(res);
  return (
    data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ||
    ""
  );
}

export async function callText(messages) {
  const config = loadConfig();
  if (config.provider === "mock") return "";
  if (!config.apiKey)
    throw new Error("尚未配置 AI API Key，请先在 AI 设置中填写。");
  switch (config.provider) {
    case "anthropic":
      return anthropicText(config, messages);
    case "gemini":
      return geminiText(config, messages);
    case "openai":
    case "grok":
    case "openrouter":
      return openAIText(config, messages);
    default:
      throw new Error(`不支持的 provider: ${config.provider}`);
  }
}

export async function callTextWithFallback(messages, fallback) {
  try {
    const output = await callText(messages);
    return output?.trim() ? output : fallback();
  } catch (error) {
    console.warn("[ai-server] provider fallback:", error.message);
    return fallback();
  }
}

export function chatFallback(messages) {
  const last = [...(messages || [])]
    .reverse()
    .find((m) => m && m.role === "user" && m.content);
  const prompt = String(last?.content || "你好").slice(0, 60);
  return `（离线演示模式）已收到「${prompt}」。当前未配置真实模型，可继续描述想如何调整画布中的图形；配置 API Key 后即可获得完整的对话回复。`;
}

export async function callChat(messages) {
  return callTextWithFallback(
    [
      {
        role: "system",
        content:
          "You are a helpful Excalidraw AI copilot. Reply concisely in the user's language and help them reason about or improve their diagram.",
      },
      ...normalizeMessages(messages),
    ],
    () => chatFallback(messages),
  );
}

export async function callDiagram(prompt) {
  return callTextWithFallback(
    [
      { role: "system", content: "Return only valid Mermaid diagram code." },
      ...normalizeMessages(prompt),
    ],
    () => mockMermaid(Array.isArray(prompt) ? prompt.at(-1)?.content : prompt),
  );
}

export async function callEdit(prompt, elements) {
  const fallback = () =>
    mockEdit(Array.isArray(prompt) ? prompt.at(-1)?.content : prompt, elements);
  const raw = await callTextWithFallback(
    [
      {
        role: "system",
        content:
          'Return strict JSON: {"reply":"...","operations":[{"type":"update","id":"...","changes":{}}]}. No prose.',
      },
      ...normalizeMessages(prompt),
      {
        role: "user",
        content: `Current scene elements:\n${JSON.stringify(elements)}`,
      },
    ],
    () => JSON.stringify(fallback()),
  );
  try {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return fallback();
  }
}

export async function callCode(texts, image) {
  return callTextWithFallback(
    [
      { role: "system", content: "Return only responsive single-file HTML." },
      {
        role: "user",
        content: `Texts: ${JSON.stringify(
          texts || [],
        )}\nImage data URL length: ${image?.length || 0}`,
      },
    ],
    () => mockCode((texts || []).join(" ")),
  );
}

export async function callImage(prompt, imageDataURL) {
  const config = loadConfig();
  if (config.provider === "mock" || !config.apiKey) return mockBeautify(prompt);

  try {
    if (config.provider === "gemini") {
      const url = withBase(
        config.baseUrl,
        `/v1beta/models/${encodeURIComponent(
          config.imageModel || "imagen-3.0-generate-002",
        )}:predict?key=${encodeURIComponent(config.apiKey)}`,
      );
      const data = await json(
        await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instances: [{ prompt }],
            parameters: { sampleCount: 1 },
          }),
        }),
      );
      const b64 = data.predictions?.[0]?.bytesBase64Encoded;
      if (b64) return `data:image/png;base64,${b64}`;
    } else if (config.provider === "openai") {
      const form = new FormData();
      const match = String(imageDataURL || "").match(
        /^data:image\/(\w+);base64,(.+)$/,
      );
      const png = match
        ? Buffer.from(match[2], "base64")
        : Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wFjP0kAAAAASUVORK5CYII=",
            "base64",
          );
      form.append("model", config.imageModel || "gpt-image-1");
      form.append("prompt", prompt);
      form.append("size", "1024x1024");
      if ((config.imageModel || "").startsWith("gpt-image")) {
        form.append(
          "image[]",
          new Blob([png], { type: "image/png" }),
          "sketch.png",
        );
      } else {
        form.append(
          "image",
          new Blob([png], { type: "image/png" }),
          "sketch.png",
        );
      }
      const data = await json(
        await fetch(withBase(config.baseUrl, "/images/edits"), {
          method: "POST",
          headers: { Authorization: `Bearer ${config.apiKey}` },
          body: form,
        }),
      );
      const b64 = data.data?.[0]?.b64_json || data.data?.[0]?.url;
      if (b64)
        return b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;
    }
  } catch (error) {
    console.warn(
      "[ai-server] image generation failed, using mock:",
      error.message,
    );
  }
  return mockBeautify(prompt);
}

/* -------------------------------------------------------------------------- */
/* Native upstream streaming (reasoning + answer deltas)                       */
/* -------------------------------------------------------------------------- */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Incremental SSE frame parser: hands each complete `data:` payload to `onData`
 * as soon as its terminating blank line (or end of stream) arrives.
 */
function createSSEParser(onData) {
  let buffer = "";
  let dataLines = [];
  const flush = () => {
    if (dataLines.length) {
      onData(dataLines.join("\n"));
      dataLines = [];
    }
  };
  return (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.search(/\r?\n/)) !== -1) {
      let line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + (buffer[newline] === "\r" ? 2 : 1));
      line = line.replace(/\r$/, "");
      if (!line.trim()) {
        flush();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      }
    }
  };
}

async function readSSEStream(res, onData) {
  if (!res.body) {
    throw new Error("AI provider returned no stream body");
  }
  const parser = createSSEParser(onData);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      parser(decoder.decode(value, { stream: true }));
    }
    parser(decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

/**
 * Streams an OpenAI-compatible `/chat/completions` response. Providers such as
 * OpenAI-compatible MaaS gateways emit `delta.reasoning_content` for the model's
 * thinking and `delta.content` for the final answer; both are forwarded live.
 */
async function openAIStream(config, messages, handlers) {
  const res = await fetch(withBase(config.baseUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: normalizeMessages(messages),
      stream: true,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI provider ${res.status}: ${text.slice(0, 500)}`);
  }

  // Some OpenAI-compatible gateways ignore `stream: true` and reply with JSON.
  if (!(res.headers.get("content-type") || "").includes("text/event-stream")) {
    const data = await json(res);
    const message = data.choices?.[0]?.message || {};
    const reasoning = message.reasoning_content ?? message.reasoning;
    if (typeof reasoning === "string" && reasoning) {
      handlers.onReasoning?.(reasoning);
    }
    const content = message.content || "";
    if (content) {
      handlers.onContent?.(content);
    }
    return content;
  }

  let full = "";
  await readSSEStream(res, (data) => {
    if (data === "[DONE]") {
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    const choice = parsed.choices?.[0] || {};
    const delta = choice.delta || choice.message || {};
    const reasoning = delta.reasoning_content ?? delta.reasoning;
    if (typeof reasoning === "string" && reasoning) {
      handlers.onReasoning?.(reasoning);
    }
    if (typeof delta.content === "string" && delta.content) {
      full += delta.content;
      handlers.onContent?.(delta.content);
    }
  });
  return full;
}

async function anthropicStream(config, messages, handlers) {
  const normalized = normalizeMessages(messages);
  const system = normalized
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const chat = normalized
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));
  const res = await fetch(withBase(config.baseUrl, "/messages"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 4096,
      stream: true,
      ...(system ? { system } : {}),
      messages: chat,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI provider ${res.status}: ${text.slice(0, 500)}`);
  }
  let full = "";
  await readSSEStream(res, (data) => {
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    const delta = parsed.delta || {};
    if (delta.type === "thinking_delta" && delta.thinking) {
      handlers.onReasoning?.(delta.thinking);
    } else if (delta.type === "text_delta" && delta.text) {
      full += delta.text;
      handlers.onContent?.(delta.text);
    }
  });
  return full;
}

async function geminiStream(config, messages, handlers) {
  const normalized = normalizeMessages(messages);
  const contents = normalized
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
  const system = normalized
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const url = withBase(
    config.baseUrl,
    `/v1beta/models/${encodeURIComponent(
      config.model,
    )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`,
  );
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI provider ${res.status}: ${text.slice(0, 500)}`);
  }
  let full = "";
  await readSSEStream(res, (data) => {
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    for (const part of parsed.candidates?.[0]?.content?.parts || []) {
      if (!part.text) {
        continue;
      }
      if (part.thought) {
        handlers.onReasoning?.(part.text);
      } else {
        full += part.text;
        handlers.onContent?.(part.text);
      }
    }
  });
  return full;
}

const chunkText = (text, size) =>
  String(text || "").match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) || [];

async function mockStream(messages, handlers) {
  const last = [...(messages || [])]
    .reverse()
    .find((m) => m && m.role === "user" && m.content);
  const prompt = String(last?.content || "你好").slice(0, 60);
  const reasoning = `正在理解「${prompt}」，梳理关键要求并组织简明的回复。`;
  const content = `（离线演示模式）已收到「${prompt}」。配置真实模型后可看到逐字的思考与回复。`;
  for (const delta of chunkText(reasoning, 6)) {
    handlers.onReasoning?.(delta);
    await sleep(30);
  }
  handlers.onPhase?.("replying");
  for (const delta of chunkText(content, 8)) {
    handlers.onContent?.(delta);
    await sleep(16);
  }
  return content;
}

/**
 * Calls the configured provider with native streaming. Emits reasoning and
 * answer deltas as they arrive and resolves with the full answer text.
 */
export async function streamText(messages, handlers = {}) {
  const config = loadConfig();
  if (config.provider === "mock") {
    return mockStream(messages, handlers);
  }
  if (!config.apiKey) {
    throw new Error("尚未配置 AI API Key，请先在 AI 设置中填写。");
  }
  switch (config.provider) {
    case "anthropic":
      return anthropicStream(config, messages, handlers);
    case "gemini":
      return geminiStream(config, messages, handlers);
    case "openai":
    case "grok":
    case "openrouter":
      return openAIStream(config, messages, handlers);
    default:
      throw new Error(`不支持的 provider: ${config.provider}`);
  }
}
