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

  it("regenerates from current elements when a marked diagram was edited", () => {
    const definition = "flowchart TD\nA[Start] --> B[End]";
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
    const marked = markElementsAsMermaid([rect, label] as any, definition);

    // untouched: faithful original definition is preserved
    expect(canvasToMermaid(marked)).toBe(definition);

    // edit the bound label text — copy should reflect the change
    const editedLabel = { ...label, text: "Modified" } as any;
    const edited = canvasToMermaid([marked[0], editedLabel] as any);
    expect(edited).not.toBe(definition);
    expect(edited).toContain("Modified");
    expect(edited).not.toContain("Start");
  });

  it("keeps the original definition when only position changed", () => {
    const definition = "flowchart TD\nA[Start]";
    const rect = makeRect("node1");
    const marked = markElementsAsMermaid([rect], definition);

    // moving the shape shouldn't be detected as a content edit
    const moved = { ...marked[0], x: 500, y: 300 } as any;
    expect(canvasToMermaid([moved])).toBe(definition);
  });

  it("regenerates when a shape type changes after import", () => {
    const definition = "flowchart TD\nA[Start]";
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
    const marked = markElementsAsMermaid([rect, label] as any, definition);

    const changedShape = { ...marked[0], type: "diamond" } as any;
    const result = canvasToMermaid([changedShape, label] as any);
    expect(result).not.toBe(definition);
    // regenerated as a diamond using mermaid's rhombus syntax
    expect(result).toContain('{"Start"}');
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
