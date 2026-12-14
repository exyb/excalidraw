import { pointFrom, type LocalPoint } from "@excalidraw/math";
import { arrayToMap } from "@excalidraw/common";
import { hasBezierControls, LinearElementEditor } from "@excalidraw/element";

import { actionToggleBezierCurve } from "../actions/actionBezierCurve";
import { createUndoAction, createRedoAction } from "../actions/actionHistory";
import { restoreElements } from "../data/restore";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { render, unmountComponent } from "./test-utils";

unmountComponent();

const { h } = window;

const mouse = new Pointer("mouse");

describe("Bezier curve controls for lines", () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw />);
  });

  const addLine = (type: "line" | "arrow" = "line") => {
    const line = API.createElement({
      type,
      id: "bezier-line",
      x: 100,
      y: 100,
      width: 200,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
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

    const restored = restoreElements([updated], null)[0] as typeof line;
    expect(restored.bezierControls).toEqual(updated.bezierControls);
  });

  it.each(["line", "arrow"] as const)(
    "drags a control handle through the pointer pipeline on a %s without moving path points",
    (type) => {
      addLine(type);
      API.executeAction(actionToggleBezierCurve);
      const before = h.elements[0] as ReturnType<typeof addLine>;
      const controlsBefore = before.bezierControls!;
      const pointsBefore = before.points;

      // Enter line editing mode: a real click establishes selectedLinearElement,
      // then ctrl+dblclick toggles editing. Arrows need the ctrl modifier (a
      // plain dblclick on an arrow edits its label instead).
      mouse.clickAt(100, 100);
      Keyboard.withModifierKeys({ ctrl: true }, () => {
        mouse.doubleClickAt(100, 100);
      });
      expect(h.state.selectedLinearElement?.isEditing).toBe(true);

      const elementsMap = arrayToMap(h.elements);
      const controlGlobal =
        LinearElementEditor.getBezierControlGlobalCoordinates(
          h.elements[0] as typeof before,
          elementsMap,
        )![0];

      // Drag the first control handle by a clear offset.
      mouse.downAt(controlGlobal[0], controlGlobal[1]);
      expect(
        h.state.selectedLinearElement?.initialState.bezierControlDrag,
      ).toBe(0);
      mouse.move(40, 60);
      mouse.up();

      const after = h.elements[0] as typeof before;
      // Control 0 moved; control 1 and the path endpoints are untouched.
      expect(after.bezierControls![0]).not.toEqual(controlsBefore[0]);
      expect(after.bezierControls![1]).toEqual(controlsBefore[1]);
      expect(after.points).toEqual(pointsBefore);

      // Pointer-up must clear the drag state so a stray move doesn't keep
      // dragging the control.
      expect(
        h.state.selectedLinearElement?.initialState.bezierControlDrag,
      ).toBeNull();
      const settled = after.bezierControls![0];
      mouse.move(15, 15);
      expect((h.elements[0] as typeof before).bezierControls![0]).toEqual(
        settled,
      );
    },
  );

  it("captures a control drag in history so it can be undone and redone", () => {
    addLine("line");
    API.executeAction(actionToggleBezierCurve);
    const initial = (h.elements[0] as ReturnType<typeof addLine>)
      .bezierControls!;

    mouse.clickAt(100, 100);
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.doubleClickAt(100, 100);
    });

    const controlGlobal = LinearElementEditor.getBezierControlGlobalCoordinates(
      h.elements[0] as ReturnType<typeof addLine>,
      arrayToMap(h.elements),
    )![0];
    mouse.downAt(controlGlobal[0], controlGlobal[1]);
    mouse.move(40, 60);
    mouse.up();

    const dragged = (h.elements[0] as ReturnType<typeof addLine>)
      .bezierControls!;
    expect(dragged[0]).not.toEqual(initial[0]);

    API.executeAction(createUndoAction(h.history));
    expect(
      (h.elements[0] as ReturnType<typeof addLine>).bezierControls![0],
    ).toEqual(initial[0]);

    API.executeAction(createRedoAction(h.history));
    expect(
      (h.elements[0] as ReturnType<typeof addLine>).bezierControls![0],
    ).toEqual(dragged[0]);
  });
});
