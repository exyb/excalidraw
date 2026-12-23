import {
  convertToExcalidrawElements,
  newElementWith,
} from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { editDiagram, streamAI } from "./aiApi";

import type { AIMessage, AIEditOperation } from "./aiApi";

/**
 * Element fields sent to the backend and allowed back in `update` operations.
 * Keeping this list explicit stops the model from patching arbitrary element
 * internals (version counters, seeds, custom data…).
 */
const SERIALIZE_KEYS = [
  "id",
  "type",
  "x",
  "y",
  "width",
  "height",
  "angle",
  "strokeColor",
  "backgroundColor",
  "fillStyle",
  "strokeWidth",
  "strokeStyle",
  "roughness",
  "opacity",
  "text",
  "fontSize",
  "roundness",
] as const;

const ALLOWED_CHANGES = new Set<string>(SERIALIZE_KEYS);

export const slimElements = (elements: readonly any[]) =>
  elements.map((element) => {
    const slim: Record<string, unknown> = {};
    for (const key of SERIALIZE_KEYS) {
      if (element[key] !== undefined) {
        slim[key] = element[key];
      }
    }
    return slim;
  });

/**
 * Applies the operations returned by the backend to the live scene and returns
 * how many of them actually changed something.
 */
export const applyEditOperations = (
  excalidrawAPI: ExcalidrawImperativeAPI,
  operations: AIEditOperation[],
) => {
  let elements: readonly any[] = excalidrawAPI.getSceneElements();
  let changed = 0;

  for (const op of operations) {
    if (op.type === "delete" && op.id) {
      const before = elements.length;
      elements = elements.filter((element) => element.id !== op.id);
      if (elements.length !== before) {
        changed++;
      }
      continue;
    }

    if (op.type === "add" && op.element) {
      try {
        const created = convertToExcalidrawElements([op.element as any]);
        elements = [...elements, ...created];
        changed += created.length;
      } catch {
        // Ignore malformed add operations rather than corrupting the scene.
      }
      continue;
    }

    if (op.type !== "update" || !op.id || !op.changes) {
      continue;
    }

    const changes: Record<string, unknown> = { ...op.changes };
    if (changes.__scale) {
      const factor = Number(changes.width) || 1;
      changes.width = undefined;
      changes.height = undefined;
      delete changes.__scale;
      elements = elements.map((element) => {
        if (element.id !== op.id) {
          return element;
        }
        return newElementWith(element, {
          width: Math.max(10, Math.round((element.width || 100) * factor)),
          height: Math.max(10, Math.round((element.height || 60) * factor)),
        } as any);
      });
      changed++;
    }

    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (ALLOWED_CHANGES.has(key) && value !== undefined) {
        patch[key] = value;
      }
    }
    if (!Object.keys(patch).length) {
      continue;
    }

    let matched = false;
    elements = elements.map((element) => {
      if (element.id !== op.id) {
        return element;
      }
      matched = true;
      return newElementWith(element, patch as any);
    });
    if (matched) {
      changed++;
    }
  }

  const selectedElementIds = {
    ...(excalidrawAPI.getAppState().selectedElementIds || {}),
  };
  excalidrawAPI.updateScene({
    elements: elements as any,
    appState: { selectedElementIds } as any,
  });
  return changed;
};

export type EditOutcome = {
  reply: string;
  count: number;
};

/**
 * Sends a conversation to the backend, applies the resulting operations and
 * resolves with the assistant reply plus the number of applied changes.
 */
export const runEdit = async (
  excalidrawAPI: ExcalidrawImperativeAPI,
  elements: readonly any[],
  messages: AIMessage[],
): Promise<EditOutcome> => {
  const result = await editDiagram(messages, slimElements(elements));
  const count = applyEditOperations(excalidrawAPI, result.operations || []);
  return {
    reply: result.reply || `已应用 ${count} 项修改。`,
    count,
  };
};

/**
 * Streaming variant of `runEdit`: emits the assistant reply incrementally while
 * it arrives, then applies the returned operations to the live scene.
 */
export const runEditStream = async (
  excalidrawAPI: ExcalidrawImperativeAPI,
  elements: readonly any[],
  messages: AIMessage[],
  onDelta: (fullText: string) => void,
  handlers?: {
    onReasoning?: (fullReasoning: string) => void;
    onPhase?: (phase: "thinking" | "replying") => void;
  },
): Promise<EditOutcome> => {
  const { reply, operations } = await streamAI({
    messages,
    elements: slimElements(elements),
    onDelta,
    ...handlers,
  });
  const count = applyEditOperations(excalidrawAPI, operations || []);
  return {
    reply: reply || `已应用 ${count} 项修改。`,
    count,
  };
};
