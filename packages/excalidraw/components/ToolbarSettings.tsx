import { useState } from "react";

import { randomId } from "@excalidraw/common";

import type { CustomTool, ToolType } from "@excalidraw/element/types";

import { t } from "../i18n";

import DropdownMenu from "./dropdownMenu/DropdownMenu";
import { settingsIcon } from "./icons";

import type { AppState, UIAppState } from "../types";

/** tools that can be toggled on/off in the toolbar */
const CONFIGURABLE_TOOLS: readonly ToolType[] = [
  "hand",
  "selection",
  "lasso",
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "freedraw",
  "text",
  "stickynote",
  "image",
  "eraser",
  "frame",
  "autoshape",
  "embeddable",
  "laser",
  "bucketfill",
];

const BASE_TOOL_OPTIONS: readonly ToolType[] = [
  "rectangle",
  "diamond",
  "ellipse",
  "arrow",
  "line",
  "freedraw",
  "text",
  "stickynote",
  "frame",
  "eraser",
];

export const ToolbarSettings = ({
  appState,
  setAppState,
}: {
  appState: UIAppState;
  setAppState: React.Component<any, AppState>["setState"];
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newBaseTool, setNewBaseTool] = useState<ToolType>("rectangle");

  const hidden = new Set(appState.hiddenTools);
  const toggleTool = (type: ToolType) => {
    const next = new Set(appState.hiddenTools);
    if (next.has(type)) {
      next.delete(type);
    } else {
      next.add(type);
    }
    setAppState({ hiddenTools: [...next] });
  };

  const addCustomTool = () => {
    const label = newLabel.trim() || t("toolBar.customToolDefault");
    const customTool: CustomTool = {
      id: randomId(),
      label,
      baseTool: newBaseTool,
    };
    setAppState({ customTools: [...appState.customTools, customTool] });
    setNewLabel("");
    setIsAdding(false);
  };

  const removeCustomTool = (id: string) => {
    setAppState({
      customTools: appState.customTools.filter((tool) => tool.id !== id),
    });
  };

  return (
    <DropdownMenu open={isOpen}>
      <DropdownMenu.Trigger
        className="App-toolbar__settings-trigger"
        onToggle={() => setIsOpen(!isOpen)}
        title={t("toolBar.customizeToolbar")}
        data-testid="toolbar-settings"
      >
        {settingsIcon}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        onClickOutside={() => setIsOpen(false)}
        onSelect={() => setIsOpen(false)}
        className="App-toolbar__settings-dropdown"
      >
        <DropdownMenu.ItemCheckbox
          checked={appState.showAllTools}
          onSelect={(event) => {
            event.preventDefault();
            setAppState({ showAllTools: !appState.showAllTools });
          }}
        >
          {t("toolBar.showAllTools")}
        </DropdownMenu.ItemCheckbox>

        <DropdownMenu.Separator />
        <div className="App-toolbar__settings-heading">
          {t("toolBar.visibleTools")}
        </div>
        {CONFIGURABLE_TOOLS.map((type) => (
          <DropdownMenu.ItemCheckbox
            key={type}
            checked={!hidden.has(type)}
            onSelect={(event) => {
              event.preventDefault();
              toggleTool(type);
            }}
          >
            {t(`toolBar.${type}`)}
          </DropdownMenu.ItemCheckbox>
        ))}

        <DropdownMenu.Separator />
        <div className="App-toolbar__settings-heading">
          {t("toolBar.customTools")}
        </div>
        {appState.customTools.map((tool) => (
          <DropdownMenu.Item
            key={tool.id}
            onSelect={(event) => {
              event.preventDefault();
              removeCustomTool(tool.id);
            }}
          >
            {tool.label} — {t(`toolBar.${tool.baseTool}`)} (✕)
          </DropdownMenu.Item>
        ))}
        {isAdding ? (
          <div className="App-toolbar__settings-add">
            <input
              autoFocus
              value={newLabel}
              placeholder={t("toolBar.customToolDefault")}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  addCustomTool();
                } else if (e.key === "Escape") {
                  setIsAdding(false);
                }
              }}
            />
            <select
              value={newBaseTool}
              onChange={(e) => setNewBaseTool(e.target.value as ToolType)}
            >
              {BASE_TOOL_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {t(`toolBar.${type}`)}
                </option>
              ))}
            </select>
            <button type="button" onClick={addCustomTool}>
              {t("toolBar.customToolAdd")}
            </button>
          </div>
        ) : (
          <DropdownMenu.Item
            onSelect={(event) => {
              event.preventDefault();
              setIsAdding(true);
            }}
          >
            + {t("toolBar.addCustomTool")}
          </DropdownMenu.Item>
        )}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
