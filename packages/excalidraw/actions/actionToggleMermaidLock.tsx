import { CaptureUpdateAction } from "@excalidraw/history";

import { register } from "./register";

/**
 * Locks the canvas into "Mermaid mode": while enabled, closing the file first
 * verifies that the canvas can still be converted back to Mermaid.
 */
export const actionToggleMermaidLock = register({
  name: "mermaidLock",
  label: "labels.mermaidLock",
  viewMode: false,
  trackEvent: false,
  perform(elements, appState) {
    return {
      appState: {
        ...appState,
        isMermaidLockEnabled: !appState.isMermaidLockEnabled,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    };
  },
  checked: (appState) => appState.isMermaidLockEnabled,
});
