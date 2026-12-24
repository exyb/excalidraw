import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import { createDesktopFileHandle } from "@excalidraw/excalidraw/data/filesystem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AutoSaveController,
  computeSceneSignature,
  getAutosaveFilePath,
  saveSceneToDisk,
} from "../autoSave";
import {
  AUTO_SAVE_DEFAULT_INTERVAL,
  AUTO_SAVE_MIN_INTERVAL,
  getAutoSaveInterval,
  getAutoSaveMode,
  setAutoSaveInterval,
  setAutoSaveMode,
  subscribeAutoSaveSettings,
} from "../autoSaveSettings";
import { STORAGE_KEYS } from "../app_constants";

import type {
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";

const SCRATCH_PATH =
  "/home/bobo/.local/share/com.excalidraw.desktop/autosave/scratch.excalidraw";

const makeElement = (
  id: string,
  version = 1,
  versionNonce = 123,
): ExcalidrawElement =>
  ({
    id,
    version,
    versionNonce,
    isDeleted: false,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  } as unknown as ExcalidrawElement);

const makeApi = (opts?: {
  elements?: readonly ExcalidrawElement[];
  files?: BinaryFiles;
  filePath?: string | null;
  name?: string | null;
}) => {
  let elements = opts?.elements ?? [makeElement("rect-1")];
  const files = opts?.files ?? {};
  const listeners = new Set<() => void>();
  const appState = {
    ...getDefaultAppState(),
    name: opts?.name ?? null,
    fileHandle: opts?.filePath
      ? createDesktopFileHandle(
          `${opts.name ?? "drawing"}.excalidraw`,
          opts.filePath,
        )
      : null,
  };

  return {
    api: {
      getAppState: () => appState,
      getSceneElementsIncludingDeleted: () => elements,
      getFiles: () => files,
      addFiles: vi.fn(),
      onChange: (cb: () => void) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    } as unknown as ExcalidrawImperativeAPI,
    setElements: (next: readonly ExcalidrawElement[]) => {
      elements = next;
    },
    setFilePath: (path: string | null, name?: string | null) => {
      appState.fileHandle = path
        ? createDesktopFileHandle(`${name ?? "drawing"}.excalidraw`, path)
        : null;
      if (name !== undefined) {
        appState.name = name;
      }
    },
    emitChange: () => {
      listeners.forEach((cb) => cb());
    },
    listenerCount: () => listeners.size,
  };
};

describe("autoSave settings", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to realtime and a 1000ms interval", () => {
    expect(getAutoSaveMode()).toBe("realtime");
    expect(getAutoSaveInterval()).toBe(AUTO_SAVE_DEFAULT_INTERVAL);
  });

  it("persists mode and clamps interval", () => {
    setAutoSaveMode("interval");
    expect(getAutoSaveMode()).toBe("interval");
    setAutoSaveMode("off");
    expect(getAutoSaveMode()).toBe("off");
    setAutoSaveMode("realtime");
    expect(getAutoSaveMode()).toBe("realtime");

    setAutoSaveInterval(250);
    expect(getAutoSaveInterval()).toBe(250);
    setAutoSaveInterval(10);
    expect(getAutoSaveInterval()).toBe(AUTO_SAVE_MIN_INTERVAL);
    setAutoSaveInterval(999999);
    expect(getAutoSaveInterval()).toBe(60_000);
  });

  it("falls back on corrupt stored values", () => {
    window.localStorage.setItem(STORAGE_KEYS.AUTO_SAVE_MODE, "bogus");
    window.localStorage.setItem(
      STORAGE_KEYS.AUTO_SAVE_INTERVAL,
      "not-a-number",
    );
    expect(getAutoSaveMode()).toBe("realtime");
    expect(getAutoSaveInterval()).toBe(AUTO_SAVE_DEFAULT_INTERVAL);
  });

  it("notifies subscribers when settings change", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAutoSaveSettings(listener);
    setAutoSaveMode("interval");
    setAutoSaveInterval(2000);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setAutoSaveMode("off");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("scene signature", () => {
  it("changes only on content, name or target path changes", () => {
    const files: BinaryFiles = {};
    const base = computeSceneSignature([makeElement("a")], files, null, null);
    expect(computeSceneSignature([makeElement("a")], files, null, null)).toBe(
      base,
    );
    expect(
      computeSceneSignature([makeElement("a", 2, 999)], files, null, null),
    ).not.toBe(base);
    expect(
      computeSceneSignature([makeElement("a")], files, "named", null),
    ).not.toBe(base);
    expect(
      computeSceneSignature(
        [makeElement("a")],
        files,
        null,
        "/tmp/a.excalidraw",
      ),
    ).not.toBe(base);
  });
});

describe("AutoSaveController", () => {
  let invoke: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    invoke = vi.fn(async (command: string) => {
      if (command === "get_autosave_file_path") {
        return SCRATCH_PATH;
      }
      return undefined;
    });
    (
      globalThis as typeof globalThis & {
        __TAURI_INTERNALS__?: { invoke?: unknown };
      }
    ).__TAURI_INTERNALS__ = { invoke };
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (
      globalThis as typeof globalThis & {
        __TAURI_INTERNALS__?: unknown;
      }
    ).__TAURI_INTERNALS__;
  });

  it("resolves the scratch autosave path via native command", async () => {
    expect(await getAutosaveFilePath()).toBe(SCRATCH_PATH);
  });

  it("writes a brand-new document to the scratch file, then to the saved file", async () => {
    const { api, emitChange, setFilePath, setElements } = makeApi();
    const controller = new AutoSaveController(api);
    controller.start();

    emitChange();
    await vi.advanceTimersByTimeAsync(150);

    const scratchWrite = invoke.mock.calls.find(
      ([cmd]) => cmd === "write_desktop_file",
    );
    expect(scratchWrite?.[1].path).toBe(SCRATCH_PATH);
    expect(
      JSON.parse(
        new TextDecoder().decode(new Uint8Array(scratchWrite![1].bytes)),
      ).elements,
    ).toHaveLength(1);

    // First manual save gives the document a real path; autosave follows it.
    invoke.mockClear();
    setFilePath("/home/bobo/Documents/diagram.excalidraw", "diagram");
    setElements([makeElement("a"), makeElement("b")]);
    emitChange();
    await vi.advanceTimersByTimeAsync(150);

    const writes = invoke.mock.calls.filter(
      ([cmd]) => cmd === "write_desktop_file",
    );
    expect(writes.length).toBeGreaterThanOrEqual(1);
    expect(writes[0][1].path).toBe("/home/bobo/Documents/diagram.excalidraw");
    expect(
      JSON.parse(new TextDecoder().decode(new Uint8Array(writes[0][1].bytes)))
        .elements,
    ).toHaveLength(2);

    controller.dispose();
  });

  it("skips duplicate writes when nothing changed", async () => {
    const { api, emitChange } = makeApi();
    const controller = new AutoSaveController(api);
    controller.start();

    emitChange();
    await vi.advanceTimersByTimeAsync(150);
    emitChange();
    await vi.advanceTimersByTimeAsync(150);

    const writes = invoke.mock.calls.filter(
      ([cmd]) => cmd === "write_desktop_file",
    );
    expect(writes).toHaveLength(1);
    controller.dispose();
  });

  it("respects interval mode and reconfigures live", async () => {
    setAutoSaveMode("interval");
    setAutoSaveInterval(500);
    const { api, setElements } = makeApi();
    const controller = new AutoSaveController(api);
    controller.start();

    const writeCount = () =>
      invoke.mock.calls.filter(([cmd]) => cmd === "write_desktop_file").length;

    // First tick persists the initial scene; a second tick with no changes is
    // deduplicated by the signature check.
    await vi.advanceTimersByTimeAsync(500);
    expect(writeCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(writeCount()).toBe(1);

    setElements([makeElement("a"), makeElement("b")]);
    await vi.advanceTimersByTimeAsync(500);
    expect(writeCount()).toBe(2);

    setAutoSaveInterval(200);
    setElements([makeElement("a"), makeElement("b"), makeElement("c")]);
    await vi.advanceTimersByTimeAsync(200);
    expect(writeCount()).toBe(3);

    controller.dispose();
  });

  it("does not write when autosave is off", async () => {
    setAutoSaveMode("off");
    const { api, emitChange } = makeApi();
    const controller = new AutoSaveController(api);
    controller.start();

    emitChange();
    await vi.advanceTimersByTimeAsync(1000);
    await controller.flush();

    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === "write_desktop_file"),
    ).toHaveLength(0);
    controller.dispose();
  });

  it("saveSceneToDisk writes to the active document path", async () => {
    const { api } = makeApi({
      filePath: "/tmp/notes.excalidraw",
      name: "notes",
    });
    await saveSceneToDisk(api);
    expect(invoke).toHaveBeenCalledWith(
      "write_desktop_file",
      expect.objectContaining({ path: "/tmp/notes.excalidraw" }),
    );
  });
});
