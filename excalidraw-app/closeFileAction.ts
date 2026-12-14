import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { KEYS } from "@excalidraw/common";

import type { Action, ActionName } from "@excalidraw/excalidraw/actions/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { closeCurrentFile } from "./documentSession";
import { confirmMermaidLockOnClose } from "./mermaidCloseCheck";

/**
 * Ctrl/Cmd+W closes the current file and drops back onto a scratch document,
 * mirroring the main-menu "Close file" entry.
 *
 * This is registered as a real Excalidraw action (rather than a raw DOM
 * listener) so it flows through the existing keyboard pipeline: the action
 * manager calls `preventDefault()`/`stopPropagation()` on a matching keypress
 * (essential because browsers otherwise close the tab on Ctrl+W), and the
 * shortcut works even when focus sits inside the text editor thanks to the
 * app's `handleKeyboardGlobally` setting.
 */
export const createCloseFileAction = (
  excalidrawAPI: ExcalidrawImperativeAPI,
): Action => ({
  name: "closeFile" as ActionName,
  label: "Close file",
  trackEvent: false,
  perform: () => {
    if (!confirmMermaidLockOnClose(excalidrawAPI)) {
      return { captureUpdate: CaptureUpdateAction.NEVER };
    }
    closeCurrentFile(excalidrawAPI);
    // resetScene() already clears elements, state and history, so don't record
    // another undo step for the close itself.
    return { captureUpdate: CaptureUpdateAction.NEVER };
  },
  keyTest: (event) =>
    event.key === KEYS.W &&
    event[KEYS.CTRL_OR_CMD] &&
    !event.shiftKey &&
    !event.altKey,
});
