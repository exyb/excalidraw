import React, { useCallback, useEffect, useMemo, useState } from "react";

import { CaptureUpdateAction } from "@excalidraw/history";
import { isBoundToContainer } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { t, useI18n } from "../i18n";

import { useExcalidrawAPI, useExcalidrawSetAppState } from "./App.context";
import {
  BringForwardIcon,
  BringToFrontIcon,
  LayersIcon,
  LockedIcon,
  SendBackwardIcon,
  SendToBackIcon,
} from "./icons";

import "./LayersPanel.scss";

import type { AppState } from "../types";

// `t` is typed against the English locale keys; element types are dynamic.
const translate = t as (key: string, replacement?: unknown) => string;

type LayerItem = {
  element: ExcalidrawElement;
  /** id of bound text element, if any — moves together with its container */
  boundTextId: string | null;
};

const getBoundTextId = (element: ExcalidrawElement): string | null =>
  element.boundElements?.find((el) => el.type === "text")?.id ?? null;

const getElementLabel = (element: ExcalidrawElement): string => {
  if (isBoundToContainer(element)) {
    return (element as ExcalidrawElement & { text?: string }).text ?? "";
  }
  if (element.type === "text") {
    const text = (element as ExcalidrawElement & { text?: string }).text;
    return text?.trim() ? text.trim() : translate("toolBar.text");
  }
  return translate(`toolBar.${element.type}`);
};

/** Rebuild the scene element array from an ordered list of top-level elements,
 * keeping each container's bound text directly after it so the fractional-index
 * invariant (text.index > container.index) is preserved. */
const rebuildElements = (
  topLevelBottomFirst: readonly ExcalidrawElement[],
  allElements: readonly ExcalidrawElement[],
): ExcalidrawElement[] => {
  const boundTextById = new Map<string, ExcalidrawElement>();
  for (const el of allElements) {
    if (isBoundToContainer(el)) {
      boundTextById.set(el.id, el);
    }
  }
  const result: ExcalidrawElement[] = [];
  for (const container of topLevelBottomFirst) {
    result.push(container);
    const boundTextId = getBoundTextId(container);
    const boundText = boundTextId ? boundTextById.get(boundTextId) : null;
    if (boundText) {
      result.push(boundText);
    }
  }
  // Append any element we haven't emitted (defensive: e.g. orphan bound text).
  const emitted = new Set(result.map((el) => el.id));
  for (const el of allElements) {
    if (!emitted.has(el.id)) {
      result.push(el);
    }
  }
  return result;
};

export const LayersPanel = () => {
  useI18n();
  const api = useExcalidrawAPI();
  const setAppState = useExcalidrawSetAppState();

  const [elements, setElements] = useState<readonly ExcalidrawElement[]>(
    () => api?.getSceneElements() ?? [],
  );
  const [selectedIds, setSelectedIds] = useState<Record<string, true>>(() => ({
    ...(api?.getAppState().selectedElementIds ?? {}),
  }));
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  // Subscribe to scene + selection changes. Rows are top-level elements in
  // reverse order, so the topmost layer (last in scene array) renders first.
  useEffect(() => {
    if (!api || api.isDestroyed) {
      return undefined;
    }
    const sync = (
      nextElements: readonly ExcalidrawElement[],
      appState: AppState,
    ) => {
      // onChange emits elements *including deleted* (soft deletion), so we
      // must filter here to keep the layer list in sync with the canvas.
      setElements(nextElements.filter((el) => !el.isDeleted));
      setSelectedIds({ ...appState.selectedElementIds });
    };
    sync(api.getSceneElements(), api.getAppState());
    return api.onChange(sync);
  }, [api]);

  const items = useMemo<LayerItem[]>(
    () =>
      elements
        .filter((el) => !isBoundToContainer(el))
        .slice()
        .reverse()
        .map((element) => ({ element, boundTextId: getBoundTextId(element) })),
    [elements],
  );

  // Move a row from display index `from` to `to` (both top-first) and write the
  // reordered scene back. updateScene -> replaceAllElements -> syncInvalidIndices
  // recomputes fractional indices from the new array order.
  const reorder = useCallback(
    (from: number, to: number) => {
      if (!api || from === to || from < 0 || to < 0) {
        return;
      }
      const nextItems = items.slice();
      const [moved] = nextItems.splice(from, 1);
      nextItems.splice(to, 0, moved);
      const topLevelBottomFirst = nextItems
        .slice()
        .reverse()
        .map((item) => item.element);
      api.updateScene({
        elements: rebuildElements(topLevelBottomFirst, elements),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [api, elements, items],
  );

  const applyZorderAction = useCallback(
    (kind: "front" | "forward" | "backward" | "back") => {
      if (!api || !Object.keys(selectedIds).some((id) => selectedIds[id])) {
        return;
      }
      const selectedIdSet = new Set(
        Object.keys(selectedIds).filter((id) => selectedIds[id]),
      );
      const topLevel = elements.filter((el) => !isBoundToContainer(el));

      // Extract the selected elements as a contiguous block, preserving order.
      const block = topLevel.filter((el) => selectedIdSet.has(el.id));
      const rest = topLevel.filter((el) => !selectedIdSet.has(el.id));
      if (!block.length) {
        return;
      }

      // Insertion index of the block within `rest` (bottom-first array).
      let insertAt: number;
      switch (kind) {
        case "back":
          insertAt = 0;
          break;
        case "front":
          insertAt = rest.length;
          break;
        case "backward": {
          // Move block one slot toward bottom: before the nearest unselected
          // element that is currently above the block.
          const firstIdx = topLevel.findIndex((el) => selectedIdSet.has(el.id));
          const neighbourAbove = topLevel[firstIdx - 1];
          insertAt = neighbourAbove
            ? rest.findIndex((el) => el.id === neighbourAbove.id)
            : 0;
          break;
        }
        case "forward":
        default: {
          const lastIdx = topLevel.findLastIndex((el) =>
            selectedIdSet.has(el.id),
          );
          const neighbourBelow = topLevel[lastIdx + 1];
          insertAt = neighbourBelow
            ? rest.findIndex((el) => el.id === neighbourBelow.id) + 1
            : rest.length;
          break;
        }
      }

      const orderedBottomFirst = rest.slice();
      orderedBottomFirst.splice(insertAt, 0, ...block);
      api.updateScene({
        elements: rebuildElements(orderedBottomFirst, elements),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [api, elements, selectedIds],
  );

  const handleSelect = useCallback(
    (element: ExcalidrawElement, event: React.MouseEvent) => {
      const id = element.id;
      const additive = event.ctrlKey || event.metaKey || event.shiftKey;
      let next: Record<string, true>;
      if (!additive) {
        next = { [id]: true };
      } else {
        next = { ...selectedIds };
        if (next[id]) {
          delete next[id];
        } else {
          next[id] = true;
        }
      }
      setAppState({ selectedElementIds: next });
    },
    [selectedIds, setAppState],
  );

  return (
    <div className="layers-panel">
      <div className="layers-panel__toolbar">
        <button
          type="button"
          className="layers-panel__tool"
          title={translate("layers.sendToBack")}
          onClick={() => applyZorderAction("back")}
        >
          {SendToBackIcon}
        </button>
        <button
          type="button"
          className="layers-panel__tool"
          title={translate("layers.sendBackward")}
          onClick={() => applyZorderAction("backward")}
        >
          {SendBackwardIcon}
        </button>
        <button
          type="button"
          className="layers-panel__tool"
          title={translate("layers.bringForward")}
          onClick={() => applyZorderAction("forward")}
        >
          {BringForwardIcon}
        </button>
        <button
          type="button"
          className="layers-panel__tool"
          title={translate("layers.bringToFront")}
          onClick={() => applyZorderAction("front")}
        >
          {BringToFrontIcon}
        </button>
      </div>
      <p className="layers-panel__hint">{translate("layers.hint")}</p>
      <div className="layers-panel__list" role="list">
        {items.length === 0 && (
          <div className="layers-panel__empty">{translate("layers.empty")}</div>
        )}
        {items.map((item, index) => {
          const isSelected = !!selectedIds[item.element.id];
          const isDragging = dragIndex === index;
          const isOver = overIndex === index && dragIndex !== index;
          return (
            <div
              key={item.element.id}
              role="listitem"
              className={[
                "layer-row",
                isSelected ? "layer-row--selected" : "",
                isDragging ? "layer-row--dragging" : "",
                isOver ? "layer-row--over" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              draggable
              onDragStart={(event) => {
                setDragIndex(index);
                try {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(index));
                } catch {
                  // Some environments (e.g. jsdom) expose a read-only
                  // DataTransfer; dragging still works via React state.
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                try {
                  event.dataTransfer.dropEffect = "move";
                } catch {
                  // see onDragStart
                }
                setOverIndex(index);
              }}
              onDragLeave={() =>
                setOverIndex((current) => (current === index ? null : current))
              }
              onDrop={(event) => {
                event.preventDefault();
                const from =
                  dragIndex ?? Number(event.dataTransfer.getData("text/plain"));
                setDragIndex(null);
                setOverIndex(null);
                reorder(from, index);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              onClick={(event) => handleSelect(item.element, event)}
            >
              <span className="layer-row__icon" aria-hidden="true">
                {LayersIcon}
              </span>
              <span className="layer-row__label">
                {getElementLabel(item.element)}
              </span>
              {item.element.locked && (
                <span
                  className="layer-row__state"
                  title={translate("layers.locked")}
                  aria-label={translate("layers.locked")}
                >
                  {LockedIcon}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
