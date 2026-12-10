import React, { useEffect, useMemo, useState } from "react";

import {
  getCommonBounds,
  sceneCoordsToViewportCoords,
  useExcalidrawStateValue,
} from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { runEdit } from "./aiEdit";

import type { AIMessage } from "./aiApi";

/** Rendered width of the bubble; also used for clamping it into the viewport. */
const BUBBLE_WIDTH = 320;
/** Gap between the selection's edge and the bubble. */
const ANCHOR_GAP = 14;
/** Room the bubble needs above the selection before it flips below. */
const MIN_SPACE_ABOVE = 104;

/**
 * Compact "灵感修改" input that floats next to the current selection so a shape
 * can be tweaked without opening the full panel.
 */
export const InlineEditBubble = ({
  excalidrawAPI,
  onExpand,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onExpand: () => void;
}) => {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  // Bumped after every applied edit so the bubble re-anchors to the new bounds.
  const [revision, setRevision] = useState(0);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  // Selected ids only change on an actual selection change, so this doubles as
  // the identity of "the current selection".
  const selectionKey = useExcalidrawStateValue((state) =>
    Object.keys(state.selectedElementIds || {})
      .sort()
      .join(","),
  ) as string;

  // Anything that moves the canvas or changes the element bounds.
  const layoutKey = useExcalidrawStateValue((state) =>
    [state.scrollX, state.scrollY, state.zoom.value].join("|"),
  ) as string;

  // While these are active the bubble would jitter around, so hide it.
  const obstructed = useExcalidrawStateValue(
    (state) =>
      !!state.selectedElementsAreBeingDragged ||
      !!state.isResizing ||
      !!state.editingTextElement ||
      !!state.openDialog ||
      !!state.openSidebar,
  ) as boolean;

  const selectedElements = useMemo(() => {
    if (!selectionKey) {
      return [];
    }
    const ids = new Set(selectionKey.split(","));
    return excalidrawAPI
      .getSceneElements()
      .filter((element) => !element.isDeleted && ids.has(element.id));
    // `layoutKey`/`revision` are invalidation keys rather than inputs: element
    // bounds change on drag/resize (which moves the viewport) and after every
    // applied edit, and neither is observable through a plain dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [excalidrawAPI, selectionKey, layoutKey, revision]);

  // A fresh selection starts a fresh conversation. Deselecting also clears any
  // dismissal, so re-selecting the same shape brings the bubble back.
  useEffect(() => {
    setMessages([]);
    setStatus("");
    setPrompt("");
    if (!selectionKey) {
      setDismissedFor(null);
    }
  }, [selectionKey]);

  const position = useMemo(() => {
    if (!selectedElements.length) {
      return null;
    }
    const appState = excalidrawAPI.getAppState();
    const [minX, minY, maxX, maxY] = getCommonBounds(selectedElements as any);
    const topLeft = sceneCoordsToViewportCoords(
      { sceneX: minX, sceneY: minY },
      appState,
    );
    const bottomRight = sceneCoordsToViewportCoords(
      { sceneX: maxX, sceneY: maxY },
      appState,
    );

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(BUBBLE_WIDTH, viewportWidth - 16);
    const centerX = (topLeft.x + bottomRight.x) / 2;
    const left = Math.min(
      Math.max(centerX - width / 2, 8),
      viewportWidth - width - 8,
    );

    // Prefer above the selection; flip below when there is no room. When placed
    // above, the bubble is anchored by its bottom edge (translateY(-100%)) so a
    // growing status line expands away from the shape instead of over it.
    const placement =
      topLeft.y - ANCHOR_GAP > MIN_SPACE_ABOVE ? "above" : "below";
    const top =
      placement === "above"
        ? topLeft.y - ANCHOR_GAP
        : Math.min(bottomRight.y + ANCHOR_GAP, viewportHeight - 140);

    return { left, top, width, placement };
    // `layoutKey` invalidates on scroll/zoom even though the bounds come from
    // the (non-reactive) scene elements.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [excalidrawAPI, selectedElements, layoutKey]);

  if (
    !position ||
    obstructed ||
    dismissedFor === selectionKey ||
    !selectionKey
  ) {
    return null;
  }

  const submit = async () => {
    const text = prompt.trim();
    if (!text || busy || !selectedElements.length) {
      return;
    }

    setBusy(true);
    setPrompt("");
    const requestMessages: AIMessage[] = [
      ...messages.slice(-3),
      { role: "user", content: text },
    ];
    setMessages(requestMessages);
    setStatus("AI 正在修改…");

    try {
      const { reply, count } = await runEdit(
        excalidrawAPI,
        selectedElements,
        requestMessages,
      );
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      setStatus(count ? `已应用 ${count} 项修改。` : "没有可应用的修改。");
      setRevision((value) => value + 1);
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="ai-bubble"
      style={{
        left: position.left,
        top: position.top,
        width: position.width,
        transform:
          position.placement === "above" ? "translateY(-100%)" : undefined,
      }}
      role="dialog"
      aria-label="灵感修改"
    >
      <div className="ai-bubble__head">
        <span className="ai-bubble__title">灵感修改</span>
        <span className="ai-bubble__meta">
          {selectedElements.length} 个图形
        </span>
        <button
          className="ai-bubble__icon"
          onClick={onExpand}
          title="打开完整面板"
          aria-label="打开完整面板"
        >
          ⤢
        </button>
        <button
          className="ai-bubble__icon"
          onClick={() => setDismissedFor(selectionKey)}
          title="关闭"
          aria-label="关闭"
        >
          ×
        </button>
      </div>

      <div className="ai-bubble__row">
        <input
          className="ai-bubble__input"
          placeholder="想怎么改？如“改成蓝色”“放大两倍”"
          value={prompt}
          disabled={busy}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setDismissedFor(selectionKey);
            }
            // Keep canvas shortcuts (delete, arrows…) from firing while typing.
            event.stopPropagation();
          }}
        />
        <button
          className="ai-bubble__send"
          onClick={submit}
          disabled={busy || !prompt.trim()}
        >
          {busy ? "…" : "发送"}
        </button>
      </div>

      {status && <div className="ai-bubble__status">{status}</div>}
    </div>
  );
};
