import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { openDesktopFileByPath } from "@excalidraw/excalidraw/data/filesystem";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/**
 * Re-open a file from the "Recent files" menu by path. The bytes are read by
 * the native side and loaded through the same `loadFromBlob` pipeline as the
 * regular Open action, so name/handle/files are restored identically.
 */
export const openRecentFile = async (
  excalidrawAPI: ExcalidrawImperativeAPI,
  path: string,
  name: string,
): Promise<boolean> => {
  const file = await openDesktopFileByPath(path, name);
  if (!file) {
    return false;
  }

  const appState = excalidrawAPI.getAppState();
  const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
  const loaded = await loadFromBlob(
    file,
    appState,
    elements,
    file.handle || null,
  );

  excalidrawAPI.updateScene({
    elements: loaded.elements,
    appState: loaded.appState,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  excalidrawAPI.addFiles(Object.values(loaded.files));
  return true;
};
