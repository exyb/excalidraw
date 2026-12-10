import { vi } from "vitest";

import {
  applyEditOperations,
  runEdit,
  slimElements,
} from "../components/ai/aiEdit";

import { editDiagram } from "../components/ai/aiApi";

vi.mock("../components/ai/aiApi", () => ({
  editDiagram: vi.fn(),
}));

const rect = (overrides: Record<string, unknown> = {}) => ({
  id: "rect-1",
  type: "rectangle",
  x: 10,
  y: 20,
  width: 100,
  height: 60,
  angle: 0,
  strokeColor: "#000000",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 1,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  version: 1,
  versionNonce: 1,
  ...overrides,
});

const createAPI = (elements: any[]) => {
  const scene = { elements };
  return {
    getSceneElements: () => scene.elements,
    getAppState: () => ({ selectedElementIds: { "rect-1": true } }),
    updateScene: ({ elements: next }: any) => {
      scene.elements = next;
    },
    scene,
  } as any;
};

describe("slimElements", () => {
  it("keeps only the fields the backend is allowed to see", () => {
    const [slim] = slimElements([rect({ seed: 12345, customData: {} })]);

    expect(slim).toMatchObject({
      id: "rect-1",
      type: "rectangle",
      width: 100,
      height: 60,
    });
    expect(slim).not.toHaveProperty("seed");
    expect(slim).not.toHaveProperty("customData");
  });
});

describe("applyEditOperations", () => {
  it("applies an update and reports the number of changed elements", () => {
    const api = createAPI([rect()]);

    const changed = applyEditOperations(api, [
      { type: "update", id: "rect-1", changes: { backgroundColor: "#a5d8ff" } },
    ]);

    expect(changed).toBe(1);
    expect(api.scene.elements[0].backgroundColor).toBe("#a5d8ff");
  });

  it("ignores fields outside the allowed set", () => {
    const api = createAPI([rect()]);

    applyEditOperations(api, [
      {
        type: "update",
        id: "rect-1",
        changes: { backgroundColor: "#a5d8ff", seed: 999, versionNonce: 42 },
      },
    ]);

    expect(api.scene.elements[0].backgroundColor).toBe("#a5d8ff");
    expect(api.scene.elements[0].seed).toBeUndefined();
  });

  it("deletes the referenced element", () => {
    const api = createAPI([rect(), rect({ id: "rect-2" })]);

    const changed = applyEditOperations(api, [
      { type: "delete", id: "rect-2" },
    ]);

    expect(changed).toBe(1);
    expect(api.scene.elements.map((element: any) => element.id)).toEqual([
      "rect-1",
    ]);
  });

  it("scales width and height for __scale operations", () => {
    const api = createAPI([rect()]);

    applyEditOperations(api, [
      {
        type: "update",
        id: "rect-1",
        changes: { __scale: true, width: 2 },
      },
    ]);

    expect(api.scene.elements[0].width).toBe(200);
    expect(api.scene.elements[0].height).toBe(120);
  });

  it("leaves the scene untouched for unknown element ids", () => {
    const api = createAPI([rect()]);

    const changed = applyEditOperations(api, [
      { type: "update", id: "missing", changes: { backgroundColor: "#fff" } },
    ]);

    expect(changed).toBe(0);
    expect(api.scene.elements[0].backgroundColor).toBe("transparent");
  });
});

describe("runEdit", () => {
  it("forwards messages, applies operations and returns the reply", async () => {
    vi.mocked(editDiagram).mockResolvedValueOnce({
      reply: "已改成蓝色",
      operations: [
        {
          type: "update",
          id: "rect-1",
          changes: { backgroundColor: "#a5d8ff" },
        },
      ],
    } as any);

    const api = createAPI([rect()]);
    const outcome = await runEdit(
      api,
      [rect()],
      [{ role: "user", content: "改成蓝色" }],
    );

    expect(editDiagram).toHaveBeenCalledWith(
      [{ role: "user", content: "改成蓝色" }],
      expect.any(Array),
    );
    expect(outcome).toEqual({ reply: "已改成蓝色", count: 1 });
    expect(api.scene.elements[0].backgroundColor).toBe("#a5d8ff");
  });

  it("falls back to a generated reply when the backend sends none", async () => {
    vi.mocked(editDiagram).mockResolvedValueOnce({
      operations: [
        { type: "update", id: "rect-1", changes: { strokeColor: "#1971c2" } },
      ],
    } as any);

    const outcome = await runEdit(
      createAPI([rect()]),
      [rect()],
      [{ role: "user", content: "换个描边" }],
    );

    expect(outcome.count).toBe(1);
    expect(outcome.reply).toContain("1");
  });
});
