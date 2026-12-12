import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { KEYS } from "@excalidraw/common";
import { vi } from "vitest";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { createCloseFileAction } from "../closeFileAction";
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

  it("resets the scene, clears persisted data and skips history capture", () => {
    const api = makeApi();
    const action = createCloseFileAction(api);

    window.localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS, "[]");
    window.localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify({ name: "some-file" }),
    );

    const result = action.perform([], {} as any, null, {} as any);

    expect(api.resetScene).toHaveBeenCalledTimes(1);
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS),
    ).toBeNull();
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE),
    ).toBeNull();
    expect(result).toEqual({ captureUpdate: CaptureUpdateAction.NEVER });
  });
});
