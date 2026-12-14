import {
  getMermaidDefinition,
  isMermaidCanvasConvertible,
} from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/**
 * When the Mermaid lock is enabled, verify that the currently open canvas can
 * still be converted back to Mermaid before closing the file. Returns false
 * when the user chose to cancel the close.
 *
 * The lock only guards scenes that were actually created from Mermaid (i.e.
 * carry the Mermaid metadata); ordinary sketches are unaffected.
 */
export const confirmMermaidLockOnClose = (
  excalidrawAPI: ExcalidrawImperativeAPI,
): boolean => {
  if (typeof excalidrawAPI.getAppState !== "function") {
    return true;
  }
  const appState = excalidrawAPI.getAppState();
  if (!appState.isMermaidLockEnabled) {
    return true;
  }

  if (typeof excalidrawAPI.getSceneElements !== "function") {
    return true;
  }
  const elements = excalidrawAPI.getSceneElements();
  if (!getMermaidDefinition(elements)) {
    // not a Mermaid-backed canvas — the lock has nothing to guard
    return true;
  }
  if (isMermaidCanvasConvertible(elements)) {
    return true;
  }

  return window.confirm(
    "This canvas is locked to Mermaid but can no longer be converted back to a Mermaid definition. Closing the file will lose the Mermaid source. Close anyway?",
  );
};
