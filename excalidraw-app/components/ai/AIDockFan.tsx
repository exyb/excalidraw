import React from "react";

import {
  MagicIcon,
  messageCircleIcon,
  paintIcon,
  settingsIcon,
} from "@excalidraw/excalidraw/components/icons";

import { AI_DOCK_BASE_SIZE, AI_DOCK_DEFAULT_SIZE } from "../../aiDockSettings";

export type FanPanel = "settings" | "edit" | "beautify" | "copilot";

const SIZE = AI_DOCK_BASE_SIZE;
const CENTER = SIZE / 2;
const OUTER_RADIUS = 62;
const INNER_RADIUS = 30;
const SECTOR_SPAN = 116; // 120° per sector minus a 4° visual gap
const ICON_RADIUS = (INNER_RADIUS + OUTER_RADIUS) / 2;

const polar = (radius: number, degrees: number) => {
  const rad = (degrees * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  };
};

/** Builds an annular sector (a slice of the ring around the center circle). */
const sectorPath = (centerAngle: number) => {
  const start = centerAngle - SECTOR_SPAN / 2;
  const end = centerAngle + SECTOR_SPAN / 2;
  const outerStart = polar(OUTER_RADIUS, start);
  const outerEnd = polar(OUTER_RADIUS, end);
  const innerEnd = polar(INNER_RADIUS, end);
  const innerStart = polar(INNER_RADIUS, start);
  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 0 1 ${outerEnd.x.toFixed(
      2,
    )} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${INNER_RADIUS} ${INNER_RADIUS} 0 0 0 ${innerStart.x.toFixed(
      2,
    )} ${innerStart.y.toFixed(2)}`,
    "Z",
  ].join(" ");
};

const SECTORS: Array<{
  panel: FanPanel;
  label: string;
  centerAngle: number;
  icon: React.ReactNode;
}> = [
  {
    panel: "settings",
    label: "AI 设置",
    centerAngle: -90,
    icon: settingsIcon,
  },
  {
    panel: "edit",
    label: "AI 改图",
    centerAngle: 30,
    icon: MagicIcon,
  },
  {
    panel: "beautify",
    label: "AI 美化",
    centerAngle: 150,
    icon: paintIcon,
  },
];

/**
 * Radial AI trigger: three fan-shaped action buttons wrap a central Copilot
 * chat button, together forming a single circle in the bottom-right corner.
 */
export const AIDockFan = ({
  activePanel,
  onToggle,
  size = AI_DOCK_DEFAULT_SIZE,
}: {
  activePanel: FanPanel | null;
  onToggle: (panel: FanPanel) => void;
  size?: number;
}) => (
  <div className="ai-dock__fan-slot" style={{ width: size, height: size }}>
    <div
      className="ai-dock__fan"
      style={{ transform: `scale(${size / SIZE})` }}
    >
      {SECTORS.map((sector) => {
        const position = polar(ICON_RADIUS, sector.centerAngle);
        return (
          <button
            key={sector.panel}
            type="button"
            className={`ai-dock__sector ${
              activePanel === sector.panel ? "ai-dock__sector--active" : ""
            }`}
            aria-label={sector.label}
            onClick={() => onToggle(sector.panel)}
          >
            <svg
              className="ai-dock__sector-svg"
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              aria-hidden="true"
            >
              <path d={sectorPath(sector.centerAngle)} />
            </svg>
            <span
              className="ai-dock__sector-icon"
              style={{ left: position.x, top: position.y }}
              aria-hidden="true"
            >
              {sector.icon}
            </span>
            <span
              className="ai-dock__sector-tip"
              style={{ left: position.x, top: position.y }}
            >
              {sector.label}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        className={`ai-dock__core ${
          activePanel === "copilot" ? "ai-dock__core--active" : ""
        }`}
        aria-label="AI Copilot 对话"
        onClick={() => onToggle("copilot")}
      >
        <span className="ai-dock__core-icon" aria-hidden="true">
          {messageCircleIcon}
        </span>
        <span className="ai-dock__core-tip">AI 对话</span>
      </button>
    </div>
  </div>
);
