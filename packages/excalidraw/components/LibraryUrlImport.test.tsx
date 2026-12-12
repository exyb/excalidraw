import React from "react";

import { vi } from "vitest";

import { Excalidraw, useExcalidrawAPI } from "../index";
import { fireEvent, render, waitFor } from "../tests/test-utils";

import { LibraryUrlImport } from "./LibraryUrlImport";

import type { ExcalidrawImperativeAPI } from "../types";

let api: ExcalidrawImperativeAPI | null = null;

const Bridge = () => {
  const instance = useExcalidrawAPI();
  return instance ? <LibraryUrlImport /> : null;
};

const TestApp = () => (
  <Excalidraw
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  >
    <Bridge />
  </Excalidraw>
);

const trigger = () =>
  document.querySelector<HTMLButtonElement>(".library-url-import__trigger");
const input = () =>
  document.querySelector<HTMLInputElement>(".library-url-import input");

describe("LibraryUrlImport", () => {
  beforeEach(() => {
    api = null;
    vi.restoreAllMocks();
  });

  it("expands an input on click and collapses on Escape", async () => {
    await render(<TestApp />);
    expect(trigger()).not.toBe(null);
    expect(input()).toBe(null);

    fireEvent.click(trigger()!);

    await waitFor(() => {
      expect(input()).not.toBe(null);
    });
    fireEvent.keyDown(input()!, { key: "Escape" });
    await waitFor(() => {
      expect(input()).toBe(null);
      expect(trigger()).not.toBe(null);
    });
  });

  it("shows an error for a disallowed URL without fetching", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await render(<TestApp />);
    fireEvent.click(trigger()!);
    await waitFor(() => expect(input()).not.toBe(null));

    fireEvent.change(input()!, {
      target: { value: "https://evil.example.com/library.excalidrawlib" },
    });
    fireEvent.click(
      document.querySelectorAll<HTMLButtonElement>(
        ".library-url-import__btn",
      )[1],
    );

    await waitFor(() => {
      expect(api!.getAppState().errorMessage).toBeTruthy();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("imports an allowed URL into the library", async () => {
    const blob = new Blob(["[]"], { type: "application/json" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(blob, { status: 200 }),
    );
    await render(<TestApp />);
    const spy = vi.spyOn(api!, "updateLibrary").mockResolvedValue([]);

    fireEvent.click(trigger()!);
    await waitFor(() => expect(input()).not.toBe(null));
    fireEvent.change(input()!, {
      target: {
        value: "https://libraries.excalidraw.com/libraries/test.excalidrawlib",
      },
    });
    fireEvent.click(
      document.querySelectorAll<HTMLButtonElement>(
        ".library-url-import__btn",
      )[1],
    );

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          prompt: true,
          merge: true,
          defaultStatus: "published",
        }),
      );
    });
    // form collapses after a successful import
    await waitFor(() => expect(input()).toBe(null));
  });
});
