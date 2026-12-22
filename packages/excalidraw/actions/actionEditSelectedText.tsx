import { KEYS } from "@excalidraw/common";

import {
  getContainerCenter,
  isTextElement,
  isValidTextContainer,
} from "@excalidraw/element";

import type { ExcalidrawTextContainer } from "@excalidraw/element/types";

import { register } from "./register";

/**
 * F2 shortcut for entering text editing on the selected shape, mirroring
 * what Enter does for a single selected text element / text container.
 * Double-click behaviour is intentionally left untouched.
 */
export const actionEditSelectedText = register({
  name: "editSelectedText",
  label: "helpDialog.editText",
  trackEvent: { category: "element" },
  keyTest: (event) => event.key === KEYS.F2 && !event.repeat,
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    return (
      selectedElements.length === 1 &&
      (isTextElement(selectedElements[0]) ||
        isValidTextContainer(selectedElements[0]))
    );
  },
  perform: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    if (selectedElements.length !== 1) {
      return false;
    }

    const selectedElement = selectedElements[0];
    if (
      !isTextElement(selectedElement) &&
      !isValidTextContainer(selectedElement)
    ) {
      return false;
    }

    const midPoint = getContainerCenter(
      selectedElement,
      app.scene.getNonDeletedElementsMap(),
    );

    app.text.startTextEditing({
      sceneX: midPoint.x,
      sceneY: midPoint.y,
      container: isTextElement(selectedElement)
        ? undefined
        : (selectedElement as ExcalidrawTextContainer),
    });

    // startTextEditing owns all scene/state updates and the history capture
    // for the resulting text, so no ActionResult should be applied here.
    return false;
  },
});
