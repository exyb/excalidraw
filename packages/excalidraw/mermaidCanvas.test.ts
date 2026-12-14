import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { restoreElements } from "./data/restore";
import { API } from "./tests/helpers/api";
import {
  canvasToMermaid,
  getMermaidDefinition,
  isMermaidCanvasConvertible,
  markElementsAsMermaid,
} from "./mermaidCanvas";

describe("mermaid canvas utilities", () => {
  const makeRect = (id: string) =>
    API.createElement({
      type: "rectangle",
      id,
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    }) as any;

  it("marks elements and recovers the original definition", () => {
    const definition = "flowchart TD\nA[Start] --> B[End]";
    const marked = markElementsAsMermaid(
      [makeRect("a"), makeRect("b")],
      definition,
    );
    expect(getMermaidDefinition(marked)).toBe(definition);
    expect(canvasToMermaid(marked)).toBe(definition);
  });

  it("preserves the mermaid marker through restore", () => {
    const definition = "flowchart TD\nA[Start] --> B[End]";
    const marked = markElementsAsMermaid(
      [makeRect("a"), makeRect("b")],
      definition,
    );

    const restored = restoreElements(marked, null);
    expect(getMermaidDefinition(restored)).toBe(definition);
    expect(isMermaidCanvasConvertible(restored)).toBe(true);
  });

  it("reports convertibility based on element count", () => {
    const definition = "flowchart TD\nA";
    const marked = markElementsAsMermaid([makeRect("a")], definition);
    expect(isMermaidCanvasConvertible(marked)).toBe(true);

    const withExtra = [...marked, makeRect("extra")];
    expect(isMermaidCanvasConvertible(withExtra)).toBe(false);
  });

  it("serializes unmarked shape canvases to a flowchart fallback", () => {
    const rect = API.createElement({
      type: "rectangle",
      id: "node1",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      boundElements: [{ id: "text1", type: "text" }],
    });
    const label = API.createElement({
      type: "text",
      id: "text1",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      text: "Start",
      containerId: "node1",
    });
    const result = canvasToMermaid([rect, label] as any);
    expect(result).not.toBeNull();
    expect(result).toContain("flowchart TD");
    expect(result).toContain("Start");
  });

  it("returns null for a canvas it cannot serialize", () => {
    const line = API.createElement({
      type: "line",
      id: "l1",
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
    });
    expect(canvasToMermaid([line] as any)).toBeNull();
  });
});
