import { STORAGE_KEYS } from "./app_constants";

/** Base design size of the radial fan, all geometry is scaled relative to it. */
export const AI_DOCK_BASE_SIZE = 128;
export const AI_DOCK_DEFAULT_SIZE = 96;
export const AI_DOCK_MIN_SIZE = 72;
export const AI_DOCK_MAX_SIZE = 160;

const SETTINGS_CHANGE_EVENT = "excalidraw-ai-dock-settings-change";

const clampSize = (px: number): number => {
  if (!Number.isFinite(px)) {
    return AI_DOCK_DEFAULT_SIZE;
  }
  return Math.min(AI_DOCK_MAX_SIZE, Math.max(AI_DOCK_MIN_SIZE, Math.round(px)));
};

const notifySettingsChanged = () => {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event(SETTINGS_CHANGE_EVENT));
};

export const getAIDockSize = (): number => {
  if (typeof window === "undefined") {
    return AI_DOCK_DEFAULT_SIZE;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AI_DOCK_SIZE);
    if (raw === null) {
      return AI_DOCK_DEFAULT_SIZE;
    }
    return clampSize(Number(raw));
  } catch {
    return AI_DOCK_DEFAULT_SIZE;
  }
};

export const setAIDockSize = (px: number) => {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.AI_DOCK_SIZE,
      String(clampSize(px)),
    );
  } catch {
    // ignore storage failures
  }
  notifySettingsChanged();
};

export const subscribeAIDockSettings = (listener: () => void): (() => void) => {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener(SETTINGS_CHANGE_EVENT, listener);
  return () => window.removeEventListener(SETTINGS_CHANGE_EVENT, listener);
};
