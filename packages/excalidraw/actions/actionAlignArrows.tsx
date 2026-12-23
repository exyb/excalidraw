import { pointFrom } from "@excalidraw/math";

import type { GlobalPoint } from "@excalidraw/math";

import {
  bindBindingElementToFixedPoint,
  getCenteredFixedPointForBinding,
  isArrowElement,
  isBindableElement,
  isNonDeletedElement,
  updateBoundArrow,
} from "@excalidraw/element";

import { CaptureUpdateAction } from "@excalidraw/history";

import type {
  ExcalidrawArrowElement,
  ExcalidrawElement,
  NonDeleted,
} from "@excalidraw/element/types";

import { t } from "../i18n";

import { register } from "./register";

import type { AppClassProperties, UIAppState } from "../types";

const isNonDeletedArrow = (
  element: ExcalidrawElement | undefined,
): element is NonDeleted<ExcalidrawArrowElement> =>
  isArrowElement(element) && isNonDeletedElement(element);

/**
 * Whether the selection contains at least one bound arrow whose endpoints can
 * be snapped to the centers of the edges they are connected to.
 */
export const alignArrowsPredicate = (
  appState: UIAppState,
  app: AppClassProperties,
): boolean => {
  const elementsMap = app.scene.getNonDeletedElementsMap();
  return app.scene.getSelectedElements(appState).some((element) => {
    if (!isNonDeletedArrow(element)) {
      return false;
    }
    return (
      (element.startBinding &&
        elementsMap.has(element.startBinding.elementId)) ||
      (element.endBinding && elementsMap.has(element.endBinding.elementId)) ||
      false
    );
  });
};

export const actionAlignArrowsToShapeCenters = register({
  name: "alignArrowsToShapeCenters",
  label: "labels.alignArrowsToShapeCenters",
  keywords: [
    "align arrows",
    "arrow center",
    "edge center",
    "线条对齐",
    "箭头对齐",
  ],
  trackEvent: { category: "element" },
  predicate: (elements, appState, _, app) =>
    alignArrowsPredicate(appState, app),
  perform: (elements, appState, _, app) => {
    const elementsMap = app.scene.getNonDeletedElementsMap();
    const selectedArrows = app.scene
      .getSelectedElements(appState)
      .filter(isNonDeletedArrow);

    let changed = false;
    for (const arrow of selectedArrows) {
      let arrowChanged = false;
      // Snapshot the arrow's endpoint positions before any binding changes so
      // both ends choose their edge from the original arrow direction.
      const startPoint = pointFrom<GlobalPoint>(
        arrow.x + arrow.points[0][0],
        arrow.y + arrow.points[0][1],
      );
      const lastPoint = arrow.points[arrow.points.length - 1];
      const endPoint = pointFrom<GlobalPoint>(
        arrow.x + lastPoint[0],
        arrow.y + lastPoint[1],
      );
      for (const [field, startOrEnd, otherEndpoint] of [
        ["startBinding", "start", endPoint],
        ["endBinding", "end", startPoint],
      ] as const) {
        const binding = arrow[field];
        if (!binding) {
          continue;
        }
        const boundElement = elementsMap.get(binding.elementId);
        if (
          !boundElement ||
          boundElement.isDeleted ||
          !isBindableElement(boundElement)
        ) {
          continue;
        }
        const centered = getCenteredFixedPointForBinding(
          binding,
          elementsMap,
          otherEndpoint,
        );
        if (!centered) {
          continue;
        }
        if (
          centered[0] === binding.fixedPoint[0] &&
          centered[1] === binding.fixedPoint[1]
        ) {
          continue;
        }
        bindBindingElementToFixedPoint(
          arrow,
          boundElement,
          startOrEnd,
          centered,
          app.scene,
        );
        arrowChanged = true;
      }
      if (arrowChanged) {
        // Recompute arrow points (and elbow routing / bound label) from the
        // updated fixed points; don't mutate `points` directly.
        updateBoundArrow(
          arrow,
          app.scene,
          app.scene.getNonDeletedElementsMap(),
          app.renderEnvironment,
        );
        changed = true;
      }
    }

    return {
      elements: changed ? app.scene.getElementsIncludingDeleted() : elements,
      captureUpdate: changed
        ? CaptureUpdateAction.IMMEDIATELY
        : CaptureUpdateAction.NEVER,
    };
  },
  PanelComponent: ({ appState, updateData, app }) => {
    const visible = alignArrowsPredicate(appState, app);

    return (
      <button
        type="button"
        className="align-arrows-button"
        hidden={!visible}
        title={t("labels.alignArrowsToShapeCenters")}
        aria-label={t("labels.alignArrowsToShapeCenters")}
        onClick={() => updateData(null)}
      >
        {t("labels.alignArrowsToShapeCenters")}
      </button>
    );
  },
});
