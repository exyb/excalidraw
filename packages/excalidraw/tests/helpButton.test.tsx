import React from "react";

import { Excalidraw } from "../index";

import { fireEvent, render, unmountComponent, waitFor } from "./test-utils";

unmountComponent();

const hintPopover = () => document.querySelector(".HelpButton__popover");

const helpButton = () =>
  document.querySelector<HTMLButtonElement>("button.help-icon");

describe("on-demand hint popover", () => {
  beforeEach(async () => {
    // Radix Popover needs a ResizeObserver, which JSDOM doesn't provide
    (global as any).ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    localStorage.clear();
    await render(<Excalidraw />);
  });

  it("shows the contextual hint when clicking the '?' button", async () => {
    fireEvent.click(helpButton()!);

    await waitFor(() => {
      expect(hintPopover()).not.toBeNull();
    });
    expect(hintPopover()!.textContent).toContain("To move canvas");
  });

  it("opens the shortcuts dialog from the popover", async () => {
    fireEvent.click(helpButton()!);
    await waitFor(() => expect(hintPopover()).not.toBeNull());

    const shortcuts = hintPopover()!.querySelector<HTMLButtonElement>(
      ".HelpButton__shortcuts",
    );
    fireEvent.click(shortcuts!);

    await waitFor(() => {
      expect(window.h.state.openDialog?.name).toBe("help");
    });
  });
});
