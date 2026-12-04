import { requireAiEnabled, requireWritable } from "./config.mjs";
import { callDiagram } from "./providers.mjs";
import {
  applySceneOperations,
  createEmptyScene,
  deleteScene,
  listScenes,
  readScene,
  sceneFromMermaid,
  writeScene,
} from "./scenes.mjs";

const SERVER_INFO = { name: "excalidraw-local-ai", version: "1.0.0" };

const TOOL_DEFINITIONS = [
  {
    name: "list_scenes",
    description: "列出本地 Excalidraw 场景文件。",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_scene",
    description: "新建一个空白 Excalidraw 场景。",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "场景名称" } },
      required: ["name"],
    },
  },
  {
    name: "read_scene",
    description: "读取指定场景的完整 Excalidraw JSON。",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
    },
  },
  {
    name: "delete_scene",
    description: "删除指定场景文件（不可恢复）。",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
    },
  },
  {
    name: "write_scene",
    description: "用完整的 Excalidraw JSON 覆盖写入场景。",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" }, scene: { type: "object" } },
      required: ["name", "scene"],
    },
  },
  {
    name: "generate_diagram",
    description:
      "用自然语言生成可编辑的 Excalidraw 场景。模型先产出 Mermaid，再由本地转换器生成矩形/文本/箭头。",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string" },
        name: { type: "string", description: "可选，保存为指定场景名" },
      },
      required: ["prompt"],
    },
  },
  {
    name: "apply_edits",
    description: "对场景执行 update/delete/add 操作。",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        operations: { type: "array", items: { type: "object" } },
      },
      required: ["name", "operations"],
    },
  },
];

const READ_TOOLS = new Set(["list_scenes", "read_scene"]);
const WRITE_TOOLS = new Set([
  "create_scene",
  "write_scene",
  "delete_scene",
  "generate_diagram",
  "apply_edits",
]);

const textContent = (text) => [
  {
    type: "text",
    text: typeof text === "string" ? text : JSON.stringify(text, null, 2),
  },
];

async function callTool(name, args) {
  switch (name) {
    case "list_scenes":
      return textContent(listScenes());
    case "create_scene":
      return textContent(createEmptyScene(args.name));
    case "read_scene":
      return textContent(readScene(args.name));
    case "write_scene": {
      const saved = writeScene(args.name, args.scene);
      return textContent(saved);
    }
    case "delete_scene":
      return textContent(deleteScene(args.name));
    case "generate_diagram": {
      const mermaid = await callDiagram([
        { role: "user", content: args.prompt },
      ]);
      const scene = sceneFromMermaid(args.name || args.prompt, mermaid);
      const saved = writeScene(args.name || "mcp-diagram", scene);
      return textContent({ ...saved, mermaid, scene });
    }
    case "apply_edits":
      return textContent(applySceneOperations(args.name, args.operations));
    default:
      throw new Error(`未知工具: ${name}`);
  }
}

export async function handleMcpRequest(payload) {
  const { id, method, params } = payload || {};
  const reply = (result) => ({ jsonrpc: "2.0", id, result });

  switch (method) {
    case "initialize":
      return reply({
        protocolVersion: params?.protocolVersion || "2025-03-26",
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOL_DEFINITIONS });
    case "tools/call": {
      try {
        const toolName = params?.name;
        if (!READ_TOOLS.has(toolName)) requireAiEnabled();
        if (WRITE_TOOLS.has(toolName)) requireWritable();
        const result = await callTool(toolName, params?.arguments || {});
        return reply({ content: result });
      } catch (error) {
        return reply({
          content: textContent(`错误: ${error.message}`),
          isError: true,
        });
      }
    }
    default:
      if (String(method || "").startsWith("notifications/")) return null;
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}
