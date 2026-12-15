import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { fireEvent, render, unmountComponent, waitFor } from "./test-utils";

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

  it("pins the Generate actions on the toolbar with icons and tooltips", () => {
    const textToDiagram = document.querySelector<HTMLElement>(
      '[data-testid="toolbar-text-to-diagram"]',
    );
    const mermaid = document.querySelector<HTMLElement>(
      '[data-testid="toolbar-mermaid-to-excalidraw"]',
    );
    // text-to-diagram and mermaid are shown by default (aiEnabled !== false)
    expect(textToDiagram).not.toBeNull();
    expect(mermaid).not.toBeNull();
    for (const button of [textToDiagram!, mermaid!]) {
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.getAttribute("title")).toBeTruthy();
      expect(button.getAttribute("aria-label")).toBeTruthy();
    }
  });

  it("opens the mermaid dialog from the pinned toolbar button", async () => {
    const mermaid = document.querySelector<HTMLElement>(
      '[data-testid="toolbar-mermaid-to-excalidraw"]',
    )!;
    fireEvent.click(mermaid);
    await waitFor(() => {
      expect(h.state.openDialog).toEqual({ name: "ttd", tab: "mermaid" });
    });
  });

  it("persists hidden and custom tools through app state", () => {
    API.setAppState({
      showAllTools: true,
      hiddenTools: ["eraser"],
      customTools: [{ id: "c1", label: "My rect", baseTool: "rectangle" }],
    });
    expect(h.state.showAllTools).toBe(true);
    expect(h.state.hiddenTools).toContain("eraser");
    expect(h.state.customTools[0].label).toBe("My rect");
  });

  it("stretches a single tool row and keeps icons and tooltips when showing all tools", () => {
    API.setAppState({ showAllTools: true });

    // layout hooks: the columns let the center grow and the toolbar marks itself
    expect(
      document.querySelector(".exc-region-columns.show-all-tools"),
    ).not.toBeNull();
    const toolbar = document.querySelector(".App-toolbar--show-all");
    expect(toolbar).not.toBeNull();
    // the dedicated tools row is the one laid out as a single full-width row
    expect(toolbar!.querySelector(".App-toolbar__tools")).not.toBeNull();

    // every visible tool button keeps an icon and a hover tooltip, including
    // the tools that normally live in the extra-tools dropdown
    const toolButtons = Array.from(
      toolbar!.querySelectorAll<HTMLElement>(
        '[data-testid^="toolbar-"]:not([data-testid="toolbar-settings"]):not([data-testid="toolbar-mermaid-lock"])',
      ),
    );
    expect(
      toolbar!.querySelector(".App-toolbar__extra-tools-trigger"),
    ).toBeNull();
    expect(toolButtons.length).toBeGreaterThan(8);
    for (const button of toolButtons) {
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.getAttribute("title")).toBeTruthy();
    }
  });
});
