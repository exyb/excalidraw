import React, { useState } from "react";

import {
  convertToExcalidrawElements,
  newElementWith,
} from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { editDiagram } from "./aiApi";

import type { AIMessage, AIEditOperation } from "./aiApi";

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

const slimElements = (elements: readonly any[]) =>
  elements.map((element) => {
    const slim: Record<string, unknown> = {};
    for (const key of SERIALIZE_KEYS) {
      if (element[key] !== undefined) {
        slim[key] = element[key];
      }
    }
    return slim;
  });

export const AIEditPanel = ({
  excalidrawAPI,
  selectedElements,
  onClose,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  selectedElements: readonly any[];
  onClose: () => void;
}) => {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const applyOperations = (operations: AIEditOperation[]) => {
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

  const handleSubmit = async () => {
    const text = prompt.trim();
    if (!text || busy) {
      return;
    }
    if (!selectedElements.length) {
      setStatus("请先在画布上选择至少一个图形。");
      return;
    }

    setBusy(true);
    setPrompt("");
    const history = messages.slice(-3);
    const requestMessages: AIMessage[] = [
      ...history,
      { role: "user", content: text },
    ];
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setStatus("AI 正在修改…");

    try {
      const result = await editDiagram(
        requestMessages,
        slimElements(selectedElements),
      );
      const count = applyOperations(result.operations || []);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result.reply || `已应用 ${count} 项修改。`,
        },
      ]);
      setStatus(`已应用 ${count} 项修改。`);
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai-panel">
      <div className="ai-panel__head">
        <span className="ai-panel__title">AI 修改选中图形</span>
        <button className="ai-panel__close" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>

      <p className="ai-panel__hint">
        {selectedElements.length
          ? `已选择 ${selectedElements.length} 个图形。试试“改成蓝色并放大”“向右移动 40”。`
          : "当前未选择图形。请先在画布上框选或点选图形。"}
      </p>

      <div className="ai-chat">
        {messages.map((message, index) => (
          <div
            key={`${index}-${message.role}`}
            className={`ai-chat__message ai-chat__message--${message.role}`}
          >
            {message.content}
          </div>
        ))}
      </div>

      <textarea
        className="ai-panel__textarea"
        placeholder="描述你希望如何修改这些图形…"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            handleSubmit();
          }
        }}
      />
      <div className="ai-panel__row" style={{ marginTop: 8 }}>
        <button
          className="ai-panel__button"
          onClick={handleSubmit}
          disabled={busy || !prompt.trim()}
        >
          {busy ? "处理中…" : "应用修改"}
        </button>
      </div>
      {status && <p className="ai-panel__status">{status}</p>}
    </div>
  );
};
