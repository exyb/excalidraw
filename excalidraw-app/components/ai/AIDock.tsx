import React, { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { AISettingsPanel } from "./AISettingsPanel";
import { AIEditPanel } from "./AIEditPanel";
import { AIBeautifyPanel } from "./AIBeautifyPanel";
import { InlineEditBubble } from "./InlineEditBubble";

type AIPanel = "settings" | "edit" | "beautify";

export const AIDock = ({
  excalidrawAPI,
  selectedElements,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  selectedElements: readonly any[];
}) => {
  const [panel, setPanel] = useState<AIPanel | null>(null);

  const toggle = (next: AIPanel) =>
    setPanel((current) => (current === next ? null : next));

  return (
    <>
      {/* The full panel supersedes the inline bubble while it is open. */}
      {!panel && (
        <InlineEditBubble
          excalidrawAPI={excalidrawAPI}
          onExpand={() => setPanel("edit")}
        />
      )}

      <div className="ai-dock">
        {panel === "settings" && (
          <AISettingsPanel
            excalidrawAPI={excalidrawAPI}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "edit" && (
          <AIEditPanel
            excalidrawAPI={excalidrawAPI}
            selectedElements={selectedElements}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "beautify" && (
          <AIBeautifyPanel
            excalidrawAPI={excalidrawAPI}
            selectedElements={selectedElements}
            onClose={() => setPanel(null)}
          />
        )}

        <div className="ai-dock__buttons">
          <button
            className={`ai-dock__button ${
              panel === "settings" ? "ai-dock__button--active" : ""
            }`}
            onClick={() => toggle("settings")}
          >
            AI 设置
          </button>
          <button
            className={`ai-dock__button ${
              panel === "edit" ? "ai-dock__button--active" : ""
            }`}
            onClick={() => toggle("edit")}
          >
            AI 改图
          </button>
          <button
            className={`ai-dock__button ${
              panel === "beautify" ? "ai-dock__button--active" : ""
            }`}
            onClick={() => toggle("beautify")}
          >
            AI 美化
          </button>
        </div>
      </div>
    </>
  );
};
