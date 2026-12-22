import { Excalidraw, useExcalidrawAPI } from "@excalidraw/excalidraw";
import { vi } from "vitest";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  act,
  fireEvent,
  render,
} from "@excalidraw/excalidraw/tests/test-utils";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { InlineEditBubble } from "../components/ai/InlineEditBubble";

vi.mock("../components/ai/aiApi", () => ({
  editDiagram: vi.fn(),
}));

let api: ExcalidrawImperativeAPI | null = null;

// must live inside the <Excalidraw> tree to see API/state from context
const BubbleBridge = () => {
  const instance = useExcalidrawAPI();
  return instance ? (
    <InlineEditBubble
      excalidrawAPI={instance}
      onExpand={() => {}}
      onSubmitEdit={() => {}}
    />
  ) : null;
};

const TestApp = () => (
  <Excalidraw
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  >
    <BubbleBridge />
  </Excalidraw>
);

const trigger = () =>
  document.querySelector<HTMLButtonElement>(".ai-bubble-trigger");
const bubble = () => document.querySelector<HTMLElement>(".ai-bubble");

const selectRect = () => {
  const rect = API.createElement({
    type: "rectangle",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    backgroundColor: "transparent",
  });
  act(() => {
    api!.updateScene({
      elements: [rect],
      appState: { selectedElementIds: { [rect.id]: true } },
    });
  });
  return rect;
};

describe("InlineEditBubble", () => {
  beforeEach(() => {
    api = null;
    vi.clearAllMocks();
  });

  it("shows only a compact magic-wand icon button when a shape is selected", async () => {
    await render(<TestApp />);
    selectRect();

    expect(trigger()).not.toBeNull();
    expect(trigger()?.getAttribute("aria-label")).toBe("打开灵感修改");
    expect(trigger()?.querySelector("svg")).not.toBeNull();
    expect(trigger()?.textContent?.trim()).toBe("");
    expect(bubble()).toBeNull();
  });

  it("opens the dialog only after the trigger is clicked", async () => {
    await render(<TestApp />);
    selectRect();

    fireEvent.click(trigger()!);

    expect(bubble()).not.toBeNull();
    expect(document.querySelector(".ai-bubble__input")).not.toBeNull();
    expect(trigger()).toBeNull();
  });

  it("collapses back to the trigger when the dialog is closed", async () => {
    await render(<TestApp />);
    selectRect();
    fireEvent.click(trigger()!);

    fireEvent.click(
      bubble()!.querySelector<HTMLButtonElement>(
        '.ai-bubble__icon[aria-label="收起"]',
      )!,
    );

    expect(bubble()).toBeNull();
    expect(trigger()).not.toBeNull();
  });

  it("resets to the trigger when the selection changes", async () => {
    await render(<TestApp />);
    selectRect();
    fireEvent.click(trigger()!);
    expect(bubble()).not.toBeNull();

    const otherRect = API.createElement({
      type: "rectangle",
      x: 200,
      y: 200,
      width: 80,
      height: 80,
    });
    act(() => {
      api!.updateScene({
        elements: [otherRect],
        appState: { selectedElementIds: { [otherRect.id]: true } },
      });
    });

    expect(bubble()).toBeNull();
    expect(trigger()).not.toBeNull();
  });
});
