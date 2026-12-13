import { STORAGE_KEYS } from "./app_constants";

export type RecentFile = {
  /** document name (without extension), used as the menu label */
  name: string;
  /** full on-disk path, used to re-open the file */
  path: string;
};

export const MAX_RECENT_FILES = 10;

/**
 * Whether the native title bar should show the full file path instead of just
 * the document name. Stored in localStorage as a user preference and
 * deliberately left alone by `clearPersistedScene()`.
 */
export const isShowFullPathInTitleEnabled = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return (
      window.localStorage.getItem(STORAGE_KEYS.SHOW_FULL_PATH_IN_TITLE) === "1"
    );
  } catch {
    return false;
  }
};

export const setShowFullPathInTitleEnabled = (enabled: boolean) => {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.SHOW_FULL_PATH_IN_TITLE,
      enabled ? "1" : "0",
    );
  } catch {
    // ignore storage failures
  }
};

/** Read the recent files list. Corrupt or unavailable storage yields []. */
export const getRecentFiles = (): RecentFile[] => {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.RECENT_FILES);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (entry): entry is RecentFile =>
        !!entry &&
        typeof entry.path === "string" &&
        typeof entry.name === "string" &&
        !!entry.path,
    );
  } catch {
    return [];
  }
};

/**
 * Add (or bump) a file to the top of the recent list. Entries are keyed by
 * their full path so repeated saves of the same file don't create duplicates.
 */
export const recordRecentFile = (name: string, path: string): RecentFile[] => {
  if (typeof window === "undefined" || !path) {
    return getRecentFiles();
  }

  const next: RecentFile[] = [
    { name: name || path, path },
    ...getRecentFiles().filter((entry) => entry.path !== path),
  ].slice(0, MAX_RECENT_FILES);

  try {
    window.localStorage.setItem(
      STORAGE_KEYS.RECENT_FILES,
      JSON.stringify(next),
    );
  } catch {
    // ignore storage failures
  }
  return next;
};
