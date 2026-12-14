import { render, unmountComponent } from "./test-utils";
import { Excalidraw } from "../index";
import { API } from "./helpers/api";

unmountComponent();

const { h } = window;

describe("Toolbar customization", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw />);
  });

  it("has sensible defaults", () => {
    expect(h.state.showAllTools).toBe(false);
    expect(h.state.hiddenTools).toEqual([]);
    expect(h.state.customTools).toEqual([]);
  });

  it("exposes a toolbar settings button", () => {
    expect(
      document.querySelector('[data-testid="toolbar-settings"]'),
    ).not.toBeNull();
  });

  it("persists hidden and custom tools through app state", () => {
    API.setAppState({
      showAllTools: true,
      hiddenTools: ["eraser"],
      customTools: [
        { id: "c1", label: "My rect", baseTool: "rectangle" },
      ],
    });
    expect(h.state.showAllTools).toBe(true);
    expect(h.state.hiddenTools).toContain("eraser");
    expect(h.state.customTools[0].label).toBe("My rect");
  });
});
