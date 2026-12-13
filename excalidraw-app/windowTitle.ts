import {
  getTauriInvoke,
  getDesktopPath,
} from "@excalidraw/excalidraw/data/filesystem";

import type { AppState } from "@excalidraw/excalidraw/types";

import { isShowFullPathInTitleEnabled } from "./recentFiles";

const FALLBACK_TITLE = "Excalidraw";

/**
 * Derive the native window title from the current document.
 *
 * - scratch / unnamed document -> "Excalidraw"
 * - named document -> the document name
 * - named document + "show full path" preference + a desktop handle -> the
 *   full path (falling back to the name when no path is available)
 */
export const buildWindowTitle = (
  appState: Pick<AppState, "name" | "fileHandle">,
  showFullPath: boolean,
): string => {
  const name = appState.name;
  if (!name) {
    return FALLBACK_TITLE;
  }
  if (showFullPath) {
    return getDesktopPath(appState.fileHandle) || name;
  }
  return name;
};

/** Push a title to the native window. No-op outside the Tauri desktop build. */
export const applyWindowTitle = (title: string) => {
  const invoke = getTauriInvoke();
  if (!invoke) {
    return;
  }
  void invoke("set_window_title", { title }).catch(() => {
    // setting the title is cosmetic; never let it break the app
  });
};

/** Recompute and apply the title from the supplied app state. */
export const syncWindowTitle = (
  appState: Pick<AppState, "name" | "fileHandle">,
) => {
  applyWindowTitle(buildWindowTitle(appState, isShowFullPathInTitleEnabled()));
};
