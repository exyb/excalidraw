import { ARROW_TYPE, ROUNDNESS, arrayToMap } from "@excalidraw/common";
import { LinearElementEditor, newElementWith } from "@excalidraw/element";
import type { ExcalidrawLinearElement } from "@excalidraw/element/types";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { actionChangeArrowType } from "../actions/actionProperties";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { act, render, unmountComponent } from "./test-utils";

unmountComponent();

const { h } = window;

describe("change arrow type", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw />);
  });

  const execute = (value: keyof typeof ARROW_TYPE, elementId: string) => {
    act(() => {
      h.setState({ selectedElementIds: { [elementId]: true } });
    });
    act(() => {
      h.app.actionManager.executeAction(actionChangeArrowType, "api", value);
    });
    return API.getElement(
      h.elements.find((el) => el.id === elementId)!,
    ) as ExcalidrawLinearElement;
  };

  it("turns a curved multi-point arrow into a straight line between its endpoints", () => {
    const arrow = API.createElement({
      type: "arrow",
      id: "curved-arrow",
      x: 100,
      y: 100,
      width: 300,
      height: 60,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(300, -10),
        pointFrom<LocalPoint>(280, 60),
      ],
    });
    API.setElements([arrow]);
    const elementsMap = arrayToMap(h.elements);
    const startGlobal = LinearElementEditor.getPointAtIndexGlobalCoordinates(
      arrow,
      0,
      elementsMap,
    );
    const endGlobal = LinearElementEditor.getPointAtIndexGlobalCoordinates(
      arrow,
      -1,
      elementsMap,
    );

    const updated = execute(ARROW_TYPE.sharp, "curved-arrow");

    expect(updated.roundness).toBeNull();
    expect(updated.points).toHaveLength(2);
    expect(
      LinearElementEditor.getPointAtIndexGlobalCoordinates(
        updated as typeof arrow,
        0,
        arrayToMap(h.elements),
      ),
    ).toEqual(startGlobal);
    expect(
      LinearElementEditor.getPointAtIndexGlobalCoordinates(
        updated as typeof arrow,
        -1,
        arrayToMap(h.elements),
      ),
    ).toEqual(endGlobal);
  });

  it("keeps deliberate bends of an already-straight arrow when sharp is reselected", () => {
    const arrow = API.createElement({
      type: "arrow",
      id: "bent-sharp-arrow",
      x: 100,
      y: 100,
      width: 300,
      height: 60,
      roundness: null,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(300, -10),
        pointFrom<LocalPoint>(280, 60),
      ],
    });
    API.setElements([arrow]);

    const updated = execute(ARROW_TYPE.sharp, "bent-sharp-arrow");

    expect(updated.points).toHaveLength(3);
  });

  it("clears bezier controls when converting to a straight arrow", () => {
    const arrow = API.createElement({
      type: "arrow",
      id: "bezier-arrow",
      x: 100,
      y: 100,
      width: 200,
      height: 0,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
    });
    const withBezier = newElementWith(arrow, {
      bezierControls: [
        pointFrom<LocalPoint>(60, -80),
        pointFrom<LocalPoint>(140, -80),
      ],
    });
    API.setElements([withBezier]);

    const updated = execute(ARROW_TYPE.sharp, "bezier-arrow");

    expect(updated.roundness).toBeNull();
    expect((updated as typeof withBezier).bezierControls).toBeNull();
  });
});
