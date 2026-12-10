import { MIME_TYPES } from "@excalidraw/common";

import { getDefaultAppState } from "../../appState";
import { loadSceneOrLibraryFromBlob } from "../../data/blob";
import { serializeAsJSON } from "../../data/json";

const makeSceneFile = (name: string, embeddedName?: string) => {
  const json = serializeAsJSON(
    [],
    {
      ...getDefaultAppState(),
      ...(embeddedName ? { name: embeddedName } : {}),
    },
    {},
    "local",
  );
  // serializeAsJSON strips `name` for local files, so add it back explicitly
  // only for the case where we want to simulate a foreign/older exporter.
  const data = embeddedName
    ? { ...JSON.parse(json), appState: { name: embeddedName } }
    : JSON.parse(json);
  return new File([JSON.stringify(data)], name, {
    type: MIME_TYPES.excalidraw,
  });
};

const loadScene = async (file: File) => {
  const result = await loadSceneOrLibraryFromBlob(
    file,
    { ...getDefaultAppState(), name: "Old document" } as any,
    [],
  );
  if (result.type !== MIME_TYPES.excalidraw) {
    throw new Error("expected an excalidraw scene");
  }
  return result.data;
};

describe("loadSceneOrLibraryFromBlob document name", () => {
  it("uses the opened file's name when the file has no embedded name", async () => {
    const data = await loadScene(makeSceneFile("my-sketch.excalidraw"));

    expect(data.appState.name).toBe("my-sketch");
  });

  it("strips only a trailing .excalidraw/.json extension", async () => {
    const data = await loadScene(makeSceneFile("design.notes.excalidraw"));

    expect(data.appState.name).toBe("design.notes");
  });

  it("prefers a name embedded in the file when present", async () => {
    const data = await loadScene(
      makeSceneFile("filename.excalidraw", "Embedded name"),
    );

    // cleanAppStateForExport strips name, but an older/foreign exporter may
    // still include it; our restore should honour it over the filename.
    expect(data.appState.name).toBe("Embedded name");
  });
});
