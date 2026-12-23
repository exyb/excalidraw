import React from "react";

import { fireEvent, render } from "@testing-library/react";
import { vi } from "vitest";

import LibraryMenuBrowseButton from "../components/LibraryMenuBrowseButton";

type TauriInternals = {
  __TAURI_INTERNALS__?: { invoke?: (...args: any[]) => Promise<unknown> };
};

const globals = globalThis as typeof globalThis & TauriInternals;

describe("LibraryMenuBrowseButton", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_APP_LIBRARY_URL", "https://libraries.excalidraw.com");
    delete globals.__TAURI_INTERNALS__;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete globals.__TAURI_INTERNALS__;
  });

  it("uses a normal external link in the browser", () => {
    const { container } = render(
      <LibraryMenuBrowseButton
        theme="light"
        id="token"
        libraryReturnUrl="https://excalidraw.com/"
      />,
    );
    const link = container.querySelector("a")!;

    expect(link.getAttribute("href")).toContain(
      "https://libraries.excalidraw.com?target=",
    );
    expect(link.getAttribute("target")).toBe("_excalidraw_libraries");

    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("opens the URL via the desktop command inside Tauri", () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    globals.__TAURI_INTERNALS__ = { invoke };

    const { container } = render(
      <LibraryMenuBrowseButton
        theme="light"
        id="token"
        libraryReturnUrl="https://excalidraw.com/"
      />,
    );
    const link = container.querySelector("a")!;

    fireEvent.click(link);

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("open_external_url", {
      url: expect.stringContaining("https://libraries.excalidraw.com/?target="),
    });
  });
});
