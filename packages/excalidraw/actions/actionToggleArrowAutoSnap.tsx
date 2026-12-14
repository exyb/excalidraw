import { CaptureUpdateAction } from "@excalidraw/history";

import { register } from "./register";

export const actionToggleArrowAutoSnap = register({
  name: "arrowAutoSnap",
  label: "labels.arrowAutoSnap",
  viewMode: false,
  trackEvent: {
    category: "canvas",
    predicate: (appState) => !appState.isArrowAutoSnapEnabled,
  },
  perform(elements, appState) {
    return {
      appState: {
        ...appState,
        isArrowAutoSnapEnabled: !this.checked!(appState),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    };
  },
  checked: (appState) => appState.isArrowAutoSnapEnabled,
});
