import { beforeEach, describe, expect, it } from "vitest";

import { STORAGE_KEYS } from "../app_constants";
import {
  clearPersistedScene,
  isRestoreLastFileEnabled,
  setRestoreLastFileEnabled,
} from "../documentSession";

describe("documentSession", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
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

  it("clears persisted scene data without touching the restore preference", () => {
    window.localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS, "[]");
    window.localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify({ name: "test-click" }),
    );
    setRestoreLastFileEnabled(false);

    clearPersistedScene();

    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS),
    ).toBeNull();
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE),
    ).toBeNull();
    expect(isRestoreLastFileEnabled()).toBe(false);
  });
});
