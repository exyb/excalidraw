import { ROUGHNESS } from "@excalidraw/common";

import { actionToggleCleanStyle } from "../actions/actionToggleCleanStyle";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { render, unmountComponent } from "./test-utils";

unmountComponent();

const { h } = window;

describe("Clean (geometric) style toggle", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw />);
  });

  it("is off by default, keeping the sketchy default roughness", () => {
    expect(h.state.isCleanStyleEnabled).toBe(false);
    expect(h.state.currentItemRoughness).toBe(ROUGHNESS.artist);
    expect(actionToggleCleanStyle.checked!(h.state)).toBe(false);
  });

  it("switches defaults and selected elements to the clean style", async () => {
    const rect = API.createElement({
      type: "rectangle",
      id: "rect-clean",
      x: 100,
      y: 100,
      width: 120,
      height: 80,
      roughness: ROUGHNESS.artist,
      roundness: { type: 3 as any },
    });
    API.setElements([rect]);
    API.setSelectedElements([rect]);

    API.executeAction(actionToggleCleanStyle);

    expect(h.state.isCleanStyleEnabled).toBe(true);
    expect(h.state.currentItemRoughness).toBe(ROUGHNESS.architect);
    expect(h.state.currentItemRoundness).toBe("sharp");
    expect(h.elements[0].roughness).toBe(ROUGHNESS.architect);
    expect(h.elements[0].roundness).toBeNull();
  });

  it("toggles back to the sketchy style", () => {
    API.executeAction(actionToggleCleanStyle);
    expect(h.state.isCleanStyleEnabled).toBe(true);
    API.executeAction(actionToggleCleanStyle);
    expect(h.state.isCleanStyleEnabled).toBe(false);
    expect(h.state.currentItemRoughness).toBe(ROUGHNESS.artist);
  });
});
