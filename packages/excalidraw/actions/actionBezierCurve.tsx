import { pointFrom, type LocalPoint } from "@excalidraw/math";
import { invariant } from "@excalidraw/common";

import {
  isElbowArrow,
  isLinearElement,
  newElementWith,
} from "@excalidraw/element";

import { CaptureUpdateAction } from "@excalidraw/history";

import type { ExcalidrawLinearElement } from "@excalidraw/element/types";

import { DEFAULT_CATEGORIES } from "../components/CommandPalette/categories";

import { register } from "./register";

export const actionToggleBezierCurve = register({
  name: "toggleBezierCurve",
  category: DEFAULT_CATEGORIES.elements,
  label: "labels.toggleBezierCurve",
  keywords: ["bezier", "curve"],
  trackEvent: {
    category: "element",
  },
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    return (
      selectedElements.length === 1 &&
      isLinearElement(selectedElements[0]) &&
      !isElbowArrow(selectedElements[0]) &&
      selectedElements[0].points.length === 2
    );
  },
  perform(elements, appState, _, app) {
    const selectedElements = app.scene.getSelectedElements(appState);
    const element = selectedElements[0] as ExcalidrawLinearElement | undefined;
    invariant(element && isLinearElement(element), "No linear element found");

    const isBezier = !!element.bezierControls;
    const nextElements = elements.map((el) => {
      if (el.id !== element.id) {
        return el;
      }
      if (isBezier) {
        return newElementWith(element, { bezierControls: null });
      }
      const [start, end] = element.points;
      // initialize the two control points at 1/3 and 2/3 along the straight
      // segment so the initial curve matches the existing straight line
      const c1 = pointFrom<LocalPoint>(
        start[0] + (end[0] - start[0]) / 3,
        start[1] + (end[1] - start[1]) / 3,
      );
      const c2 = pointFrom<LocalPoint>(
        start[0] + ((end[0] - start[0]) * 2) / 3,
        start[1] + ((end[1] - start[1]) * 2) / 3,
      );
      return newElementWith(element, { bezierControls: [c1, c2] });
    });

    return {
      elements: nextElements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
});
