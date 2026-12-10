import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const SCENES_DIR = path.resolve(
  process.env.EXCALIDRAW_AI_DATA_DIR || path.join(process.cwd(), "ai-server/.data"),
  "scenes",
);
fs.mkdirSync(SCENES_DIR, { recursive: true });

const id = () => randomUUID().slice(0, 22);
const seed = () => Math.floor(Math.random() * 2_000_000_000);

function base(type, props, index) {
  const now = Date.now();
  return {
    id: id(),
    type,
    x: 0,
    y: 0,
    width: 100,
    height: 60,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index,
    roundness: type === "rectangle" ? { type: 3 } : null,
    seed: seed(),
    version: 1,
    versionNonce: seed(),
    isDeleted: false,
    boundElements: null,
    updated: now,
    created: now,
    link: null,
    locked: false,
    ...props,
  };
}

export function rectangle(label, x, y, index, palette = {}) {
  const rect = base(
    "rectangle",
    {
      x,
      y,
      width: 170,
      height: 70,
      strokeColor: palette.stroke || "#1971c2",
      backgroundColor: palette.fill || "#a5d8ff",
    },
    index,
  );
  const text = base(
    "text",
    {
      x: x + 12,
      y: y + 22,
      width: 146,
      height: 26,
      strokeColor: "#1e1e1e",
      backgroundColor: "transparent",
      roundness: null,
      text: label,
      originalText: label,
      fontSize: 18,
      fontFamily: 5,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: rect.id,
      autoResize: true,
      lineHeight: 1.25,
      labelPosition: null,
    },
    `z${index}`,
  );
  rect.boundElements = [{ type: "text", id: text.id }];
  return [rect, text];
}

export function arrow(from, to, index) {
  const startX = from.x + from.width;
  const startY = from.y + from.height / 2;
  const endX = to.x;
  const endY = to.y + to.height / 2;
  return base(
    "arrow",
    {
      x: startX,
      y: startY,
      width: Math.max(1, endX - startX),
      height: endY - startY,
      points: [
        [0, 0],
        [endX - startX, endY - startY],
      ],
      endArrowhead: "arrow",
      startArrowhead: null,
      roundness: null,
      strokeColor: "#495057",
      elbowed: false,
    },
    index,
  );
}

export function parseMermaid(mermaid) {
  const lines = String(mermaid || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const first = lines.shift() || "flowchart LR";
  const direction = /TD|TB|top/i.test(first) ? "TD" : "LR";
  const nodes = new Map();
  const edges = [];

  const parseNode = (token) => {
    const clean = token.trim().split("|").pop().trim();
    const match = clean.match(/^([A-Za-z0-9_-]+)(?:[\[({](.*)[\])}])?$/);
    if (!match) return null;
    const nodeId = match[1];
    const label = (match[2] || nodeId).trim();
    if (!nodes.has(nodeId)) nodes.set(nodeId, { id: nodeId, label });
    return nodes.get(nodeId);
  };

  for (const line of lines) {
    if (/^style |^classDef |^linkStyle /.test(line)) continue;
    const match = line.match(/(.+?)\s*(?:-->\s*(?:\|[^|]*\|)?\s*|---)\s*(.+)$/);
    if (!match) {
      parseNode(line);
      continue;
    }
    const from = parseNode(match[1]);
    const to = parseNode(match[2]);
    if (from && to) edges.push({ from: from.id, to: to.id });
  }

  if (!nodes.size) {
    const fallback = parseNode("A[开始] --> B[结束]");
    return { direction, nodes: fallback ? [fallback] : [], edges: [] };
  }
  return { direction, nodes: [...nodes.values()], edges };
}

export function sceneFromMermaid(name, mermaid) {
  const parsed = parseMermaid(mermaid);
  const elements = [];
  const palette = ["#a5d8ff", "#b2f2bb", "#ffec99", "#e5dbff", "#ffc9c9"];
  const placed = new Map();
  parsed.nodes.forEach((node, i) => {
    const col = parsed.direction === "TD" ? i % 3 : Math.floor(i / 3);
    const row = parsed.direction === "TD" ? Math.floor(i / 3) : i % 3;
    const x = 160 + col * 240;
    const y = 120 + row * 170;
    const rects = rectangle(node.label, x, y, `n${i}`, {
      fill: palette[i % palette.length],
      stroke: "#1e1e1e",
    });
    placed.set(node.id, rects[0]);
    elements.push(...rects);
  });
  parsed.edges.forEach((edge, i) => {
    const from = placed.get(edge.from);
    const to = placed.get(edge.to);
    if (from && to) elements.push(arrow(from, to, `e${i}`));
  });

  return {
    type: "excalidraw",
    version: 2,
    source: "excalidraw-ai-server",
    elements,
    appState: { viewBackgroundColor: "#ffffff" },
    files: {},
  };
}

const safeName = (name) =>
  String(name || "scene")
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
    .slice(0, 60) || "scene";

const scenePath = (name) =>
  path.join(SCENES_DIR, `${safeName(name)}.excalidraw`);

export function listScenes() {
  return fs
    .readdirSync(SCENES_DIR)
    .filter((file) => file.endsWith(".excalidraw"))
    .map((file) => ({
      name: file.replace(/\.excalidraw$/, ""),
      path: path.join(SCENES_DIR, file),
      modified: fs.statSync(path.join(SCENES_DIR, file)).mtimeMs,
    }))
    .sort((a, b) => b.modified - a.modified);
}

export function readScene(name) {
  const target = scenePath(name);
  if (!fs.existsSync(target)) throw new Error(`场景不存在: ${name}`);
  return JSON.parse(fs.readFileSync(target, "utf8"));
}

export function writeScene(name, scene) {
  fs.writeFileSync(scenePath(name), JSON.stringify(scene, null, 2));
  return { name: safeName(name), elements: scene.elements?.length || 0 };
}

export function deleteScene(name) {
  const target = scenePath(name);
  if (!fs.existsSync(target)) throw new Error(`场景不存在: ${name}`);
  fs.unlinkSync(target);
  return { name: safeName(name), deleted: true };
}

export function renameScene(from, to) {
  const source = scenePath(from);
  if (!fs.existsSync(source)) throw new Error(`场景不存在: ${from}`);

  const nextName = String(to || "").trim();
  if (!nextName) throw new Error("新页面名称不能为空");

  const target = scenePath(nextName);
  if (path.resolve(source) === path.resolve(target)) {
    return { name: safeName(nextName), renamed: false };
  }
  if (fs.existsSync(target)) throw new Error(`场景已存在: ${nextName}`);

  // 顺带同步画布里存的名称，避免重命名后画布标题还是旧值
  const scene = JSON.parse(fs.readFileSync(source, "utf8"));
  if (
    scene.appState &&
    typeof scene.appState === "object" &&
    "name" in scene.appState
  ) {
    scene.appState = { ...scene.appState, name: nextName };
  }

  fs.writeFileSync(target, JSON.stringify(scene, null, 2));
  fs.unlinkSync(source);
  return { name: safeName(nextName), renamed: true };
}

export function createEmptyScene(name) {
  const scene = {
    type: "excalidraw",
    version: 2,
    source: "excalidraw-ai-server",
    elements: [],
    appState: { viewBackgroundColor: "#ffffff" },
    files: {},
  };
  return writeScene(name, scene);
}

export function applySceneOperations(name, operations) {
  const scene = readScene(name);
  const list = Array.isArray(operations) ? operations : [];
  for (const op of list) {
    if (op.type === "delete") {
      scene.elements = scene.elements.filter((el) => el.id !== op.id);
    } else if (op.type === "update") {
      scene.elements = scene.elements.map((el) =>
        el.id === op.id
          ? {
              ...el,
              ...(op.changes || {}),
              version: (el.version || 1) + 1,
              updated: Date.now(),
            }
          : el,
      );
    } else if (op.type === "add") {
      const template = base(
        op.element?.type || "rectangle",
        op.element || {},
        `x${id()}`,
      );
      scene.elements.push(template);
    }
  }
  return writeScene(name, scene);
}
