import React from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { API } from "../tests/helpers/api";
import { act, fireEvent, render, waitFor } from "../tests/test-utils";

import { Excalidraw, useExcalidrawAPI } from "../index";

import { LayersPanel } from "./LayersPanel";

import type { ExcalidrawImperativeAPI } from "../types";

let api: ExcalidrawImperativeAPI | null = null;

const Bridge = () => {
  const instance = useExcalidrawAPI();
  return instance ? <LayersPanel /> : null;
};

const TestApp = () => (
  <Excalidraw
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  >
    <Bridge />
  </Excalidraw>
);

const setElements = (elements: readonly ExcalidrawElement[]) => {
  act(() => {
    api!.updateScene({ elements: [...elements] });
  });
};

const makeDataTransfer = () => {
  const store: Record<string, string> = {};
  return {
    effectAllowed: "move",
    dropEffect: "move",
    setData: (type: string, value: string) => {
      store[type] = value;
    },
    getData: (type: string) => store[type] ?? "",
  };
};

const rows = () =>
  Array.from(document.querySelectorAll<HTMLElement>(".layer-row"));

const sceneIds = () => api!.getSceneElements().map((el) => el.id);

describe("LayersPanel", () => {
  beforeEach(() => {
    api = null;
  });

  it("lists top-level elements topmost-first and reflects scene order", async () => {
    await render(<TestApp />);
    const bottom = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const middle = API.createElement({ type: "ellipse", x: 10, y: 10 });
    const top = API.createElement({ type: "diamond", x: 20, y: 20 });
    setElements([bottom, middle, top]);

    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    // display order is reverse of scene order
    expect(rows()[0].textContent).toContain("Diamond");
    expect(rows()[1].textContent).toContain("Ellipse");
    expect(rows()[2].textContent).toContain("Rectangle");
  });

  it("does not show bound text as a separate row", async () => {
    await render(<TestApp />);
    const container = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const text = API.createElement({
      type: "text",
      x: 5,
      y: 5,
      text: "label",
      containerId: container.id,
    });
    const containerWithBinding = {
      ...container,
      boundElements: [{ id: text.id, type: "text" }],
    } as ExcalidrawElement;
    setElements([containerWithBinding, text]);

    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
  });

  it("selects an element when its row is clicked", async () => {
    await render(<TestApp />);
    const rect = API.createElement({ type: "rectangle", x: 0, y: 0 });
    setElements([rect]);

    await waitFor(() => expect(rows()).toHaveLength(1));
    fireEvent.click(rows()[0]);

    await waitFor(() => {
      expect(api!.getAppState().selectedElementIds[rect.id]).toBe(true);
    });
  });

  it("reorders the scene when a row is dragged", async () => {
    await render(<TestApp />);
    const first = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const second = API.createElement({ type: "ellipse", x: 10, y: 10 });
    const third = API.createElement({ type: "diamond", x: 20, y: 20 });
    setElements([first, second, third]);

    await waitFor(() => expect(rows()).toHaveLength(3));
    const dataTransfer = makeDataTransfer();
    // Drag top row (index 0, the topmost `third`) onto bottom row (index 2)
    fireEvent.dragStart(rows()[0], { dataTransfer });
    fireEvent.dragOver(rows()[2], { dataTransfer });
    fireEvent.drop(rows()[2], { dataTransfer });

    await waitFor(() => {
      // `third` moved to bottom of the scene array (bottom of z-order)
      expect(sceneIds()).toEqual([third.id, first.id, second.id]);
    });
  });

  it("removes the layer when an element is soft-deleted", async () => {
    await render(<TestApp />);
    const first = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const second = API.createElement({ type: "ellipse", x: 10, y: 10 });
    setElements([first, second]);

    await waitFor(() => expect(rows()).toHaveLength(2));

    // Deletion is soft: onChange emits the deleted element with
    // `isDeleted: true` still in the array.
    setElements([first, { ...second, isDeleted: true }]);

    await waitFor(() => {
      expect(rows()).toHaveLength(1);
      expect(rows()[0].textContent).toContain("Rectangle");
    });
  });

  it("removes the container layer and its bound text on deletion", async () => {
    await render(<TestApp />);
    const container = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const text = API.createElement({
      type: "text",
      x: 5,
      y: 5,
      text: "label",
      containerId: container.id,
    });
    const boundContainer = {
      ...container,
      boundElements: [{ id: text.id, type: "text" }],
    } as ExcalidrawElement;
    setElements([boundContainer, text]);

    await waitFor(() => expect(rows()).toHaveLength(1));

    // Both container and bound text are marked deleted together.
    setElements([
      { ...boundContainer, isDeleted: true },
      { ...text, isDeleted: true },
    ]);

    await waitFor(() => {
      expect(rows()).toHaveLength(0);
    });
  });

  it("shows element text beside the shape type in a smaller label", async () => {
    await render(<TestApp />);
    const rect = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const text = API.createElement({
      type: "text",
      x: 5,
      y: 5,
      text: "Hello layer",
      containerId: rect.id,
    });
    const boundContainer = {
      ...rect,
      boundElements: [{ id: text.id, type: "text" }],
    } as ExcalidrawElement;
    const standaloneText = API.createElement({
      type: "text",
      x: 300,
      y: 0,
      text: "Plain note",
    });
    setElements([boundContainer, text, standaloneText]);

    await waitFor(() => expect(rows()).toHaveLength(2));
    // topmost-first: standaloneText, then boundContainer
    expect(rows()[0].querySelector(".layer-row__type")?.textContent).toBe(
      "Text",
    );
    expect(rows()[0].querySelector(".layer-row__text")?.textContent).toBe(
      "Plain note",
    );
    expect(rows()[1].querySelector(".layer-row__type")?.textContent).toBe(
      "Rectangle",
    );
    expect(rows()[1].querySelector(".layer-row__text")?.textContent).toBe(
      "Hello layer",
    );
  });

  it("centers the viewport on the element when its layer row is clicked", async () => {
    await render(<TestApp />);
    const rect = API.createElement({
      type: "rectangle",
      x: 1000,
      y: 2000,
      width: 100,
      height: 100,
    });
    setElements([rect]);

    await waitFor(() => expect(rows()).toHaveLength(1));
    fireEvent.click(rows()[0]);

    await waitFor(() => {
      const { scrollX, scrollY, width, height, zoom } = api!.getAppState();
      expect(Math.abs((1050 + scrollX) * zoom.value - width / 2)).toBeLessThan(
        120,
      );
      expect(Math.abs((2050 + scrollY) * zoom.value - height / 2)).toBeLessThan(
        120,
      );
    });
  });

  it("highlights the container row when its bound text is selected on canvas", async () => {
    await render(<TestApp />);
    const rect = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const text = API.createElement({
      type: "text",
      x: 5,
      y: 5,
      text: "label",
      containerId: rect.id,
    });
    const boundContainer = {
      ...rect,
      boundElements: [{ id: text.id, type: "text" }],
    } as ExcalidrawElement;
    setElements([boundContainer, text]);

    await waitFor(() => expect(rows()).toHaveLength(1));
    act(() => {
      api!.updateScene({
        appState: { selectedElementIds: { [text.id]: true } },
      });
    });
    await waitFor(() => {
      expect(rows()[0]).toHaveClass("layer-row--selected");
    });
  });

  it("brings a selected element to front via toolbar", async () => {
    await render(<TestApp />);
    const first = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const second = API.createElement({ type: "ellipse", x: 10, y: 10 });
    setElements([first, second]);

    await waitFor(() => expect(rows()).toHaveLength(2));
    act(() => {
      api!.updateScene({
        appState: { selectedElementIds: { [first.id]: true } },
      });
    });
    await waitFor(() => {
      expect(rows()[1]).toHaveClass("layer-row--selected");
    });

    const tools = document.querySelectorAll<HTMLButtonElement>(
      ".layers-panel__tool",
    );
    // tools order: sendToBack, sendBackward, bringForward, bringToFront
    fireEvent.click(tools[3]);

    await waitFor(() => {
      expect(sceneIds()).toEqual([second.id, first.id]);
    });
  });
});
