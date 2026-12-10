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
const DOCUMENT_SESSION_KEY = "excalidraw-document-session-active";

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

/** Whether the current tab has explicitly opened/created a document. */
export const isDocumentSessionActive = (): boolean =>
  readFlag(
    typeof window === "undefined" ? undefined : window.sessionStorage,
    DOCUMENT_SESSION_KEY,
  );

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
