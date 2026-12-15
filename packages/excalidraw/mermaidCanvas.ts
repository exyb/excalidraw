import { arrayToMap } from "@excalidraw/common";
import {
  getBoundTextElement,
  getNonDeletedElements,
  isArrowElement,
  newElementWith,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawLinearElement,
} from "@excalidraw/element/types";

/**
 * Metadata stored in `customData` on every element of a scene that was
 * created by pasting/converting a Mermaid definition. It lets us mark a
 * canvas as Mermaid-backed, copy it back to Mermaid and validate that edits
 * haven't broken Mermaid compatibility before closing a file.
 */
export type MermaidCanvasData = {
  isMermaid: true;
  /** the original definition the canvas was created from */
  definition: string;
  /** original number of elements, used as a lightweight integrity signal */
  elementCount: number;
  /**
   * Signature of the Mermaid-relevant content captured at import time. Used
   * to tell an untouched canvas (keep the faithful original definition) from
   * an edited one (regenerate from current elements so edits are reflected).
   * Optional for backwards compatibility with canvases marked before this
   * field existed.
   */
  signature?: string;
};

const MERMAID_CUSTOM_DATA_KEY = "mermaid";

const getMermaidData = (
  element: ExcalidrawElement,
): MermaidCanvasData | null => {
  const data = element.customData?.[MERMAID_CUSTOM_DATA_KEY] as
    | Partial<MermaidCanvasData>
    | undefined;
  return data?.isMermaid === true && typeof data.definition === "string"
    ? (data as MermaidCanvasData)
    : null;
};

/**
 * Builds a stable signature of the Mermaid-relevant content of a canvas:
 * shape type + bound label for nodes, and endpoint bindings for arrows.
 * Text edits and shape changes alter it; unrelated changes (position, color,
 * selection, etc.) do not.
 */
const computeMermaidSignature = (
  elements: readonly ExcalidrawElement[],
): string => {
  const target = getNonDeletedElements(elements);
  const elementsMap = arrayToMap(target);
  const nodes: string[] = [];
  const edges: string[] = [];
  for (const element of target) {
    if (
      element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "ellipse"
    ) {
      const label = getBoundTextElement(element, elementsMap)?.text ?? "";
      nodes.push(`${element.type}:${label}`);
    } else if (isArrowElement(element)) {
      edges.push(
        `${element.startBinding?.elementId ?? ""}->${
          element.endBinding?.elementId ?? ""
        }`,
      );
    }
  }
  return JSON.stringify([nodes.sort(), edges.sort()]);
};

/** Marks a batch of elements as originating from a Mermaid definition. */
export const markElementsAsMermaid = <T extends ExcalidrawElement>(
  elements: readonly T[],
  definition: string,
): T[] => {
  const mermaidData: MermaidCanvasData = {
    isMermaid: true,
    definition,
    elementCount: elements.length,
    signature: computeMermaidSignature(elements),
  };
  return elements.map((element) =>
    newElementWith(element, {
      customData: {
        ...element.customData,
        [MERMAID_CUSTOM_DATA_KEY]: mermaidData,
      },
      // customData is an open Record; individual element subtypes narrow it
      // (e.g. magicframe's generationData), so widen the update here.
    } as any),
  );
};

/** Returns the mermaid definition if this canvas was created from one. */
export const getMermaidDefinition = (
  elements: readonly ExcalidrawElement[],
): string | null => {
  const withMermaid = getNonDeletedElements(elements)
    .map(getMermaidData)
    .filter((data): data is MermaidCanvasData => data !== null);
  if (!withMermaid.length) {
    return null;
  }
  // elements carry the same definition; return the longest in case of
  // partial edits
  return withMermaid.reduce((longest, data) =>
    data.definition.length > longest.definition.length ? data : longest,
  ).definition;
};

export const isMermaidCanvas = (
  elements: readonly ExcalidrawElement[],
): boolean => getMermaidDefinition(elements) !== null;

const escapeLabel = (text: string) =>
  text.replace(/"/g, "#quot;").replace(/\n/g, "<br/>");

/**
 * Best-effort serialization of a canvas to a Mermaid flowchart. This covers
 * the shapes Mermaid converts to (rectangles/diamonds/ellipses + arrows) and
 * is used as a fallback when no original definition was recorded.
 */
export const serializeElementsToMermaid = (
  elements: readonly ExcalidrawElement[],
): string | null => {
  const target = getNonDeletedElements(elements);
  if (!target.length) {
    return null;
  }
  const elementsMap = arrayToMap(target);

  const shapeNodes: { id: string; type: string; label: string }[] = [];
  for (const element of target) {
    if (
      element.type === "rectangle" ||
      element.type === "diamond" ||
      element.type === "ellipse"
    ) {
      const boundText = getBoundTextElement(element, elementsMap);
      const label = boundText?.text ?? "";
      shapeNodes.push({
        id: element.id,
        type: element.type,
        label: escapeLabel(label),
      });
    }
  }
  if (shapeNodes.length === 0) {
    return null;
  }

  const lines = ["flowchart TD"];
  for (const node of shapeNodes) {
    const shape =
      node.type === "diamond"
        ? `{"${node.label}"}`
        : node.type === "ellipse"
        ? `(("${node.label}"))`
        : `["${node.label}"]`;
    lines.push(`  ${node.id}${shape}`);
  }

  const nodeIds = new Set(shapeNodes.map((node) => node.id));
  for (const element of target) {
    if (!isArrowElement(element)) {
      continue;
    }
    const arrow = element as ExcalidrawLinearElement;
    const start = arrow.startBinding?.elementId;
    const end = arrow.endBinding?.elementId;
    if (start && end && nodeIds.has(start) && nodeIds.has(end)) {
      lines.push(`  ${start} --> ${end}`);
    }
  }

  return lines.join("\n");
};

/** Converts a canvas to a Mermaid definition, if possible. */
export const canvasToMermaid = (
  elements: readonly ExcalidrawElement[],
): string | null => {
  const original = getMermaidDefinition(elements);
  if (original) {
    // If the Mermaid-relevant content is still identical to what was imported,
    // keep the faithful original definition (it may carry syntax the
    // serializer can't reproduce). If any shape/label/connection changed,
    // regenerate from the current elements so edits are reflected.
    const stored = getNonDeletedElements(elements)
      .map(getMermaidData)
      .find((data): data is MermaidCanvasData => data !== null);
    if (
      stored?.signature &&
      stored.signature !== computeMermaidSignature(elements)
    ) {
      return serializeElementsToMermaid(elements) ?? original;
    }
    return original;
  }
  return serializeElementsToMermaid(elements);
};

/**
 * Checks whether a Mermaid-backed canvas still looks convertible. It is a
 * heuristic: the original definition exists and the number of non-deleted
 * elements hasn't drifted from what was recorded.
 */
export const isMermaidCanvasConvertible = (
  elements: readonly ExcalidrawElement[],
): boolean => {
  const data = getNonDeletedElements(elements)
    .map(getMermaidData)
    .find((value): value is MermaidCanvasData => value !== null);
  if (!data) {
    return false;
  }
  const nonDeleted = getNonDeletedElements(elements).length;
  return nonDeleted === data.elementCount;
};
