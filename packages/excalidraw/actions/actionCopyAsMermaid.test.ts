import { vi } from "vitest";

import { markElementsAsMermaid } from "../mermaidCanvas";
import { API } from "../tests/helpers/api";

import { actionCopyAsMermaid } from "./actionClipboard";

const { copyTextMock } = vi.hoisted(() => ({
  copyTextMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../clipboard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../clipboard")>();
  return {
    ...actual,
    copyTextToSystemClipboard: copyTextMock,
  };
});

describe("actionCopyAsMermaid", () => {
  const makeRect = (id: string) =>
    API.createElement({
      type: "rectangle",
      id,
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      boundElements: [{ id: `${id}-text`, type: "text" }],
    }) as any;

  const makeLabel = (id: string, text: string, containerId: string) =>
    API.createElement({
      type: "text",
      id,
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      text,
      containerId,
    }) as any;

  beforeEach(() => copyTextMock.mockClear());

  it("copies the edited definition through the full action chain", async () => {
    const definition = "flowchart TD\nA[Start]";
    const rect = makeRect("A");
    const label = makeLabel("A-text", "Start", "A");
    const marked = markElementsAsMermaid([rect, label], definition);

    // simulate the user editing the bound label on the canvas
    const editedLabel = { ...marked[1], text: "Changed" } as any;

    const result = await actionCopyAsMermaid.perform!(
      [marked[0], editedLabel],
      {} as any,
      {} as any,
      {} as any,
    );

    expect(copyTextMock).toHaveBeenCalledTimes(1);
    const copied = copyTextMock.mock.calls[0][0] as string;
    expect(copied).not.toBe(definition);
    expect(copied).toContain("Changed");
    expect(copied).not.toContain("Start");
    expect(result).toBeTruthy();
  });

  it("keeps the faithful original when nothing was edited", async () => {
    const definition = "flowchart TD\nA[Start] --> B[End]";
    const rectA = makeRect("A");
    const labelA = makeLabel("A-text", "Start", "A");
    const rectB = makeRect("B");
    const labelB = makeLabel("B-text", "End", "B");
    const marked = markElementsAsMermaid(
      [rectA, labelA, rectB, labelB],
      definition,
    );

    await actionCopyAsMermaid.perform!(marked, {} as any, {} as any, {} as any);

    expect(copyTextMock).toHaveBeenCalledTimes(1);
    expect(copyTextMock.mock.calls[0][0]).toBe(definition);
  });
});
