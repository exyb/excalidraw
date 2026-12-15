import clsx from "clsx";
import { useMemo, useState } from "react";

import { KEYS } from "@excalidraw/common";

import type { CustomTool, ToolType } from "@excalidraw/element/types";

import { trackEvent } from "../analytics";
import { useTunnels } from "../context/tunnels";
import { TOOLBAR_FOLD_ORDER } from "../hooks/useToolbarFolding";
import { t } from "../i18n";

import { useEditorInterface, useStylesPanelMode } from "./App.context";
import { HintViewer } from "./HintViewer";
import { IconButton } from "./IconButton";
import { Island } from "./Island";
import { LockButton } from "./LockButton";
import { PenModeButton } from "./PenModeButton";
import Stack from "./Stack";
import DropdownMenu from "./dropdownMenu/DropdownMenu";
import {
  drawShapeToolIcon,
  EmbedIcon,
  frameToolIcon,
  ImageIcon,
  LassoIcon,
  laserPointerToolIcon,
  bucketFillIcon,
  MagicIcon,
  mermaidLogoIcon,
  brainIcon,
  LockedIcon,
  DotsIcon,
} from "./icons";
import {
  ArrowToolButton,
  DiamondToolButton,
  EllipseToolButton,
  EraserToolButton,
  FreedrawToolPopover,
  FreedrawToolButton,
  FrameToolButton,
  getToolLetter,
  getToolShortcut,
  HandToolButton,
  ImageToolButton,
  LassoToolButton,
  LineToolButton,
  RectangleToolButton,
  SelectionToolButton,
  SelectionToolPopover,
  StickyNoteToolButton,
  TextToolButton,
  createToolButton,
  TOOLS,
} from "./Tools";
import { isToolButtonDisabled } from "./toolButtons";
import { ToolbarSettings } from "./ToolbarSettings";

import type { FoldableToolType } from "../hooks/useToolbarFolding";

import type {
  AppClassProperties,
  AppProps,
  AppState,
  UIAppState,
} from "../types";

const EmbeddableToolButton = createToolButton("embeddable");
const AutoshapeToolButton = createToolButton("autoshape");
const LaserToolButton = createToolButton("laser");
const BucketFillToolButton = createToolButton("bucketfill");

const CustomToolButton = ({
  customTool,
  app,
  activeTool,
}: {
  customTool: CustomTool;
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
}) => {
  const baseTool = customTool.baseTool as keyof typeof TOOLS;
  const config = TOOLS[baseTool] || TOOLS.rectangle;
  const isActive = activeTool.type === customTool.baseTool;
  return (
    <IconButton
      className={clsx({ fillable: config.fillable })}
      type="toggle"
      icon={config.icon}
      checked={isActive}
      title={customTool.label}
      aria-label={customTool.label}
      data-testid={`toolbar-custom-${customTool.id}`}
      onSelect={({ pointerType }) => {
        if (!app.state.penDetected && pointerType === "pen") {
          app.togglePenMode(true);
        }
        app.setActiveTool({ type: customTool.baseTool });
        if (customTool.strokeColor) {
          app.setAppState({ currentItemStrokeColor: customTool.strokeColor });
        }
      }}
    />
  );
};

/**
 * Generate actions pinned directly on the desktop toolbar so they don't have
 * to be dug out of the extra-tools dropdown. Mirrors the "Generate" group in
 * the dropdown / mobile toolbar.
 */
const GenerateToolButtons = ({
  app,
  setAppState,
}: {
  app: AppClassProperties;
  setAppState: React.Component<any, AppState>["setState"];
}) => {
  const aiEnabled = app.props.aiEnabled !== false;
  return (
    <>
      {aiEnabled && (
        <IconButton
          type="button"
          icon={brainIcon}
          title={t("labels.textToDiagram")}
          aria-label={t("labels.textToDiagram")}
          data-testid="toolbar-text-to-diagram"
          className="App-toolbar__generate"
          onClick={() => {
            trackEvent("ai", "dialog open", "ttd");
            setAppState({
              openDialog: { name: "ttd", tab: "text-to-diagram" },
            });
          }}
        />
      )}
      <IconButton
        type="button"
        icon={mermaidLogoIcon}
        title={t("toolBar.mermaidToExcalidraw")}
        aria-label={t("toolBar.mermaidToExcalidraw")}
        data-testid="toolbar-mermaid-to-excalidraw"
        className="App-toolbar__generate"
        onClick={() => app.setOpenDialog({ name: "ttd", tab: "mermaid" })}
      />
      {aiEnabled && app.plugins.diagramToCode && (
        <IconButton
          type="button"
          icon={MagicIcon}
          title={t("toolBar.magicframe")}
          aria-label={t("toolBar.magicframe")}
          data-testid="toolbar-wireframe-to-code"
          className="App-toolbar__generate"
          onClick={() => app.onMagicframeToolSelect()}
        />
      )}
    </>
  );
};

const ExtraToolsDropdown = ({
  app,
  activeTool,
  setAppState,
  UIOptions,
  foldedTools,
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
  setAppState: React.Component<any, AppState>["setState"];
  UIOptions: AppProps["UIOptions"];
  /** toolbar tools that didn't fit the toolbar, in toolbar order */
  foldedTools: readonly FoldableToolType[];
}) => {
  const [isExtraToolsMenuOpen, setIsExtraToolsMenuOpen] = useState(false);
  const isFullStylesPanel = useStylesPanelMode() === "full";
  const { TTDDialogTriggerTunnel } = useTunnels();

  const imageToolSelected = activeTool.type === "image";
  const frameToolSelected = activeTool.type === "frame";
  const drawShapeToolSelected = activeTool.type === "autoshape";
  const laserToolSelected = activeTool.type === "laser";
  const bucketFillToolSelected = activeTool.type === "bucketfill";
  const lassoToolSelected =
    isFullStylesPanel &&
    activeTool.type === "lasso" &&
    app.state.preferredSelectionTool.type !== "lasso";
  const embeddableToolSelected = activeTool.type === "embeddable";
  const foldedToolSelected = foldedTools.find(
    (type) => activeTool.type === type,
  );

  return (
    <DropdownMenu open={isExtraToolsMenuOpen}>
      <DropdownMenu.Trigger
        className={clsx("App-toolbar__extra-tools-trigger", {
          "App-toolbar__extra-tools-trigger--selected":
            !!foldedToolSelected ||
            imageToolSelected ||
            frameToolSelected ||
            embeddableToolSelected ||
            (isFullStylesPanel && drawShapeToolSelected) ||
            lassoToolSelected ||
            bucketFillToolSelected ||
            // in collab we're already highlighting the laser button
            // outside toolbar, so let's not highlight extra-tools button
            // on top of it
            (laserToolSelected && !app.props.isCollaborating),
        })}
        onToggle={() => {
          setIsExtraToolsMenuOpen(!isExtraToolsMenuOpen);
          setAppState({ openMenu: null, openPopup: null });
        }}
        title={t("toolBar.extraTools")}
      >
        {foldedToolSelected
          ? TOOLS[foldedToolSelected].icon
          : imageToolSelected
          ? ImageIcon
          : frameToolSelected
          ? frameToolIcon
          : embeddableToolSelected
          ? EmbedIcon
          : isFullStylesPanel && drawShapeToolSelected
          ? drawShapeToolIcon
          : laserToolSelected && !app.props.isCollaborating
          ? laserPointerToolIcon
          : lassoToolSelected
          ? LassoIcon
          : bucketFillToolSelected
          ? bucketFillIcon
          : DotsIcon}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        onClickOutside={() => setIsExtraToolsMenuOpen(false)}
        onSelect={() => setIsExtraToolsMenuOpen(false)}
        className="App-toolbar__extra-tools-dropdown"
      >
        {foldedTools.map((type) => (
          <DropdownMenu.Item
            key={type}
            onSelect={() => {
              if (app.state.activeTool.type !== type) {
                trackEvent("toolbar", type, "ui");
                app.setActiveTool({ type });
              }
            }}
            icon={<>{TOOLS[type].icon}</>}
            shortcut={getToolLetter(type) || TOOLS[type].numericKey}
            data-testid={`toolbar-${type}`}
            selected={activeTool.type === type}
            disabled={isToolButtonDisabled(app, type)}
          >
            {t(`toolBar.${type}`)}
          </DropdownMenu.Item>
        ))}
        {foldedTools.length > 0 && <DropdownMenu.Separator />}
        {UIOptions.tools?.image !== false && (
          <DropdownMenu.Item
            onSelect={() => app.setActiveTool({ type: "image" })}
            icon={ImageIcon}
            shortcut={KEYS["9"]}
            data-testid="toolbar-image"
            selected={imageToolSelected}
            disabled={isToolButtonDisabled(app, "image")}
          >
            {t("toolBar.image")}
          </DropdownMenu.Item>
        )}
        <DropdownMenu.Item
          onSelect={() => app.setActiveTool({ type: "frame" })}
          icon={frameToolIcon}
          shortcut={KEYS.F.toLocaleUpperCase()}
          data-testid="toolbar-frame"
          selected={frameToolSelected}
          disabled={isToolButtonDisabled(app, "frame")}
        >
          {t("toolBar.frame")}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          onSelect={() => app.setActiveTool({ type: "embeddable" })}
          icon={EmbedIcon}
          data-testid="toolbar-embeddable"
          selected={embeddableToolSelected}
          disabled={isToolButtonDisabled(app, "embeddable")}
        >
          {t("toolBar.embeddable")}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          onSelect={() => app.setActiveTool({ type: "autoshape" })}
          icon={drawShapeToolIcon}
          shortcut={getToolShortcut("autoshape")}
          data-testid="toolbar-autoshape"
          selected={drawShapeToolSelected}
          disabled={isToolButtonDisabled(app, "autoshape")}
        >
          {t("toolBar.autoshape")}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          onSelect={() => app.setActiveTool({ type: "laser" })}
          icon={laserPointerToolIcon}
          data-testid="toolbar-laser"
          selected={laserToolSelected}
          shortcut={KEYS.K.toLocaleUpperCase()}
          disabled={isToolButtonDisabled(app, "laser")}
        >
          {t("toolBar.laser")}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          onSelect={() => app.setActiveTool({ type: "bucketfill" })}
          icon={bucketFillIcon}
          data-testid="toolbar-bucketfill"
          selected={bucketFillToolSelected}
          shortcut={KEYS.B.toLocaleUpperCase()}
          disabled={isToolButtonDisabled(app, "bucketfill")}
        >
          {t("toolBar.bucketfill")}
        </DropdownMenu.Item>
        {isFullStylesPanel && (
          <DropdownMenu.Item
            onSelect={() => app.setActiveTool({ type: "lasso" })}
            icon={LassoIcon}
            data-testid="toolbar-lasso"
            selected={lassoToolSelected}
            disabled={isToolButtonDisabled(app, "lasso")}
          >
            {t("toolBar.lasso")}
          </DropdownMenu.Item>
        )}
        <div style={{ margin: "6px 0", fontSize: 14, fontWeight: 600 }}>
          Generate
        </div>
        {app.props.aiEnabled !== false && <TTDDialogTriggerTunnel.Out />}
        <DropdownMenu.Item
          onSelect={() => app.setOpenDialog({ name: "ttd", tab: "mermaid" })}
          icon={mermaidLogoIcon}
          data-testid="toolbar-embeddable"
        >
          {t("toolBar.mermaidToExcalidraw")}
        </DropdownMenu.Item>
        {app.props.aiEnabled !== false && app.plugins.diagramToCode && (
          <DropdownMenu.Item
            onSelect={() => app.onMagicframeToolSelect()}
            icon={MagicIcon}
            data-testid="toolbar-magicframe"
            badge={<DropdownMenu.Item.Badge>AI</DropdownMenu.Item.Badge>}
            disabled={isToolButtonDisabled(app, "magicframe")}
          >
            {t("toolBar.magicframe")}
          </DropdownMenu.Item>
        )}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};

/** the main (desktop/tablet) toolbar island */
export const Toolbar = ({
  app,
  appState,
  setAppState,
  UIOptions,
  onPenModeToggle,
  onLockToggle,
  heading,
  foldedCount = 0,
}: {
  app: AppClassProperties;
  appState: UIAppState;
  setAppState: React.Component<any, AppState>["setState"];
  UIOptions: AppProps["UIOptions"];
  onPenModeToggle: AppClassProperties["togglePenMode"];
  onLockToggle: () => void;
  heading: React.ReactNode;
  /**
   * how many tools (in `TOOLBAR_FOLD_ORDER`) didn't fit the toolbar's column
   * and render in the extra-tools dropdown instead (see `useToolbarFolding`)
   */
  foldedCount?: number;
}) => {
  const editorInterface = useEditorInterface();
  const isCompactStylesPanel = useStylesPanelMode() === "compact";

  const activeTool = appState.activeTool;
  const toolProps = { app, activeTool };

  const showAllTools = appState.showAllTools;
  const hiddenTools = useMemo(
    () => new Set<string>(appState.hiddenTools),
    [appState.hiddenTools],
  );
  const folded = new Set<FoldableToolType>(
    showAllTools ? [] : TOOLBAR_FOLD_ORDER.slice(0, foldedCount),
  );
  // in toolbar order
  const foldedTools = [...TOOLBAR_FOLD_ORDER]
    .reverse()
    .filter((type) => folded.has(type));
  const shows = (type: FoldableToolType) =>
    !folded.has(type) && !hiddenTools.has(type);
  const showsExtra = (type: ToolType) =>
    !hiddenTools.has(type) &&
    (type !== "image" || UIOptions.tools?.image !== false);

  return (
    <Island
      padding={1}
      className={clsx("App-toolbar", {
        "zen-mode": appState.zenModeEnabled,
        "App-toolbar--compact": isCompactStylesPanel,
        "App-toolbar--show-all": showAllTools,
      })}
      data-viewport-ui="top"
    >
      <HintViewer
        appState={appState}
        isMobile={editorInterface.formFactor === "phone"}
        editorInterface={editorInterface}
        app={app}
      />
      {heading}
      <Stack.Row
        gap={isCompactStylesPanel ? 0.5 : 1}
        className="App-toolbar__tools"
      >
        {/* in compact UI the pen mode button is rendered as a separate
            floating button below the compact actions menu */}
        {!isCompactStylesPanel && (
          <PenModeButton
            checked={appState.penMode}
            onChange={() => onPenModeToggle(null)}
            title={t("toolBar.penMode")}
            penDetected={appState.penDetected}
          />
        )}
        {app.props.activeTool == null && (
          <>
            <LockButton
              checked={appState.activeTool.locked}
              onChange={onLockToggle}
              title={t("toolBar.lock")}
              // the active tool — including its lock state — is host-controlled
              disabled={app.props.activeTool != null}
            />

            <div
              className="App-toolbar__divider"
              style={{ marginRight: "0.25rem" }}
            />
          </>
        )}

        {!hiddenTools.has("hand") && (
          <HandToolButton {...toolProps} hideKeyBinding />
        )}
        {isCompactStylesPanel ? (
          <SelectionToolPopover {...toolProps} setAppState={setAppState} />
        ) : appState.preferredSelectionTool.type === "lasso" ? (
          <LassoToolButton {...toolProps} />
        ) : (
          <SelectionToolButton {...toolProps} />
        )}
        {shows("rectangle") && <RectangleToolButton {...toolProps} />}
        {shows("diamond") && <DiamondToolButton {...toolProps} />}
        {shows("ellipse") && <EllipseToolButton {...toolProps} />}
        {shows("arrow") && <ArrowToolButton {...toolProps} />}
        {shows("line") && <LineToolButton {...toolProps} />}
        {shows("freedraw") &&
          (isCompactStylesPanel ? (
            <FreedrawToolPopover {...toolProps} />
          ) : (
            <FreedrawToolButton {...toolProps} />
          ))}
        {shows("text") && <TextToolButton {...toolProps} />}
        {shows("stickynote") && <StickyNoteToolButton {...toolProps} />}
        {shows("eraser") && <EraserToolButton {...toolProps} />}

        <div
          className="App-toolbar__divider"
          style={{ marginLeft: "0.25rem" }}
        />

        {showAllTools ? (
          <>
            {showsExtra("image") && <ImageToolButton {...toolProps} />}
            {showsExtra("frame") && <FrameToolButton {...toolProps} />}
            {showsExtra("embeddable") && (
              <EmbeddableToolButton {...toolProps} />
            )}
            {showsExtra("autoshape") && <AutoshapeToolButton {...toolProps} />}
            {showsExtra("laser") && <LaserToolButton {...toolProps} />}
            {showsExtra("bucketfill") && (
              <BucketFillToolButton {...toolProps} />
            )}
            {showsExtra("lasso") && <LassoToolButton {...toolProps} />}
            {appState.customTools.map((customTool) => (
              <CustomToolButton
                key={customTool.id}
                customTool={customTool}
                app={app}
                activeTool={activeTool}
              />
            ))}
          </>
        ) : (
          <ExtraToolsDropdown
            app={app}
            activeTool={activeTool}
            setAppState={setAppState}
            UIOptions={UIOptions}
            foldedTools={foldedTools}
          />
        )}

        <div
          className="App-toolbar__divider"
          style={{ marginLeft: "0.25rem" }}
        />

        <GenerateToolButtons app={app} setAppState={setAppState} />

        <IconButton
          className="App-toolbar__mermaid-lock"
          type="toggle"
          icon={LockedIcon}
          checked={appState.isMermaidLockEnabled}
          title={t("labels.mermaidLock")}
          aria-label={t("labels.mermaidLock")}
          data-testid="toolbar-mermaid-lock"
          onSelect={() =>
            setAppState({
              isMermaidLockEnabled: !appState.isMermaidLockEnabled,
            })
          }
        />

        <ToolbarSettings appState={appState} setAppState={setAppState} />
      </Stack.Row>
    </Island>
  );
};
