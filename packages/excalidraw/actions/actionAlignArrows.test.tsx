import { pointFrom } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { API } from "../tests/helpers/api";
import { render } from "../tests/test-utils";

import { actionAlignArrowsToShapeCenters } from "./actionAlignArrows";

import type { ExcalidrawArrowElement } from "@excalidraw/element/types";

const { h } = window;

const createBoundArrow = (
  {
    startFixedPoint,
    endFixedPoint,
  }: {
    startFixedPoint: [number, number];
    endFixedPoint: [number, number];
  } = {
    startFixedPoint: [0.5, 0.9],
    endFixedPoint: [0.5, 0.1],
  },
) => {
  const rectA = API.createElement({
    type: "rectangle",
    id: "rectA",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    boundElements: [{ id: "arrow", type: "arrow" }],
  });
  const rectB = API.createElement({
    type: "rectangle",
    id: "rectB",
    x: 300,
    y: 0,
    width: 100,
    height: 100,
    boundElements: [{ id: "arrow", type: "arrow" }],
  });
  const arrow = API.createElement({
    type: "arrow",
    id: "arrow",
    x: 50,
    y: 90,
    points: [pointFrom(0, 0), pointFrom(300, -80)],
    startBinding: {
      elementId: "rectA",
      fixedPoint: startFixedPoint,
      mode: "orbit",
    },
    endBinding: {
      elementId: "rectB",
      fixedPoint: endFixedPoint,
      mode: "orbit",
    },
  });
  API.setElements([rectA, rectB, arrow]);
  API.setSelectedElements([arrow]);
  return arrow as ExcalidrawArrowElement;
};

describe("align arrows to shape centers", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  it("snaps both arrow endpoints to the centers of their connected edges", () => {
    createBoundArrow({
      startFixedPoint: [0.3, 0.95],
      endFixedPoint: [0.7, 0.05],
    });

    API.executeAction(actionAlignArrowsToShapeCenters);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.id === "arrow") as ExcalidrawArrowElement;
    // start binding was near the bottom edge of rectA -> bottom center
    // normalizeFixedPoint nudges an exact 0.5 to 0.5001
    expect(arrow.startBinding?.fixedPoint[0]).toBeCloseTo(0.5001, 4);
    expect(arrow.startBinding?.fixedPoint[1]).toBe(1);
    // end binding was near the top edge of rectB -> top center
    expect(arrow.endBinding?.fixedPoint[0]).toBeCloseTo(0.5001, 4);
    expect(arrow.endBinding?.fixedPoint[1]).toBe(0);
  });

  it("snaps left/right bound endpoints to vertical edge centers", () => {
    createBoundArrow({
      startFixedPoint: [0.98, 0.2],
      endFixedPoint: [0.02, 0.8],
    });

    API.executeAction(actionAlignArrowsToShapeCenters);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.id === "arrow") as ExcalidrawArrowElement;
    expect(arrow.startBinding?.fixedPoint[0]).toBe(1);
    expect(arrow.startBinding?.fixedPoint[1]).toBeCloseTo(0.5001, 4);
    expect(arrow.endBinding?.fixedPoint[0]).toBe(0);
    expect(arrow.endBinding?.fixedPoint[1]).toBeCloseTo(0.5001, 4);
  });

  it("aligns all selected bound arrows at once", () => {
    const rectA = API.createElement({
      type: "rectangle",
      id: "rectA",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      boundElements: [
        { id: "arrow1", type: "arrow" },
        { id: "arrow2", type: "arrow" },
      ],
    });
    const rectB = API.createElement({
      type: "rectangle",
      id: "rectB",
      x: 300,
      y: 0,
      width: 100,
      height: 100,
      boundElements: [
        { id: "arrow1", type: "arrow" },
        { id: "arrow2", type: "arrow" },
      ],
    });
    const arrow1 = API.createElement({
      type: "arrow",
      id: "arrow1",
      x: 50,
      y: 90,
      points: [pointFrom(0, 0), pointFrom(300, -80)],
      startBinding: {
        elementId: "rectA",
        fixedPoint: [0.3, 0.95],
        mode: "orbit",
      },
      endBinding: {
        elementId: "rectB",
        fixedPoint: [0.7, 0.05],
        mode: "orbit",
      },
    });
    const arrow2 = API.createElement({
      type: "arrow",
      id: "arrow2",
      x: 50,
      y: 10,
      points: [pointFrom(0, 0), pointFrom(300, 80)],
      startBinding: {
        elementId: "rectA",
        fixedPoint: [0.2, 0.05],
        mode: "orbit",
      },
      endBinding: {
        elementId: "rectB",
        fixedPoint: [0.8, 0.95],
        mode: "orbit",
      },
    });
    API.setElements([rectA, rectB, arrow1, arrow2]);
    API.setSelectedElements([arrow1, arrow2]);

    API.executeAction(actionAlignArrowsToShapeCenters);

    const elements = h.app.scene.getNonDeletedElements();
    const a1 = elements.find(
      (el) => el.id === "arrow1",
    ) as ExcalidrawArrowElement;
    const a2 = elements.find(
      (el) => el.id === "arrow2",
    ) as ExcalidrawArrowElement;
    expect(a1.startBinding?.fixedPoint[1]).toBe(1);
    expect(a1.endBinding?.fixedPoint[1]).toBe(0);
    expect(a2.startBinding?.fixedPoint[1]).toBe(0);
    expect(a2.endBinding?.fixedPoint[1]).toBe(1);
  });
});
