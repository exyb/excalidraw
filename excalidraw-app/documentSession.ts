import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "./app_constants";
import { clearCurrentFile } from "./recentFiles";

/**
 * Whether the app should restore the last autosaved scene on startup. This is
 * a user preference stored in localStorage so it survives app restarts and is
 * deliberately not touched by `clearPersistedScene()`.
 */
export const isRestoreLastFileEnabled = (): boolean => {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    const value = window.localStorage.getItem(STORAGE_KEYS.RESTORE_LAST_FILE);
    return value === null || value === "1";
  } catch {
    return true;
  }
};

export const setRestoreLastFileEnabled = (enabled: boolean) => {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.RESTORE_LAST_FILE,
      enabled ? "1" : "0",
    );
  } catch {
    // ignore storage failures
  }
};

/** Forget the persisted scene so a scratch document starts truly empty. */
export const clearPersistedScene = () => {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    window.localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE);
    clearCurrentFile();
  } catch {
    // ignore storage failures
  }
};

/**
 * Close the current file and drop the user on a brand-new scratch document.
 * Resets the canvas, the file handle and the document name in one go while
 * deliberately keeping the user's theme and preferences.
 */
export const closeCurrentFile = (excalidrawAPI: ExcalidrawImperativeAPI) => {
  // resetScene drops the elements, the file handle, the document name and the
  // undo history in one go, while deliberately keeping the user's theme.
  excalidrawAPI.resetScene();
  clearPersistedScene();
};
