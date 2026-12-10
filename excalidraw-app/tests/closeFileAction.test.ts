import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { KEYS } from "@excalidraw/common";
import { vi } from "vitest";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { createCloseFileAction } from "../closeFileAction";
import {
  activateDocumentSession,
  AI_CURRENT_PAGE_KEY,
  isDocumentSessionActive,
} from "../documentSession";
import { STORAGE_KEYS } from "../app_constants";

const makeApi = () =>
  ({
    resetScene: vi.fn(),
  } as unknown as ExcalidrawImperativeAPI);

const keyEvent = (key: string, init: Partial<KeyboardEvent> = {}) =>
  ({
    key,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    ...init,
  } as KeyboardEvent);

describe("Ctrl+W close file action", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it("matches Ctrl/Cmd+W only, without shift or alt", () => {
    const action = createCloseFileAction(makeApi());
    const ctrl = { [KEYS.CTRL_OR_CMD]: true };

    expect(
      action.keyTest?.(keyEvent("w", ctrl), {} as any, [], {} as any),
    ).toBe(true);
    expect(
      action.keyTest?.(
        keyEvent("w", { ...ctrl, shiftKey: true }),
        {} as any,
        [],
        {} as any,
      ),
    ).toBe(false);
    expect(
      action.keyTest?.(
        keyEvent("w", { ...ctrl, altKey: true }),
        {} as any,
        [],
        {} as any,
      ),
    ).toBe(false);
    // plain "w" (used by toggleWrap) must not close the file
    expect(action.keyTest?.(keyEvent("w"), {} as any, [], {} as any)).toBe(
      false,
    );
  });

  it("resets the scene, forgets the session and skips history capture", () => {
    const api = makeApi();
    const action = createCloseFileAction(api);

    activateDocumentSession();
    window.localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS, "[]");
    window.localStorage.setItem(AI_CURRENT_PAGE_KEY, "some-page");
    expect(isDocumentSessionActive()).toBe(true);

    const result = action.perform([], {} as any, null, {} as any);

    expect(api.resetScene).toHaveBeenCalledTimes(1);
    expect(isDocumentSessionActive()).toBe(false);
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS),
    ).toBeNull();
    expect(window.localStorage.getItem(AI_CURRENT_PAGE_KEY)).toBeNull();
    expect(result).toEqual({ captureUpdate: CaptureUpdateAction.NEVER });
  });
});
