import {
  CloseIcon,
  eyeIcon,
  historyIcon,
} from "@excalidraw/excalidraw/components/icons";
import { getShortcutKey } from "@excalidraw/excalidraw/shortcut";
import { MainMenu } from "@excalidraw/excalidraw/index";
import React from "react";

import { isDevEnv } from "@excalidraw/common";

import type { Theme } from "@excalidraw/element/types";

import { LanguageList } from "../app-language/LanguageList";
import { getRecentFiles } from "../recentFiles";

import { AutoSaveSettingsMenu } from "./AutoSaveSettingsMenu";
import { saveDebugState } from "./DebugCanvas";
import { RestoreLastFileToggle } from "./RestoreLastFileToggle";
import { ShowFullPathToggle } from "./ShowFullPathToggle";

import type { RecentFile } from "../recentFiles";

const RecentFilesMenu = ({
  onOpenFile,
}: {
  onOpenFile: (path: string, name: string) => void;
}) => {
  const recent: RecentFile[] = getRecentFiles();

  return (
    <MainMenu.Sub>
      <MainMenu.Sub.Trigger icon={historyIcon}>最近的文件</MainMenu.Sub.Trigger>
      <MainMenu.Sub.Content className="excalidraw-main-menu-recent-submenu">
        {recent.length === 0 ? (
          <MainMenu.Item disabled>暂无最近文件</MainMenu.Item>
        ) : (
          recent.map((file) => (
            <MainMenu.Item
              key={file.path}
              icon={historyIcon}
              onSelect={() => onOpenFile(file.path, file.name)}
              title={file.path}
            >
              {file.name}
            </MainMenu.Item>
          ))
        )}
      </MainMenu.Sub.Content>
    </MainMenu.Sub>
  );
};

export const AppMainMenu: React.FC<{
  onCollabDialogOpen: () => any;
  isCollaborating: boolean;
  isCollabEnabled: boolean;
  theme: Theme | "system";
  refresh: () => void;
  onCloseFile: () => void;
  onOpenRecentFile: (path: string, name: string) => void;
  onShowFullPathChange: () => void;
}> = React.memo((props) => {
  return (
    <MainMenu>
      <MainMenu.DefaultItems.LoadScene />
      <MainMenu.Item
        icon={CloseIcon}
        shortcut={getShortcutKey("CtrlOrCmd+W")}
        onSelect={() => props.onCloseFile()}
      >
        Close file
      </MainMenu.Item>
      <RecentFilesMenu onOpenFile={props.onOpenRecentFile} />
      <MainMenu.DefaultItems.SaveToActiveFile />
      <MainMenu.DefaultItems.Export />
      <MainMenu.DefaultItems.SaveAsImage />
      {props.isCollabEnabled && (
        <MainMenu.DefaultItems.LiveCollaborationTrigger
          isCollaborating={props.isCollaborating}
          onSelect={() => props.onCollabDialogOpen()}
        />
      )}
      <MainMenu.DefaultItems.CommandPalette className="highlighted" />
      <MainMenu.DefaultItems.SearchMenu />
      <MainMenu.DefaultItems.Help />
      <MainMenu.DefaultItems.ClearCanvas />
      <MainMenu.Separator />
      <MainMenu.DefaultItems.Socials />
      {isDevEnv() && (
        <MainMenu.Item
          icon={eyeIcon}
          onSelect={() => {
            if (window.visualDebug) {
              delete window.visualDebug;
              saveDebugState({ enabled: false });
            } else {
              window.visualDebug = { data: [] };
              saveDebugState({ enabled: true });
            }
            props?.refresh();
          }}
        >
          Visual Debug
        </MainMenu.Item>
      )}
      <MainMenu.Separator />
      <MainMenu.DefaultItems.Preferences
        additionalItems={
          <>
            <AutoSaveSettingsMenu />
            <RestoreLastFileToggle />
            <ShowFullPathToggle onChange={props.onShowFullPathChange} />
          </>
        }
      />
      <MainMenu.DefaultItems.ToggleTheme allowSystemTheme theme={props.theme} />
      <MainMenu.ItemCustom>
        <LanguageList style={{ width: "100%" }} />
      </MainMenu.ItemCustom>
      <MainMenu.DefaultItems.ChangeCanvasBackground />
    </MainMenu>
  );
});
