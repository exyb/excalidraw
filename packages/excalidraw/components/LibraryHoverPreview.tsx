import { useEffect, useRef } from "react";

import { useApp } from "./App.context";

import "./LibraryHoverPreview.scss";

export type LibraryHoverPreviewState = {
  svg: SVGSVGElement;
  name?: string;
  x: number;
  y: number;
};

const PREVIEW_SIZE = 220;
const CURSOR_OFFSET = 20;

/** Large floating preview shown beside the cursor while hovering a library item. */
export const LibraryHoverPreview = ({
  preview,
}: {
  preview: LibraryHoverPreviewState | null;
}) => {
  const app = useApp();
  const svgContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = svgContainerRef.current;
    if (!node) {
      return;
    }
    node.innerHTML = preview ? preview.svg.outerHTML : "";
    return () => {
      node.innerHTML = "";
    };
  }, [preview?.svg]);

  if (!preview) {
    return null;
  }

  const win = app.ownerWindow;
  const flipX = preview.x + CURSOR_OFFSET + PREVIEW_SIZE > win.innerWidth;
  const left = flipX
    ? Math.max(8, preview.x - CURSOR_OFFSET - PREVIEW_SIZE)
    : preview.x + CURSOR_OFFSET;
  const top = Math.min(
    Math.max(8, preview.y - PREVIEW_SIZE / 2),
    Math.max(8, win.innerHeight - PREVIEW_SIZE - 8),
  );

  return (
    <div
      className="library-hover-preview"
      style={{ left, top, width: PREVIEW_SIZE }}
      aria-hidden="true"
      data-testid="library-hover-preview"
    >
      <div
        className="library-hover-preview__svg"
        style={{ height: PREVIEW_SIZE }}
        ref={svgContainerRef}
      />
      {preview.name && (
        <div className="library-hover-preview__name">{preview.name}</div>
      )}
    </div>
  );
};
