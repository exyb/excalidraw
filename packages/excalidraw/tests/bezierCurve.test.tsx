import { pointFrom, type LocalPoint } from "@excalidraw/math";
import { hasBezierControls } from "@excalidraw/element";

import { actionToggleBezierCurve } from "../actions/actionBezierCurve";
import { restoreElements } from "../data/restore";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { render, unmountComponent } from "./test-utils";

unmountComponent();

const { h } = window;

describe("Bezier curve controls for lines", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw />);
  });

  const addLine = () => {
    const line = API.createElement({
      type: "line",
      id: "bezier-line",
      x: 100,
      y: 100,
      width: 200,
      height: 0,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(200, 0),
      ],
    });
    API.setElements([line]);
    API.setSelectedElements([line]);
    return line;
  };

  it("activates bezier controls on a selected line and toggles them off", () => {
    const line = addLine();
    expect(hasBezierControls(line)).toBe(false);

    API.executeAction(actionToggleBezierCurve);
    let updated = h.elements[0] as typeof line;
    expect(hasBezierControls(updated)).toBe(true);
    expect(updated.bezierControls).toHaveLength(2);

    API.executeAction(actionToggleBezierCurve);
    updated = h.elements[0] as typeof line;
    expect(hasBezierControls(updated)).toBe(false);
  });

  it("preserves bezier controls through restore", () => {
    const line = addLine();
    API.executeAction(actionToggleBezierCurve);
    const updated = h.elements[0] as typeof line;

    const restored = restoreElements(
      [updated],
      null,
    )[0] as typeof line;
    expect(restored.bezierControls).toEqual(updated.bezierControls);
  });
});
