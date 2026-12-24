import { STORAGE_KEYS } from "./app_constants";

export type AutoSaveMode = "off" | "realtime" | "interval";

export const AUTO_SAVE_DEFAULT_INTERVAL = 1000;
export const AUTO_SAVE_MIN_INTERVAL = 100;
export const AUTO_SAVE_MAX_INTERVAL = 60_000;

/** Default mode: save on every meaningful change (realtime). */
export const AUTO_SAVE_DEFAULT_MODE: AutoSaveMode = "realtime";

const SETTINGS_CHANGE_EVENT = "excalidraw-auto-save-settings-change";

const isAutoSaveMode = (value: unknown): value is AutoSaveMode =>
  value === "off" || value === "realtime" || value === "interval";

const clampInterval = (ms: number): number => {
  if (!Number.isFinite(ms)) {
    return AUTO_SAVE_DEFAULT_INTERVAL;
  }
  return Math.min(
    AUTO_SAVE_MAX_INTERVAL,
    Math.max(AUTO_SAVE_MIN_INTERVAL, Math.round(ms)),
  );
};

/** Emit a same-window event so the active autosave controller reconfigures. */
const notifySettingsChanged = () => {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event(SETTINGS_CHANGE_EVENT));
};

export const getAutoSaveMode = (): AutoSaveMode => {
  if (typeof window === "undefined") {
    return AUTO_SAVE_DEFAULT_MODE;
  }
  try {
    const value = window.localStorage.getItem(STORAGE_KEYS.AUTO_SAVE_MODE);
    return value === null || !isAutoSaveMode(value)
      ? AUTO_SAVE_DEFAULT_MODE
      : value;
  } catch {
    return AUTO_SAVE_DEFAULT_MODE;
  }
};

export const setAutoSaveMode = (mode: AutoSaveMode) => {
  try {
    window.localStorage.setItem(STORAGE_KEYS.AUTO_SAVE_MODE, mode);
  } catch {
    // ignore storage failures
  }
  notifySettingsChanged();
};

/** Interval in milliseconds for the "interval" mode (default 1000ms). */
export const getAutoSaveInterval = (): number => {
  if (typeof window === "undefined") {
    return AUTO_SAVE_DEFAULT_INTERVAL;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AUTO_SAVE_INTERVAL);
    if (raw === null) {
      return AUTO_SAVE_DEFAULT_INTERVAL;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed)
      ? clampInterval(parsed)
      : AUTO_SAVE_DEFAULT_INTERVAL;
  } catch {
    return AUTO_SAVE_DEFAULT_INTERVAL;
  }
};

export const setAutoSaveInterval = (ms: number) => {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.AUTO_SAVE_INTERVAL,
      String(clampInterval(ms)),
    );
  } catch {
    // ignore storage failures
  }
  notifySettingsChanged();
};

export const subscribeAutoSaveSettings = (
  listener: () => void,
): (() => void) => {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener(SETTINGS_CHANGE_EVENT, listener);
  return () => window.removeEventListener(SETTINGS_CHANGE_EVENT, listener);
};
