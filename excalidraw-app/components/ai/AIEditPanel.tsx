import React, { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { runEdit } from "./aiEdit";

import type { AIMessage } from "./aiApi";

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
      const { reply, count } = await runEdit(
        excalidrawAPI,
        selectedElements,
        requestMessages,
      );
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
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
