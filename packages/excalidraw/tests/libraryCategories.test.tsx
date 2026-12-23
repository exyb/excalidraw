import React from "react";

import { act } from "@testing-library/react";

import {
  activeLibraryCategoryAtom,
  libraryCategoriesAtom,
} from "../data/libraryCategories";
import { editorJotaiStore } from "../editor-jotai";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { fireEvent, render, waitFor } from "./test-utils";

import type { ExcalidrawImperativeAPI, LibraryItem } from "../types";

const { h } = window;

let api: ExcalidrawImperativeAPI | null = null;

const TestApp = () => (
  <Excalidraw
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  />
);

const makeItem = (id: string, category?: string): LibraryItem => ({
  id,
  status: "unpublished",
  created: 1,
  name: id,
  category,
  elements: [
    API.createElement({
      type: "rectangle",
      id: `el-${id}`,
      width: 60,
      height: 40,
    }),
  ],
});

const units = () =>
  Array.from(document.querySelectorAll<HTMLElement>(".library-unit"));

const tabs = () =>
  Array.from(
    document.querySelectorAll<HTMLButtonElement>(".library-category-tab"),
  );

const clickTab = (label: string) => {
  const tab = tabs().find((el) => el.textContent === label);
  expect(tab).toBeDefined();
  fireEvent.click(tab!);
};

const confirmDialog = () =>
  waitFor(() => {
    const btn = document.querySelector<HTMLButtonElement>(
      ".confirm-dialog-buttons button:last-child",
    );
    expect(btn).not.toBeNull();
    return btn!;
  });

describe("library categories", () => {
  beforeEach(() => {
    api = null;
    editorJotaiStore.set(activeLibraryCategoryAtom, null);
    editorJotaiStore.set(libraryCategoriesAtom, []);
    window.localStorage.removeItem("excalidraw-library-categories");
  });

  it("groups items by category and filters when a tab is clicked", async () => {
    await render(<TestApp />);
    await act(() =>
      api!.updateLibrary({
        libraryItems: [
          makeItem("a", "Icons"),
          makeItem("b", "Icons"),
          makeItem("c", "Notes"),
        ],
        openLibraryMenu: true,
      }),
    );

    await waitFor(() => expect(tabs().length).toBeGreaterThan(0));
    expect(tabs().map((tab) => tab.textContent)).toContain("Icons");
    expect(tabs().map((tab) => tab.textContent)).toContain("Notes");

    clickTab("Icons");
    await waitFor(() => expect(units()).toHaveLength(2));
    clickTab("Notes");
    await waitFor(() => expect(units()).toHaveLength(1));
    clickTab("All");
    await waitFor(() => expect(units()).toHaveLength(3));
  });

  it("selects all visible items and deletes the selection", async () => {
    await render(<TestApp />);
    await act(() =>
      api!.updateLibrary({
        libraryItems: [
          makeItem("a", "Icons"),
          makeItem("b", "Icons"),
          makeItem("c", "Notes"),
        ],
        openLibraryMenu: true,
      }),
    );
    await waitFor(() => expect(tabs().length).toBeGreaterThan(0));
    clickTab("Icons");
    await waitFor(() => expect(units()).toHaveLength(2));

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        ".library-category-bar__actions button[title='Select all']",
      )!,
    );
    await waitFor(() => {
      expect(
        document.querySelector(".library-actions-counter")?.textContent,
      ).toBe("2");
    });

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        ".library-category-bar__actions button[title='Delete selected items']",
      )!,
    );
    fireEvent.click(await confirmDialog());

    await waitFor(async () => {
      const latest = await h.app.library.getLatestLibrary();
      expect(latest.map((item) => item.id)).toEqual(["c"]);
    });
  });

  it("deletes a whole category together with its items", async () => {
    await render(<TestApp />);
    await act(() =>
      api!.updateLibrary({
        libraryItems: [
          makeItem("a", "Icons"),
          makeItem("b", "Icons"),
          makeItem("c", "Notes"),
        ],
        openLibraryMenu: true,
      }),
    );
    await waitFor(() => expect(tabs().length).toBeGreaterThan(0));
    clickTab("Icons");
    await waitFor(() => expect(units()).toHaveLength(2));

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        ".library-category-header__btn--danger[title='Delete category']",
      )!,
    );
    fireEvent.click(await confirmDialog());

    await waitFor(async () => {
      const latest = await h.app.library.getLatestLibrary();
      expect(latest.map((item) => item.id)).toEqual(["c"]);
    });
    await waitFor(() => {
      expect(tabs().map((tab) => tab.textContent)).not.toContain("Icons");
      expect(tabs().map((tab) => tab.textContent)).toContain("Notes");
    });
  });

  it("shows a large floating preview on hover and clears it on leave", async () => {
    await render(<TestApp />);
    await act(() =>
      api!.updateLibrary({
        libraryItems: [makeItem("a", "Icons"), makeItem("b", "Icons")],
        openLibraryMenu: true,
      }),
    );
    await waitFor(() => {
      expect(units()).toHaveLength(2);
      expect(units()[0].querySelector("svg")).not.toBeNull();
    });

    const first = units()[0];
    fireEvent.mouseEnter(first, { clientX: 100, clientY: 100 });
    await waitFor(() => {
      const preview = document.querySelector(".library-hover-preview");
      expect(preview).not.toBeNull();
      expect(preview!.querySelector("svg")).not.toBeNull();
    });
    const firstSvg = document.querySelector(
      ".library-hover-preview svg",
    )?.outerHTML;

    fireEvent.mouseLeave(first);
    await waitFor(() => {
      expect(document.querySelector(".library-hover-preview")).toBeNull();
    });

    const second = units()[1];
    fireEvent.mouseEnter(second, { clientX: 200, clientY: 200 });
    await waitFor(() => {
      const preview = document.querySelector(".library-hover-preview");
      expect(preview).not.toBeNull();
      expect(preview!.querySelector("svg")?.outerHTML).not.toBe(firstSvg);
    });
    fireEvent.mouseLeave(second);
    await waitFor(() => {
      expect(document.querySelector(".library-hover-preview")).toBeNull();
    });
  });
});
