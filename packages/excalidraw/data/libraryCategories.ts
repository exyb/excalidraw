import { useCallback } from "react";

import { atom, useAtom } from "../editor-jotai";

import type { LibraryItems } from "../types";

/** Sentinel for items without an explicit category. */
export const UNCATEGORIZED = "";

const STORAGE_KEY = "excalidraw-library-categories";

const normalize = (name: string): string => name.trim();

const uniqueCategories = (names: readonly string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const normalized = normalize(name);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
};

const loadStoredCategories = (): string[] => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? uniqueCategories(
          parsed.filter((x): x is string => typeof x === "string"),
        )
      : [];
  } catch {
    return [];
  }
};

export const persistLibraryCategories = (categories: readonly string[]) => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(uniqueCategories(categories)),
    );
  } catch {
    // ignore storage errors (private mode, quota exceeded, etc.)
  }
};

/**
 * Custom category names in display order. Empty categories are kept here so
 * they survive reloads; item membership itself lives on `LibraryItem.category`
 * and is persisted together with the library items.
 */
export const libraryCategoriesAtom = atom<string[]>(loadStoredCategories());

/** Currently selected category tab; `null` means "show all categories". */
export const activeLibraryCategoryAtom = atom<string | null>(null);

export const useLibraryCategories = () => {
  const [categories, setCategories] = useAtom(libraryCategoriesAtom);
  const updateCategories = useCallback(
    (next: readonly string[]) => {
      const normalized = uniqueCategories(next);
      setCategories(normalized);
      persistLibraryCategories(normalized);
    },
    [setCategories],
  );
  return { categories, updateCategories };
};

/** Ordered unique categories derived from stored names and current items. */
export const getLibraryCategories = (
  storedCategories: readonly string[],
  items: LibraryItems,
): string[] =>
  uniqueCategories([
    ...storedCategories,
    ...items.map((item) => item.category ?? UNCATEGORIZED),
  ]);

export const withCategory = (name: string): string => normalize(name);
