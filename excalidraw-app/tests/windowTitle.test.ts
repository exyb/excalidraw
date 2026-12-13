import { describe, expect, it } from "vitest";

import { buildWindowTitle } from "../windowTitle";

const desktopHandle = {
  kind: "file",
  name: "my-drawing.excalidraw",
  desktopPath: "/docs/drawings/my-drawing.excalidraw",
} as unknown as FileSystemFileHandle;

describe("buildWindowTitle", () => {
  it("falls back to the app name for an unnamed document", () => {
    expect(buildWindowTitle({ name: null, fileHandle: null }, false)).toBe(
      "Excalidraw",
    );
    expect(buildWindowTitle({ name: "", fileHandle: null }, true)).toBe(
      "Excalidraw",
    );
  });

  it("shows the document name by default", () => {
    expect(
      buildWindowTitle(
        { name: "my-drawing", fileHandle: desktopHandle },
        false,
      ),
    ).toBe("my-drawing");
  });

  it("shows the full path when the preference is on and a desktop handle exists", () => {
    expect(
      buildWindowTitle({ name: "my-drawing", fileHandle: desktopHandle }, true),
    ).toBe("/docs/drawings/my-drawing.excalidraw");
  });

  it("falls back to the name when the preference is on but no path is available", () => {
    expect(
      buildWindowTitle({ name: "my-drawing", fileHandle: null }, true),
    ).toBe("my-drawing");
  });
});
