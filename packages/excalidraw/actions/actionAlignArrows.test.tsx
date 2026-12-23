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
    direction = "vertical",
  }: {
    startFixedPoint: [number, number];
    endFixedPoint: [number, number];
    direction?: "vertical" | "horizontal";
  } = {
    startFixedPoint: [0.3, 0.9],
    endFixedPoint: [0.7, 0.1],
  },
) => {
  const horizontal = direction === "horizontal";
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
    x: horizontal ? 300 : 0,
    y: horizontal ? 0 : 300,
    width: 100,
    height: 100,
    boundElements: [{ id: "arrow", type: "arrow" }],
  });
  const arrow = API.createElement({
    type: "arrow",
    id: "arrow",
    x: horizontal ? 90 : 30,
    y: horizontal ? 30 : 90,
    points: horizontal
      ? [pointFrom(0, 0), pointFrom(220, 40)]
      : [pointFrom(0, 0), pointFrom(40, 220)],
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

  it("snaps both arrow endpoints to the centers of the facing edges", () => {
    // Vertically stacked shapes, arrow deliberately off-center on both ends.
    createBoundArrow({
      startFixedPoint: [0.3, 0.9],
      endFixedPoint: [0.7, 0.1],
    });

    API.executeAction(actionAlignArrowsToShapeCenters);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.id === "arrow") as ExcalidrawArrowElement;
    // start faces down towards rectB -> bottom center of rectA
    // normalizeFixedPoint nudges an exact 0.5 to 0.5001
    expect(arrow.startBinding?.fixedPoint[0]).toBeCloseTo(0.5001, 4);
    expect(arrow.startBinding?.fixedPoint[1]).toBe(1);
    // end faces up towards rectA -> top center of rectB
    expect(arrow.endBinding?.fixedPoint[0]).toBeCloseTo(0.5001, 4);
    expect(arrow.endBinding?.fixedPoint[1]).toBe(0);
  });

  it("snaps left/right bound endpoints to vertical edge centers", () => {
    // Horizontally arranged shapes facing each other.
    createBoundArrow({
      startFixedPoint: [0.9, 0.3],
      endFixedPoint: [0.1, 0.7],
      direction: "horizontal",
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
      x: 0,
      y: 300,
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
      x: 30,
      y: 90,
      points: [pointFrom(0, 0), pointFrom(40, 220)],
      startBinding: {
        elementId: "rectA",
        fixedPoint: [0.3, 0.9],
        mode: "orbit",
      },
      endBinding: {
        elementId: "rectB",
        fixedPoint: [0.7, 0.1],
        mode: "orbit",
      },
    });
    const arrow2 = API.createElement({
      type: "arrow",
      id: "arrow2",
      x: 70,
      y: 310,
      points: [pointFrom(0, 0), pointFrom(-40, -220)],
      startBinding: {
        elementId: "rectB",
        fixedPoint: [0.7, 0.1],
        mode: "orbit",
      },
      endBinding: {
        elementId: "rectA",
        fixedPoint: [0.3, 0.9],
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
