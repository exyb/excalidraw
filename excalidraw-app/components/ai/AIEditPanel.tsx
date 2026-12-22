import React, { useState } from "react";

export const AIEditPanel = ({
  selectedElements,
  onSubmitEdit,
  onClose,
}: {
  selectedElements: readonly any[];
  onSubmitEdit: (text: string, elements: readonly any[]) => void;
  onClose: () => void;
}) => {
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState("");

  const handleSubmit = () => {
    const text = prompt.trim();
    if (!text) {
      return;
    }
    if (!selectedElements.length) {
      setStatus("请先在画布上选择至少一个图形。");
      return;
    }

    setStatus("");
    try {
      onSubmitEdit(text, selectedElements);
    } catch (error: any) {
      setStatus(error?.message || "AI 请求失败");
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
          disabled={!prompt.trim()}
        >
          应用修改
        </button>
      </div>
      {status && <p className="ai-panel__status">{status}</p>}
    </div>
  );
};
