import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "excalidraw-ai-test-"));
fs.mkdirSync(path.join(tempDir, "ai-server", ".data"), { recursive: true });
process.chdir(tempDir);

const configLib = await import("../lib/config.mjs");
const mockLib = await import("../lib/mock.mjs");
const scenesLib = await import("../lib/scenes.mjs");
const mcpLib = await import("../lib/mcp.mjs");
const streamingLib = await import("../lib/streaming.mjs");
const providersLib = await import("../lib/providers.mjs");

function resetConfig() {
  configLib.saveConfig({
    provider: "mock",
    model: "mock-diagram",
    imageModel: "mock-image",
    baseUrl: "",
    permissions: {
      aiEnabled: true,
      personalKeysAllowed: true,
      keyMode: "readwrite",
    },
  });
}

after(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

beforeEach(() => resetConfig());

test("配置持久化与 API Key 掩码", () => {
  configLib.saveConfig({
    provider: "openai",
    apiKey: "sk-test-12345678",
    permissions: { keyMode: "readonly" },
  });

  const config = configLib.loadConfig();
  assert.equal(config.provider, "openai");
  assert.equal(config.baseUrl, "https://api.openai.com/v1");
  assert.equal(config.permissions.keyMode, "readonly");
  assert.equal(configLib.publicConfig().keyMasked, "sk-t••••5678");
});

test("管理员权限会拦截 AI 请求与个人 Key 写入", () => {
  configLib.saveConfig({ permissions: { aiEnabled: false } });
  assert.throws(() => configLib.requireAiEnabled(), /已被管理员禁用/);

  resetConfig();
  configLib.saveConfig({ permissions: { keyMode: "readonly" } });
  assert.throws(() => configLib.requireWritable(), /只读/);

  resetConfig();
  configLib.saveConfig({ permissions: { personalKeysAllowed: false } });
  assert.throws(
    () => configLib.assertPersonalKeyAllowed({ apiKey: "sk-new" }),
    /个人 Key/,
  );
});

test("Mock 生成文本图、编辑操作与美化预览", () => {
  const mermaid = mockLib.mockMermaid("画一个登录流程");
  assert.match(mermaid, /flowchart LR/);
  assert.match(mermaid, /登录页/);

  const edit = mockLib.mockEdit("改成蓝色并放大", [
    { id: "a", type: "rectangle" },
  ]);
  assert.equal(edit.operations.length, 1);
  assert.equal(edit.operations[0].changes.backgroundColor, "#a5d8ff");
  assert.equal(edit.operations[0].changes.__scale, true);

  assert.match(mockLib.mockBeautify("登录页"), /^data:image\/svg\+xml;base64,/);
});

test("Mermaid 解析、场景读写与操作应用", () => {
  const scene = scenesLib.sceneFromMermaid(
    "arch",
    "flowchart LR\n  A[开始] --> B[结束]",
  );
  assert.ok(scene.elements.some((element) => element.type === "rectangle"));
  assert.ok(scene.elements.some((element) => element.type === "text"));
  assert.ok(scene.elements.some((element) => element.type === "arrow"));

  scenesLib.writeScene("arch", scene);
  assert.ok(scenesLib.listScenes().some((item) => item.name === "arch"));

  const rect = scenesLib
    .readScene("arch")
    .elements.find((element) => element.type === "rectangle");
  scenesLib.applySceneOperations("arch", [
    { type: "update", id: rect.id, changes: { backgroundColor: "#ffc9c9" } },
  ]);

  const updated = scenesLib
    .readScene("arch")
    .elements.find((element) => element.id === rect.id);
  assert.equal(updated.backgroundColor, "#ffc9c9");
});

test("新建页面、保存页面与删除页面（多页面基础）", () => {
  const created = scenesLib.createEmptyScene("页面A");
  assert.equal(created.name, "页面A");
  assert.equal(created.elements, 0);
  assert.ok(scenesLib.listScenes().some((item) => item.name === "页面A"));

  scenesLib.writeScene("页面A", {
    type: "excalidraw",
    version: 2,
    elements: [{ id: "e1", type: "rectangle" }],
    appState: { viewBackgroundColor: "#fff" },
    files: {},
  });
  assert.equal(scenesLib.readScene("页面A").elements[0].id, "e1");

  const deleted = scenesLib.deleteScene("页面A");
  assert.equal(deleted.deleted, true);
  assert.ok(!scenesLib.listScenes().some((item) => item.name === "页面A"));
  assert.throws(() => scenesLib.readScene("页面A"), /场景不存在/);
});

test("页面重命名（存在性、重名、空名称与画布名称同步）", () => {
  scenesLib.createEmptyScene("旧名称");
  scenesLib.writeScene("旧名称", {
    type: "excalidraw",
    version: 2,
    elements: [{ id: "e1", type: "rectangle" }],
    appState: { viewBackgroundColor: "#fff", name: "旧名称" },
    files: {},
  });

  const renamed = scenesLib.renameScene("旧名称", "新名称");
  assert.equal(renamed.renamed, true);
  assert.equal(renamed.name, "新名称");
  assert.equal(scenesLib.readScene("新名称").appState.name, "新名称");
  assert.equal(scenesLib.readScene("新名称").elements[0].id, "e1");
  assert.ok(!scenesLib.listScenes().some((item) => item.name === "旧名称"));

  assert.throws(() => scenesLib.renameScene("不存在", "其它"), /场景不存在/);
  assert.throws(() => scenesLib.renameScene("新名称", "   "), /不能为空/);

  scenesLib.createEmptyScene("已存在");
  assert.throws(() => scenesLib.renameScene("新名称", "已存在"), /场景已存在/);

  const noop = scenesLib.renameScene("新名称", "新名称");
  assert.equal(noop.renamed, false);
});

test("MCP initialize、tools/list 与 generate_diagram", async () => {
  const init = await mcpLib.handleMcpRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {},
  });
  assert.equal(init.result.serverInfo.name, "excalidraw-local-ai");

  const list = await mcpLib.handleMcpRequest({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  });
  assert.ok(list.result.tools.some((tool) => tool.name === "generate_diagram"));

  const generated = await mcpLib.handleMcpRequest({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "generate_diagram",
      arguments: { prompt: "画一个登录流程", name: "mcp-test" },
    },
  });
  assert.notEqual(generated.result.isError, true);
  assert.match(generated.result.content[0].text, /mermaid/);
});

test("Copilot 流式事件包含分块回复、编辑操作与结束标记", async () => {
  const chatEvents = await streamingLib.buildAIStreamEvents({
    messages: [{ role: "user", content: "你好" }],
    elements: null,
  });
  assert.equal(chatEvents.at(-1).type, "done");
  assert.ok(chatEvents.some((event) => event.type === "content"));
  assert.ok(!chatEvents.some((event) => event.type === "operations"));
  assert.match(chatEvents.map((e) => e.delta || "").join(""), /你好/);

  const editEvents = await streamingLib.buildAIStreamEvents({
    messages: [{ role: "user", content: "改成蓝色" }],
    elements: [{ id: "a", type: "rectangle" }],
  });
  assert.ok(editEvents.some((event) => event.type === "content"));
  assert.equal(editEvents.at(-1).type, "done");
  const operations = editEvents.find((event) => event.type === "operations");
  assert.equal(operations.operations.length, 1);
  assert.equal(operations.operations[0].changes.backgroundColor, "#a5d8ff");
});

test("Copilot 实时发出思考过程与阶段切换", async () => {
  const events = [];
  await streamingLib.emitAIStreamEvents({
    messages: [{ role: "user", content: "你好" }],
    elements: null,
    emit: (event) => events.push(event),
  });
  assert.equal(events[0].type, "phase");
  assert.equal(events[0].phase, "thinking");
  const firstReasoning = events.findIndex(
    (event) => event.type === "reasoning",
  );
  const firstContent = events.findIndex((event) => event.type === "content");
  assert.ok(firstReasoning > 0 && firstContent > firstReasoning);
  assert.ok(
    events.some(
      (event) => event.type === "phase" && event.phase === "replying",
    ),
  );
  assert.match(
    events
      .filter((event) => event.type === "reasoning")
      .map((event) => event.delta)
      .join(""),
    /你好/,
  );
  assert.equal(events.at(-1).type, "done");
});

test("OpenAI 兼容上游原生流式透传 reasoning_content 与 content", async () => {
  let receivedBody = "";
  const upstream = http.createServer((req, res) => {
    req.on("data", (chunk) => {
      receivedBody += chunk;
    });
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(
        'data: {"choices":[{"delta":{"reasoning_content":"先分析","content":""}}]}\n\n',
      );
      setTimeout(() => {
        res.write(
          'data: {"choices":[{"delta":{"reasoning_content":"再确认","content":""}}]}\n\n',
        );
        res.write('data: {"choices":[{"delta":{"content":"结果"}}]}\n\n');
        res.write("data: [DONE]\n\n");
        res.end();
      }, 10);
    });
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  try {
    const port = upstream.address().port;
    configLib.saveConfig({
      provider: "openai",
      apiKey: "sk-test",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: "fake-model",
    });
    const events = [];
    await streamingLib.emitAIStreamEvents({
      messages: [{ role: "user", content: "测试" }],
      elements: null,
      emit: (event) => events.push(event),
    });
    assert.equal(JSON.parse(receivedBody).stream, true);
    assert.deepEqual(
      events
        .filter((event) => event.type === "reasoning")
        .map((event) => event.delta),
      ["先分析", "再确认"],
    );
    assert.deepEqual(
      events
        .filter((event) => event.type === "content")
        .map((event) => event.delta),
      ["结果"],
    );
    assert.deepEqual(
      events
        .filter((event) => event.type === "phase")
        .map((event) => event.phase),
      ["thinking", "replying"],
    );
    assert.equal(events.at(-1).type, "done");
  } finally {
    upstream.close();
  }
});

test("Copilot 纯聊天在离线模式下也会给出回复", async () => {
  const reply = await providersLib.callChat([
    { role: "user", content: "这个流程合理吗" },
  ]);
  assert.match(reply, /这个流程合理吗/);
});

test("MCP 写工具遵守只读 Key 与 AI 总开关", async () => {
  configLib.saveConfig({ permissions: { keyMode: "readonly" } });
  const blocked = await mcpLib.handleMcpRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "apply_edits",
      arguments: { name: "arch", operations: [] },
    },
  });
  assert.equal(blocked.result.isError, true);
  assert.match(blocked.result.content[0].text, /只读/);

  configLib.saveConfig({
    permissions: { aiEnabled: false, keyMode: "readwrite" },
  });
  const disabled = await mcpLib.handleMcpRequest({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "generate_diagram",
      arguments: { prompt: "画一个图", name: "blocked" },
    },
  });
  assert.equal(disabled.result.isError, true);
  assert.match(disabled.result.content[0].text, /禁用/);
});
