import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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

const getElementText = (element: ExcalidrawElement): string => {
  const text = (element as ExcalidrawElement & { text?: string }).text;
  return text?.trim() ?? "";
};

const getElementLabel = (element: ExcalidrawElement): string => {
  // Always show the shape/tool type as the primary label; the element's text
  // (or its bound label) is displayed beside it in a smaller font.
  return translate(`toolBar.${element.type}`);
};

const getLayerText = (
  element: ExcalidrawElement,
  elements: readonly ExcalidrawElement[],
  boundTextId: string | null,
): string => {
  if (element.type === "text") {
    return getElementText(element);
  }
  if (boundTextId) {
    const boundText = elements.find((el) => el.id === boundTextId);
    return boundText ? getElementText(boundText) : "";
  }
  return "";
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
  const listRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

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

  // Selecting a bound label on canvas should highlight its container's row.
  const effectiveSelectedIds = useMemo(() => {
    const next = { ...selectedIds };
    for (const item of items) {
      if (item.boundTextId && selectedIds[item.boundTextId]) {
        next[item.element.id] = true;
      }
    }
    return next;
  }, [items, selectedIds]);

  // When the layers panel is active and an element is selected on canvas,
  // bring the corresponding row into view. Only scroll the list container
  // itself: `scrollIntoView` walks *all* scrollable ancestors (including the
  // `overflow: hidden` sidebar) and can displace the header and toolbar.
  useEffect(() => {
    const list = listRef.current;
    const id = Object.keys(effectiveSelectedIds).find(
      (key) => effectiveSelectedIds[key],
    );
    const row = id ? rowRefs.current.get(id) : null;
    if (!list || !row) {
      return;
    }
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < listRect.top) {
      list.scrollTop -= listRect.top - rowRect.top;
    } else if (rowRect.bottom > listRect.bottom) {
      list.scrollTop += rowRect.bottom - listRect.bottom;
    }
  }, [effectiveSelectedIds]);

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
      if (
        !api ||
        !Object.keys(effectiveSelectedIds).some(
          (id) => effectiveSelectedIds[id],
        )
      ) {
        return;
      }
      const selectedIdSet = new Set(
        Object.keys(effectiveSelectedIds).filter(
          (id) => effectiveSelectedIds[id],
        ),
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
    [api, elements, effectiveSelectedIds],
  );

  const handleSelect = useCallback(
    (item: LayerItem, event: React.MouseEvent) => {
      const element = item.element;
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

      // Center the viewport on the element (and its bound label, if any)
      // without changing zoom.
      if (api && (!additive || next[id])) {
        const targets = [element];
        if (item.boundTextId) {
          const boundText = elements.find((el) => el.id === item.boundTextId);
          if (boundText) {
            targets.push(boundText);
          }
        }
        api.setViewport({
          target: targets,
          fit: "none",
          animation: false,
        });
      }
    },
    [api, elements, selectedIds, setAppState],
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
      <div className="layers-panel__list" role="list" ref={listRef}>
        {items.length === 0 && (
          <div className="layers-panel__empty">{translate("layers.empty")}</div>
        )}
        {items.map((item, index) => {
          const isSelected = !!effectiveSelectedIds[item.element.id];
          const isDragging = dragIndex === index;
          const isOver = overIndex === index && dragIndex !== index;
          const text = getLayerText(item.element, elements, item.boundTextId);
          return (
            <div
              key={item.element.id}
              ref={(node) => {
                if (node) {
                  rowRefs.current.set(item.element.id, node);
                } else {
                  rowRefs.current.delete(item.element.id);
                }
              }}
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
              onClick={(event) => handleSelect(item, event)}
            >
              <span className="layer-row__icon" aria-hidden="true">
                {LayersIcon}
              </span>
              <span className="layer-row__label">
                <span className="layer-row__type">
                  {getElementLabel(item.element)}
                </span>
                {text && (
                  <span className="layer-row__text" title={text}>
                    {text}
                  </span>
                )}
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
