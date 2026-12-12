import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "./app_constants";

/**
 * The local AI page switcher stores the last opened page under this key. It is
 * deliberately independent of the "current document" session so that closing
 * a file can forget the page without touching the page list itself.
 */
export const AI_CURRENT_PAGE_KEY = "excalidraw-ai-pages-current";

/**
 * A cold launch should always start from an unnamed, empty scratch document.
 * `sessionStorage` survives reloads within a tab (so a reload keeps working on
 * the same document) but not a fresh app launch, which is exactly the lifetime
 * we want for "this tab is now working on a real document".
 */
export const DOCUMENT_SESSION_KEY = "excalidraw-document-session-active";

type SessionListener = () => void;
const listeners = new Set<SessionListener>();

const readFlag = (storage: Storage | undefined, key: string): boolean => {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
};

const writeFlag = (
  storage: Storage | undefined,
  key: string,
  active: boolean,
) => {
  try {
    if (active) {
      storage?.setItem(key, "1");
    } else {
      storage?.removeItem(key);
    }
  } catch {
    // ignore storage failures (private browsing, quota, ...)
  }
};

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
    // Default to restoring: after an explicit "open file" the user expects the
    // same document and title to be there on the next launch.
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

/**
 * Tauri keeps `sessionStorage` alive across app launches, so a persisted
 * session flag alone would make every cold start look like a reload of the
 * previous document. A fresh window navigation is the reliable signal for a
 * new app process; an in-app reload reports `reload` and should keep working
 * on the same document.
 */
const isFreshTauriNavigation = (): boolean => {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
    return false;
  }
  try {
    const entries = window.performance?.getEntriesByType?.("navigation") as
      | (PerformanceEntry & { type?: string })[]
      | undefined;
    return entries?.[0]?.type === "navigate";
  } catch {
    return false;
  }
};

/** Whether the current tab has explicitly opened/created a document. */
export const isDocumentSessionActive = (): boolean => {
  // On a real desktop launch, ignore the flag carried over from the previous
  // run — cold starts must land on a scratch document.
  if (isFreshTauriNavigation()) {
    return false;
  }
  return readFlag(
    typeof window === "undefined" ? undefined : window.sessionStorage,
    DOCUMENT_SESSION_KEY,
  );
};

/** Mark the current document as the one being actively worked on. */
export const activateDocumentSession = () =>
  writeFlag(
    typeof window === "undefined" ? undefined : window.sessionStorage,
    DOCUMENT_SESSION_KEY,
    true,
  );

/** Forget the persisted scene so a cold launch can't resurrect the last file. */
export const clearPersistedScene = () => {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    window.localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE);
    window.localStorage.removeItem(AI_CURRENT_PAGE_KEY);
    // Also drop the session marker: Tauri persists sessionStorage across app
    // launches, and a later reload must not resurrect the previous document.
    window.sessionStorage.removeItem(DOCUMENT_SESSION_KEY);
  } catch {
    // ignore storage failures
  }
};

/** Subscribe to document lifecycle changes (close / new). */
export const onDocumentSessionChange = (listener: SessionListener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const notify = () => listeners.forEach((listener) => listener());

/**
 * Close the current file and drop the user on a brand-new scratch document.
 * Clears the canvas, the file handle, the document name, persisted scene data
 * and the AI page association, then lets listeners (page switcher, name
 * breadcrumb, ...) refresh themselves.
 */
export const closeCurrentFile = (excalidrawAPI: ExcalidrawImperativeAPI) => {
  // resetScene drops the elements, the file handle, the document name and the
  // undo history in one go, while deliberately keeping the user's theme.
  excalidrawAPI.resetScene();

  writeFlag(
    typeof window === "undefined" ? undefined : window.sessionStorage,
    DOCUMENT_SESSION_KEY,
    false,
  );
  clearPersistedScene();
  notify();
};
