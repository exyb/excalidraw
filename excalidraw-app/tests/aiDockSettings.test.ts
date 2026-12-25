import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AI_DOCK_BASE_SIZE,
  AI_DOCK_DEFAULT_SIZE,
  AI_DOCK_MAX_SIZE,
  AI_DOCK_MIN_SIZE,
  getAIDockSize,
  setAIDockSize,
  subscribeAIDockSettings,
} from "../aiDockSettings";
import { STORAGE_KEYS } from "../app_constants";

describe("aiDockSettings", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to a compact size smaller than the base design", () => {
    expect(getAIDockSize()).toBe(AI_DOCK_DEFAULT_SIZE);
    expect(AI_DOCK_DEFAULT_SIZE).toBeLessThan(AI_DOCK_BASE_SIZE);
  });

  it("persists and clamps the size", () => {
    setAIDockSize(120);
    expect(getAIDockSize()).toBe(120);
    expect(window.localStorage.getItem(STORAGE_KEYS.AI_DOCK_SIZE)).toBe("120");

    setAIDockSize(1);
    expect(getAIDockSize()).toBe(AI_DOCK_MIN_SIZE);

    setAIDockSize(9999);
    expect(getAIDockSize()).toBe(AI_DOCK_MAX_SIZE);

    setAIDockSize(NaN);
    expect(getAIDockSize()).toBe(AI_DOCK_DEFAULT_SIZE);
  });

  it("falls back to default on invalid stored value", () => {
    window.localStorage.setItem(STORAGE_KEYS.AI_DOCK_SIZE, "not-a-number");
    expect(getAIDockSize()).toBe(AI_DOCK_DEFAULT_SIZE);
  });

  it("notifies subscribers when the size changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAIDockSettings(listener);
    setAIDockSize(88);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setAIDockSize(100);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
