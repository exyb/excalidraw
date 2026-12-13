import { beforeEach, describe, expect, it } from "vitest";

import { STORAGE_KEYS } from "../app_constants";
import {
  clearCurrentFile,
  getCurrentFile,
  getRecentFiles,
  isShowFullPathInTitleEnabled,
  MAX_RECENT_FILES,
  recordRecentFile,
  setCurrentFile,
  setShowFullPathInTitleEnabled,
} from "../recentFiles";

describe("recentFiles", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("records files newest-first and de-duplicates by path", () => {
    recordRecentFile("first", "/tmp/first.excalidraw");
    recordRecentFile("second", "/tmp/second.excalidraw");
    recordRecentFile("first-renamed", "/tmp/first.excalidraw");

    expect(getRecentFiles()).toEqual([
      { name: "first-renamed", path: "/tmp/first.excalidraw" },
      { name: "second", path: "/tmp/second.excalidraw" },
    ]);
  });

  it("caps the list at MAX_RECENT_FILES", () => {
    for (let i = 0; i < MAX_RECENT_FILES + 4; i++) {
      recordRecentFile(`file${i}`, `/tmp/file${i}.excalidraw`);
    }
    const recent = getRecentFiles();
    expect(recent).toHaveLength(MAX_RECENT_FILES);
    expect(recent[0].name).toBe(`file${MAX_RECENT_FILES + 3}`);
    expect(recent[recent.length - 1].name).toBe("file4");
  });

  it("tolerates corrupt storage", () => {
    window.localStorage.setItem(STORAGE_KEYS.RECENT_FILES, "{not json");
    expect(getRecentFiles()).toEqual([]);
    window.localStorage.setItem(STORAGE_KEYS.RECENT_FILES, "null");
    expect(getRecentFiles()).toEqual([]);
  });

  it("show-full-path preference defaults off and persists", () => {
    expect(isShowFullPathInTitleEnabled()).toBe(false);
    setShowFullPathInTitleEnabled(true);
    expect(isShowFullPathInTitleEnabled()).toBe(true);
    setShowFullPathInTitleEnabled(false);
    expect(isShowFullPathInTitleEnabled()).toBe(false);
  });

  it("records the current file whenever a recent file is recorded", () => {
    recordRecentFile("first", "/tmp/first.excalidraw");
    expect(getCurrentFile()).toEqual({
      name: "first",
      path: "/tmp/first.excalidraw",
    });

    recordRecentFile("second", "/tmp/second.excalidraw");
    expect(getCurrentFile()).toEqual({
      name: "second",
      path: "/tmp/second.excalidraw",
    });
  });

  it("supports explicit current-file set/clear", () => {
    setCurrentFile("draft", "/tmp/draft.excalidraw");
    expect(getCurrentFile()).toEqual({
      name: "draft",
      path: "/tmp/draft.excalidraw",
    });
    clearCurrentFile();
    expect(getCurrentFile()).toBeNull();
  });

  it("tolerates corrupt current-file storage", () => {
    window.localStorage.setItem(STORAGE_KEYS.CURRENT_FILE, "{not json");
    expect(getCurrentFile()).toBeNull();
    window.localStorage.setItem(
      STORAGE_KEYS.CURRENT_FILE,
      JSON.stringify({ name: "no-path" }),
    );
    expect(getCurrentFile()).toBeNull();
  });
});
