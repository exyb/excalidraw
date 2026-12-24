import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import {
  fileSave,
  getDesktopPath,
  getTauriInvoke,
  isDesktopFileHandle,
  openDesktopFileByPath,
} from "@excalidraw/excalidraw/data/filesystem";
import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";

import type {
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";

import {
  getAutoSaveInterval,
  getAutoSaveMode,
  subscribeAutoSaveSettings,
} from "./autoSaveSettings";

import type { AutoSaveMode } from "./autoSaveSettings";

/**
 * Debounce for realtime autosave. Coalesces the burst of `onChange` events
 * emitted while dragging/drawing into a single disk write, while still feeling
 * instantaneous (100ms is imperceptible and far shorter than the interval mode).
 */
const REALTIME_DEBOUNCE_MS = 100;

/**
 * Path of the scratch autosave file inside the desktop app's data directory.
 * Returned by the native `get_autosave_file_path` command (which creates the
 * parent directory), so a brand-new document is always backed up on disk even
 * before the user picks a location with Save.
 */
export const getAutosaveFilePath = async (): Promise<string | null> => {
  const invoke = getTauriInvoke();
  if (!invoke) {
    return null;
  }
  try {
    const path = await invoke("get_autosave_file_path");
    return typeof path === "string" && path ? path : null;
  } catch {
    return null;
  }
};

/**
 * Restore the scratch autosave file from disk when localStorage holds no
 * scene (e.g. storage was cleared or a crash happened before it flushed).
 * Deliberately returns no fileHandle so the restored document stays a scratch
 * document that keeps autosaving to the same temporary file.
 */
export const loadScratchAutosave = async (
  excalidrawAPI: ExcalidrawImperativeAPI,
): Promise<ExcalidrawInitialDataState | null> => {
  const path = await getAutosaveFilePath();
  if (!path) {
    return null;
  }
  const file = await openDesktopFileByPath(path, "Untitled");
  if (!file) {
    return null;
  }
  try {
    const loaded = await loadFromBlob(file, null, null, null);
    if (!loaded.elements?.length) {
      return null;
    }
    excalidrawAPI.addFiles(Object.values(loaded.files));
    // Force scratch identity: the temporary file must not be mistaken for a
    // user-saved document (title bar / recent files / save-to-active-file).
    return {
      elements: loaded.elements,
      appState: { ...loaded.appState, name: null, fileHandle: null },
    };
  } catch {
    return null;
  }
};

/**
 * Signature covering everything that changes the *content* of a document,
 * deliberately excluding transient UI state (selection, cursor, scroll, ...)
 * so canvas interaction doesn't trigger pointless disk writes.
 */
export const computeSceneSignature = (
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  name: string | null,
  targetPath: string | null,
): string => {
  const elementsSig = elements
    .map(
      (el) =>
        `${el.id}:${el.version}:${el.versionNonce}${el.isDeleted ? ":d" : ""}`,
    )
    .join("|");
  const filesSig = Object.keys(files)
    .sort()
    .map((id) => {
      const file = files[id];
      return `${id}:${file.mimeType}:${
        file.dataURL.length
      }:${file.dataURL.slice(-32)}`;
    })
    .join("|");
  return `${targetPath ?? ""}\0${name ?? ""}\0${elementsSig}\0${filesSig}`;
};

/**
 * Writes the current scene to `targetPath` (or resolves the active document's
 * file / scratch autosave file when omitted). Silent by design: autosave must
 * never show dialogs or toasts.
 */
export const saveSceneToDisk = async (
  excalidrawAPI: ExcalidrawImperativeAPI,
  explicitPath?: string | null,
): Promise<string | null> => {
  const appState = excalidrawAPI.getAppState();
  const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
  const files = excalidrawAPI.getFiles();

  const handle = appState.fileHandle;
  const invoke = getTauriInvoke();

  // On web (no Tauri bridge), only auto-overwrite an already-granted handle;
  // there is no way to silently write a scratch file in a browser sandbox.
  if (!invoke) {
    if (handle && !isDesktopFileHandle(handle)) {
      const json = serializeAsJSON(elements, appState, files, "local");
      await fileSave(new Blob([json], { type: "application/json" }), {
        name: appState.name || "Untitled",
        extension: "excalidraw",
        description: "Excalidraw file",
        fileHandle: handle,
      });
      return handle.name;
    }
    return null;
  }

  const targetPath =
    explicitPath ?? getDesktopPath(handle) ?? (await getAutosaveFilePath());
  if (!targetPath) {
    return null;
  }

  const json = serializeAsJSON(elements, appState, files, "local");
  const bytes = new TextEncoder().encode(json);
  await invoke("write_desktop_file", {
    path: targetPath,
    bytes: Array.from(bytes),
  });
  return targetPath;
};

/**
 * Coordinates autosave for a mounted editor. Reconfigures itself live when the
 * user changes the mode or interval in Preferences.
 *
 * - `realtime` (default): save shortly after any meaningful content change
 * - `interval`: save on a timer (default 1000ms, configurable)
 * - `off`: no automatic disk writes
 *
 * Writes are serialized so a slow write can never interleave with a newer one;
 * any change arriving while a write is in flight is saved on the next pass.
 */
export class AutoSaveController {
  private readonly api: ExcalidrawImperativeAPI;
  private mode: AutoSaveMode = "off";
  private interval = 1000;
  private inFlight: Promise<void> | null = null;
  private dirtyWhileWriting = false;
  private lastSignature: string | null = null;
  private scratchPath: string | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private intervalTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribeOnChange: (() => void) | null = null;
  private unsubscribeSettings: (() => void) | null = null;
  private disposed = false;

  constructor(api: ExcalidrawImperativeAPI) {
    this.api = api;
  }

  public start = () => {
    this.disposed = false;
    this.unsubscribeSettings = subscribeAutoSaveSettings(() =>
      this.configure(),
    );
    // Don't flush on startup: the scene and its fileHandle are restored
    // asynchronously, so an immediate write could hit the scratch path for a
    // document that is actually bound to a saved file. The first real change
    // (including the initial scene load) triggers the first write instead.
    this.configure(false);
  };

  public dispose = () => {
    this.disposed = true;
    this.clearTimers();
    this.unsubscribeOnChange?.();
    this.unsubscribeOnChange = null;
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
  };

  /** Reconfigure from persisted preferences (called on start and on change). */
  public configure = (flushNow = true) => {
    if (this.disposed) {
      return;
    }
    this.clearTimers();
    this.unsubscribeOnChange?.();
    this.unsubscribeOnChange = null;

    this.mode = getAutoSaveMode();
    this.interval = getAutoSaveInterval();

    if (this.mode === "realtime") {
      this.unsubscribeOnChange = this.api.onChange(this.onSceneChange);
    } else if (this.mode === "interval") {
      this.intervalTimer = setInterval(() => {
        void this.flush();
      }, this.interval);
    }

    if (flushNow) {
      // Persist any changes made while autosave was off / before switching mode.
      void this.flush();
    }
  };

  /** Force a save attempt now (e.g. on blur/unload or after a settings change). */
  public flush = async (): Promise<void> => {
    if (this.disposed || this.mode === "off") {
      return;
    }
    if (this.inFlight) {
      this.dirtyWhileWriting = true;
      return;
    }

    const appState = this.api.getAppState();
    const targetPath = getDesktopPath(appState.fileHandle);
    const elements = this.api.getSceneElementsIncludingDeleted();
    const files = this.api.getFiles();
    const signature = computeSceneSignature(
      elements,
      files,
      appState.name,
      targetPath ?? this.scratchPath,
    );

    if (signature === this.lastSignature) {
      return;
    }

    this.inFlight = saveSceneToDisk(this.api, targetPath)
      .then((savedPath) => {
        if (!savedPath) {
          return;
        }
        if (targetPath === null) {
          this.scratchPath = savedPath;
          this.lastSignature = computeSceneSignature(
            elements,
            files,
            appState.name,
            savedPath,
          );
        } else {
          this.lastSignature = signature;
        }
      })
      .catch((error) => {
        console.warn("autosave failed", error);
        // Allow retry on the next change/tick.
        this.lastSignature = null;
      })
      .finally(() => {
        this.inFlight = null;
        if (this.dirtyWhileWriting) {
          this.dirtyWhileWriting = false;
          void this.flush();
        }
      });

    await this.inFlight;
  };

  private onSceneChange = () => {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.flush();
    }, REALTIME_DEBOUNCE_MS);
  };

  private clearTimers = () => {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  };
}
