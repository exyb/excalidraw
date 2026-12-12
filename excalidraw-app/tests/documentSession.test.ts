import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEYS } from "../app_constants";
import {
  AI_CURRENT_PAGE_KEY,
  clearPersistedScene,
  DOCUMENT_SESSION_KEY,
  isDocumentSessionActive,
  isRestoreLastFileEnabled,
  setRestoreLastFileEnabled,
} from "../documentSession";

const setNavigationType = (type: string | undefined) =>
  vi
    .spyOn(window.performance, "getEntriesByType")
    .mockReturnValue(type ? ([{ type }] as any) : ([] as any));

describe("documentSession", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    delete (window as any).__TAURI_INTERNALS__;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).__TAURI_INTERNALS__;
  });

  it("ignores a carried-over session flag on a fresh Tauri launch", () => {
    (window as any).__TAURI_INTERNALS__ = {};
    setNavigationType("navigate");
    window.sessionStorage.setItem(DOCUMENT_SESSION_KEY, "1");

    expect(isDocumentSessionActive()).toBe(false);
  });

  it("keeps the session flag on a Tauri reload", () => {
    (window as any).__TAURI_INTERNALS__ = {};
    setNavigationType("reload");
    window.sessionStorage.setItem(DOCUMENT_SESSION_KEY, "1");

    expect(isDocumentSessionActive()).toBe(true);
  });

  it("defaults to restoring the last file and keeps the preference on clear", () => {
    expect(isRestoreLastFileEnabled()).toBe(true);

    setRestoreLastFileEnabled(false);
    expect(isRestoreLastFileEnabled()).toBe(false);

    clearPersistedScene();
    expect(isRestoreLastFileEnabled()).toBe(false);

    setRestoreLastFileEnabled(true);
    expect(isRestoreLastFileEnabled()).toBe(true);
  });

  it("clears persisted scene data and the session marker together", () => {
    window.localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS, "[]");
    window.localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify({ name: "test-click" }),
    );
    window.localStorage.setItem(AI_CURRENT_PAGE_KEY, "默认页面");
    window.sessionStorage.setItem(DOCUMENT_SESSION_KEY, "1");

    clearPersistedScene();

    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS),
    ).toBeNull();
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE),
    ).toBeNull();
    expect(window.localStorage.getItem(AI_CURRENT_PAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(DOCUMENT_SESSION_KEY)).toBeNull();
  });
});
