import { KEYS } from "@excalidraw/common";

import type { ExcalidrawTextElement } from "@excalidraw/element/types";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer, UI } from "./helpers/ui";
import { getTextEditor, updateTextEditor } from "./queries/dom";
import { act, render } from "./test-utils";

const { h } = window;

const mouse = new Pointer("mouse");

describe("F2 edit selected text", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw handleKeyboardGlobally={true} />);
  });

  it("edits the text of a newly added rectangle", async () => {
    const rectangle = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    act(() => {
      API.setElements([rectangle]);
      API.setSelectedElements([rectangle]);
    });

    Keyboard.keyPress(KEYS.F2);

    const editor = await getTextEditor();
    expect(editor).not.toBeNull();
    expect(h.state.editingTextElement?.containerId).toBe(rectangle.id);
    expect(h.elements).toHaveLength(2);

    updateTextEditor(editor, "hello");
    Keyboard.exitTextEditor(editor);

    const text = h.elements.find(
      (element) => element.type === "text",
    ) as ExcalidrawTextElement;
    expect(text.text).toBe("hello");
    expect(text.containerId).toBe(rectangle.id);
    expect(h.elements[0].boundElements).toEqual([
      { type: "text", id: text.id },
    ]);
  });

  it("works right after drawing a rectangle with the toolbar", async () => {
    const rectangle = UI.createElement("rectangle", {
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    expect(API.getSelectedElements().map((element) => element.id)).toEqual([
      rectangle.id,
    ]);

    Keyboard.keyPress(KEYS.F2);

    await getTextEditor();
    expect(h.state.editingTextElement?.containerId).toBe(rectangle.id);
    expect(
      h.elements.filter((element) => element.type === "text"),
    ).toHaveLength(1);
  });

  it("leaves double-click behavior unchanged", async () => {
    const rectangle = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
      backgroundColor: "transparent",
    });
    act(() => {
      API.setElements([rectangle]);
      UI.clickTool("selection");
    });

    // off-center interior of a transparent container: selection mode creates
    // a free text element rather than binding it to the rectangle
    mouse.doubleClickAt(140, 120);

    await getTextEditor();
    expect(h.state.editingTextElement?.containerId ?? null).toBeNull();
    expect(
      h.elements.filter((element) => element.type === "text"),
    ).toHaveLength(1);
  });

  it("edits the existing bound text instead of creating another one", async () => {
    const rectangle = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    const boundText = API.createElement({
      type: "text",
      text: "ola",
      x: 190,
      y: 145,
      width: 20,
      height: 10,
      containerId: rectangle.id,
    });
    act(() => {
      API.setElements([rectangle, boundText]);
      API.updateElement(rectangle, {
        boundElements: [{ type: "text", id: boundText.id }],
      });
      API.setSelectedElements([rectangle]);
    });

    Keyboard.keyPress(KEYS.F2);

    const editor = await getTextEditor();
    expect(h.state.editingTextElement?.id).toBe(boundText.id);
    expect(h.elements).toHaveLength(2);
    expect(editor.value).toBe("ola");
  });

  it("edits a standalone selected text element", async () => {
    const text = API.createElement({
      type: "text",
      text: "ola",
      x: 100,
      y: 100,
    });
    act(() => {
      API.setElements([text]);
      API.setSelectedElements([text]);
    });

    Keyboard.keyPress(KEYS.F2);

    const editor = await getTextEditor();
    expect(h.state.editingTextElement?.id).toBe(text.id);
    expect(h.elements).toHaveLength(1);
    expect(editor.value).toBe("ola");
  });

  it("does nothing without a single text-editable selection", async () => {
    const rectangle = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    const another = API.createElement({
      type: "rectangle",
      x: 400,
      y: 100,
      width: 200,
      height: 100,
    });
    act(() => {
      API.setElements([rectangle, another]);
    });

    Keyboard.keyPress(KEYS.F2);
    expect(h.state.editingTextElement).toBeNull();
    expect(await getTextEditor({ waitForEditor: false })).toBeNull();

    act(() => {
      API.setSelectedElements([rectangle, another]);
    });
    Keyboard.keyPress(KEYS.F2);
    expect(h.state.editingTextElement).toBeNull();
    expect(await getTextEditor({ waitForEditor: false })).toBeNull();
    expect(h.elements).toHaveLength(2);
  });
});
