import DropdownMenuItemCheckbox from "@excalidraw/excalidraw/components/dropdownMenu/DropdownMenuItemCheckbox";
import { save } from "@excalidraw/excalidraw/components/icons";
import { MainMenu } from "@excalidraw/excalidraw/index";
import React, { useState } from "react";

import {
  AUTO_SAVE_DEFAULT_INTERVAL,
  AUTO_SAVE_MAX_INTERVAL,
  AUTO_SAVE_MIN_INTERVAL,
  getAutoSaveInterval,
  getAutoSaveMode,
  setAutoSaveInterval,
  setAutoSaveMode,
} from "../autoSaveSettings";

import type { AutoSaveMode } from "../autoSaveSettings";

const MODE_OPTIONS: { value: AutoSaveMode; label: string }[] = [
  { value: "off", label: "关闭自动保存" },
  { value: "realtime", label: "实时（有修改就保存）" },
  { value: "interval", label: "定时保存" },
];

/** Submenu under Preferences controlling how often the scene is saved to disk. */
export const AutoSaveSettingsMenu = () => {
  const [mode, setModeState] = useState<AutoSaveMode>(getAutoSaveMode);
  const [interval, setIntervalState] = useState<number>(getAutoSaveInterval);
  const [draft, setDraft] = useState<string>(() =>
    String(getAutoSaveInterval()),
  );

  const commitInterval = () => {
    const parsed = Number(draft);
    const next =
      Number.isFinite(parsed) && draft.trim() !== ""
        ? Math.min(
            AUTO_SAVE_MAX_INTERVAL,
            Math.max(AUTO_SAVE_MIN_INTERVAL, Math.round(parsed)),
          )
        : AUTO_SAVE_DEFAULT_INTERVAL;
    setAutoSaveInterval(next);
    setIntervalState(next);
    setDraft(String(next));
  };

  const currentLabel =
    MODE_OPTIONS.find((option) => option.value === mode)?.label ?? "";

  return (
    <MainMenu.Sub>
      <MainMenu.Sub.Trigger icon={save}>
        自动保存：{mode === "interval" ? `定时 ${interval}ms` : currentLabel}
      </MainMenu.Sub.Trigger>
      <MainMenu.Sub.Content>
        {MODE_OPTIONS.map(({ value, label }) => (
          <DropdownMenuItemCheckbox
            key={value}
            checked={mode === value}
            onSelect={(event) => {
              setAutoSaveMode(value);
              setModeState(value);
              event.preventDefault();
            }}
          >
            {label}
          </DropdownMenuItemCheckbox>
        ))}
        {mode === "interval" && (
          <MainMenu.ItemCustom className="auto-save-interval-row">
            <span>间隔（毫秒）</span>
            <input
              type="number"
              min={AUTO_SAVE_MIN_INTERVAL}
              max={AUTO_SAVE_MAX_INTERVAL}
              step={100}
              value={draft}
              aria-label="自动保存间隔（毫秒）"
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitInterval}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter") {
                  commitInterval();
                }
              }}
            />
          </MainMenu.ItemCustom>
        )}
      </MainMenu.Sub.Content>
    </MainMenu.Sub>
  );
};
