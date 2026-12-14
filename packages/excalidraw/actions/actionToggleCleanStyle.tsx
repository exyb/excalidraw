import { CaptureUpdateAction } from "@excalidraw/history";

import {
  ROUNDNESS,
  ROUGHNESS,
  isTestEnv,
  randomInteger,
} from "@excalidraw/common";

import {
  isElbowArrow,
  isUsingAdaptiveRadius,
  newElementWith,
} from "@excalidraw/element";

import { changeProperty } from "./actionProperties";
import { register } from "./register";

/**
 * Switches the style used for newly created shapes/lines between Excalidraw's
 * sketchy look and a clean, geometric (draw.io-like) look.
 *
 * The clean look is implemented purely by reusing the existing `architect`
 * roughness level (0), which the renderer already draws with exact geometry
 * (`coreOnly`), plus sharp edges. No rendering changes are needed.
 */
export const actionToggleCleanStyle = register({
  name: "cleanStyle",
  label: "labels.cleanStyle",
  viewMode: false,
  trackEvent: false,
  perform(elements, appState) {
    const enabled = !this.checked!(appState);
    const roughness = enabled ? ROUGHNESS.architect : ROUGHNESS.artist;
    const roundness = enabled ? "sharp" : isTestEnv() ? "sharp" : "round";

    return {
      elements: changeProperty(elements, appState, (el) => {
        if (isElbowArrow(el)) {
          return el;
        }
        return newElementWith(el, {
          seed: randomInteger(),
          roughness,
          roundness:
            roundness === "round"
              ? {
                  type: isUsingAdaptiveRadius(el.type)
                    ? ROUNDNESS.ADAPTIVE_RADIUS
                    : ROUNDNESS.PROPORTIONAL_RADIUS,
                }
              : null,
        });
      }),
      appState: {
        ...appState,
        isCleanStyleEnabled: enabled,
        currentItemRoughness: roughness,
        currentItemRoundness: roundness,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
  checked: (appState) => appState.isCleanStyleEnabled,
});
