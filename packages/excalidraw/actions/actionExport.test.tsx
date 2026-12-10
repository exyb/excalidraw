import { queryByTestId } from "@testing-library/react";
import { vi } from "vitest";

import { Excalidraw } from "../index";
import { fileSave } from "../data/filesystem";

import {
  act,
  fireEvent,
  render,
  toggleMenu,
  waitFor,
} from "../tests/test-utils";

import { actionSaveFileToDisk } from "./actionExport";

const { h } = window;

// There is no file picker in jsdom, so let each test decide how saving ends.
vi.mock("../data/filesystem", async (importOriginal) => {
  const module = await importOriginal<typeof import("../data/filesystem")>();

  return {
    ...module,
    fileSave: vi.fn(),
  };
});

const createFileHandle = (name: string) =>
  ({ kind: "file", name } as FileSystemFileHandle);

const saveAsDialog = () =>
  document.querySelector<HTMLElement>(".ExportDialog--json");

const saveToDiskButton = () =>
  saveAsDialog()!.querySelector<HTMLButtonElement>(".Card-button")!;

describe("saving the scene as a file", () => {
  let container: HTMLElement;

  beforeEach(async () => {
    vi.mocked(fileSave).mockReset();

    ({ container } = await render(<Excalidraw />));

    act(() => {
      h.app.setState({ name: "first" });
    });
  });

  /** opens the dialog the way the main menu does, returns the menu item */
  const openSaveAsDialog = async () => {
    toggleMenu(container);

    const menuItem = queryByTestId(container, "json-export-button")!;

    await act(async () => {
      fireEvent.click(menuItem);
    });

    await waitFor(() => expect(saveAsDialog()).not.toBeNull());

    return menuItem;
  };

  it('is offered as "Save as..." in the menu and in the dialog', async () => {
    const menuItem = await openSaveAsDialog();

    expect(menuItem.textContent).toBe("Save as...");
    expect(menuItem.getAttribute("aria-label")).toBe("Save as...");
    expect(
      saveAsDialog()!.closest(".Dialog")!.querySelector(".Dialog__titleContent")
        ?.textContent,
    ).toBe("Save as...");
  });

  it("saves under the file name typed right before clicking", async () => {
    const fileHandle = createFileHandle("second.excalidraw");
    vi.mocked(fileSave).mockResolvedValue(fileHandle);

    await openSaveAsDialog();

    const fileNameInput =
      saveAsDialog()!.querySelector<HTMLInputElement>(".ProjectName input")!;

    fileNameInput.focus();
    fireEvent.change(fileNameInput, { target: { value: "second" } });

    // A click is preceded by a pointerdown, and WebKitGTK doesn't blur the
    // focused input in between, so the name must be committed by then.
    fireEvent.pointerDown(saveToDiskButton());
    fireEvent.click(saveToDiskButton());

    await waitFor(() => expect(h.state.openDialog).toBeNull());

    expect(vi.mocked(fileSave).mock.calls[0][1]).toEqual(
      expect.objectContaining({ name: "second", fileHandle: null }),
    );

    // The saved file becomes the current one, so the document takes its name.
    expect(h.state.fileHandle).toBe(fileHandle);
    expect(h.state.name).toBe("second");
  });

  it("takes the name the file was saved under", async () => {
    const fileHandle = createFileHandle("second.excalidraw");
    vi.mocked(fileSave).mockResolvedValue(fileHandle);

    await act(async () => {
      await h.app.actionManager.executeAction(actionSaveFileToDisk, "ui");
    });

    expect(h.state.fileHandle).toBe(fileHandle);
    expect(h.state.name).toBe("second");
  });

  it("keeps the current file and name when saving is cancelled", async () => {
    const currentFile = createFileHandle("first.excalidraw");

    act(() => {
      h.app.setState({ fileHandle: currentFile });
    });

    vi.mocked(fileSave).mockRejectedValue(
      new DOMException("The user aborted a request.", "AbortError"),
    );

    await act(async () => {
      await h.app.actionManager.executeAction(actionSaveFileToDisk, "ui");
    });

    expect(h.state.fileHandle).toBe(currentFile);
    expect(h.state.name).toBe("first");
  });
});
