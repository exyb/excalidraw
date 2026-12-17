import React, { useEffect, useState } from "react";

import { Popover } from "radix-ui";

import type { EditorInterface } from "@excalidraw/common";

import { actionShortcuts } from "../actions";
import { t } from "../i18n";

import { useExcalidrawContainer } from "./App.context";
import { getHints, getTaggedShortcutKey, HintContent } from "./HintViewer";
import { HelpIcon } from "./icons";
import { Tooltip } from "./Tooltip";

import "./HelpButton.scss";

import type { ActionManager } from "../actions/manager";
import type { AppClassProperties, UIAppState } from "../types";

type HelpButtonProps = {
  name?: string;
  id?: string;
  appState: UIAppState;
  editorInterface: EditorInterface;
  app: AppClassProperties;
  actionManager: ActionManager;
};

export const HelpButton = ({
  appState,
  editorInterface,
  app,
  actionManager,
}: HelpButtonProps) => {
  const [open, setOpen] = useState(false);
  const { container } = useExcalidrawContainer();
  const altHeld = app.modifiers.useHeld("alt");

  // close the popover as soon as the user interacts with the canvas
  useEffect(() => {
    if (!open) {
      return;
    }
    const unsubscribe = app.onPointerDownEmitter.on(() => setOpen(false));
    return () => unsubscribe?.();
  }, [app, open]);

  const hints = getHints({
    appState,
    isMobile: editorInterface.formFactor === "phone",
    editorInterface,
    app,
    altHeld,
  });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tooltip label={`${t("helpDialog.title")} — ?`} delay>
        <Popover.Trigger asChild>
          <button
            className="help-icon"
            type="button"
            aria-label={t("helpDialog.title")}
            aria-expanded={open}
          >
            {HelpIcon}
          </button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal container={container}>
        <Popover.Content
          className="HelpButton__popover"
          side="top"
          align="end"
          sideOffset={12}
          collisionBoundary={container ?? undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          {hints ? (
            <div className="HelpButton__hint">
              <HintContent hints={hints} />
            </div>
          ) : (
            <div className="HelpButton__hint HelpButton__hint--empty">
              <HintContent
                hints={t("hints.canvasPanning", {
                  shortcut_1: getTaggedShortcutKey(t("keys.mmb")),
                  shortcut_2: getTaggedShortcutKey("Space"),
                })}
              />
            </div>
          )}
          <button
            className="HelpButton__shortcuts"
            type="button"
            onClick={() => {
              setOpen(false);
              actionManager.executeAction(actionShortcuts);
            }}
          >
            {t("helpDialog.shortcuts")}
          </button>
          <Popover.Arrow className="HelpButton__arrow" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
