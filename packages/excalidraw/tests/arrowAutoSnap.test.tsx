import { reseed, setFeatureFlag } from "@excalidraw/common";

import type { ExcalidrawArrowElement } from "@excalidraw/element/types";

import { actionToggleArrowAutoSnap } from "../actions/actionToggleArrowAutoSnap";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer, UI } from "./helpers/ui";
import {
  mockBoundingClientRect,
  render,
  restoreOriginalGetBoundingClientRect,
  unmountComponent,
} from "./test-utils";

unmountComponent();

const { h } = window;
const mouse = new Pointer("mouse");

describe("Arrow auto-snap to shape outline", () => {
  beforeAll(() => {
    mockBoundingClientRect();
  });

  afterAll(() => {
    restoreOriginalGetBoundingClientRect();
  });

  beforeEach(async () => {
    localStorage.clear();
    reseed(7);
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    h.state.width = 1920;
    h.state.height = 1080;
  });

  afterEach(() => {
    mouse.reset();
  });

  const addShapes = () => {
    const rect = API.createElement({
      type: "rectangle",
      id: "autoSnapOuter",
      x: 200,
      y: 200,
      width: 400,
      height: 200,
    });
    API.setElements([rect]);
    return rect;
  };

  // pointer coordinates are offset by the canvas position (offsetLeft/Top)
  const toScene = (x: number, y: number) =>
    [x - h.state.offsetLeft, y - h.state.offsetTop] as const;

  const drawArrowTo = (x: number, y: number) => {
    UI.clickTool("arrow");
    mouse.downAt(100, y);
    mouse.moveTo(x, y);
    mouse.up();
    return h.elements.find(
      (element) => element.type === "arrow",
    ) as ExcalidrawArrowElement;
  };

  const endPointGlobal = (arrow: ExcalidrawArrowElement) => {
    const point = arrow.points[arrow.points.length - 1];
    return [arrow.x + point[0], arrow.y + point[1]] as const;
  };

  it("is enabled by default and can be toggled", () => {
    expect(h.state.isArrowAutoSnapEnabled).toBe(true);

    API.executeAction(actionToggleArrowAutoSnap);
    expect(h.state.isArrowAutoSnapEnabled).toBe(false);

    API.executeAction(actionToggleArrowAutoSnap);
    expect(h.state.isArrowAutoSnapEnabled).toBe(true);
  });

  it("snaps an endpoint dropped inside a shape to its outline", () => {
    addShapes();

    const arrow = drawArrowTo(400, 300);

    expect(arrow.endBinding?.elementId).toBe("autoSnapOuter");
    expect(arrow.endBinding?.mode).toBe("orbit");

    const [endX, endY] = endPointGlobal(arrow);
    const [, sceneY] = toScene(400, 300);
    expect(endY).toBeCloseTo(sceneY, 0);
    // the arrow was dropped deep inside the shape; with auto-snap it must
    // sit on the left outline (scene x~200) instead
    expect(endX).toBeLessThan(210);
  });

  it("keeps the endpoint inside when auto-snap is turned off", () => {
    API.setAppState({ isArrowAutoSnapEnabled: false });
    addShapes();

    const arrow = drawArrowTo(400, 300);

    expect(arrow.endBinding?.elementId).toBe("autoSnapOuter");
    expect(arrow.endBinding?.mode).toBe("inside");

    const [endX, endY] = endPointGlobal(arrow);
    const [sceneX, sceneY] = toScene(400, 300);
    expect(endX).toBeCloseTo(sceneX, 0);
    expect(endY).toBeCloseTo(sceneY, 0);
  });

  it("binds to the nested shape when dropped inside it", () => {
    API.setElements([
      API.createElement({
        type: "rectangle",
        id: "autoSnapOuter",
        x: 200,
        y: 200,
        width: 400,
        height: 200,
      }),
      API.createElement({
        type: "rectangle",
        id: "autoSnapInner",
        x: 400,
        y: 250,
        width: 100,
        height: 100,
      }),
    ]);

    const arrow = drawArrowTo(450, 300);

    expect(arrow.endBinding?.elementId).toBe("autoSnapInner");
    expect(arrow.endBinding?.mode).toBe("orbit");
    expect(endPointGlobal(arrow)[0]).toBeLessThan(440);
  });

  it("also snaps to the outline when COMPLEX_BINDINGS is enabled", () => {
    setFeatureFlag("COMPLEX_BINDINGS", true);
    try {
      addShapes();

      const arrow = drawArrowTo(400, 300);

      expect(arrow.endBinding?.elementId).toBe("autoSnapOuter");
      expect(arrow.endBinding?.mode).toBe("orbit");
      expect(endPointGlobal(arrow)[0]).toBeLessThan(210);
    } finally {
      setFeatureFlag("COMPLEX_BINDINGS", false);
    }
  });

  it("keeps the arrow attached when the bound shape moves", () => {
    addShapes();

    const arrow = drawArrowTo(400, 300);
    const before = endPointGlobal(arrow);

    UI.clickTool("selection");
    mouse.clickAt(420, 210); // rectangle's top border
    mouse.downAt(420, 210);
    mouse.moveTo(540, 210);
    mouse.up();

    const after = endPointGlobal(arrow);

    expect(arrow.endBinding?.elementId).toBe("autoSnapOuter");
    expect(after[0]).toBeGreaterThan(before[0] + 60);
  });
});
