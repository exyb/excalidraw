import React, { useState } from "react";

import {
  convertToExcalidrawElements,
  exportScene,
  getNonDeletedElements,
} from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { beautifySketch } from "./aiApi";

const blobToDataURL = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const loadImageSize = (src: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () =>
      resolve({
        width: image.naturalWidth || 1024,
        height: image.naturalHeight || 768,
      });
    image.onerror = () => reject(new Error("无法读取生成图片尺寸"));
    image.src = src;
  });

export const AIBeautifyPanel = ({
  excalidrawAPI,
  selectedElements,
  onClose,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  selectedElements: readonly any[];
  onClose: () => void;
}) => {
  const [prompt, setPrompt] = useState("将这张手绘线框美化为生产级产品界面");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const handleGenerate = async () => {
    if (!selectedElements.length) {
      setStatus("请先选中要美化的手绘图形。");
      return;
    }
    setBusy(true);
    setStatus("正在导出草图…");
    try {
      const appState = excalidrawAPI.getAppState();
      const elements = getNonDeletedElements(selectedElements as any);
      const blob = await exportScene({
        type: "png",
        data: {
          elements,
          appState: { ...appState, selectedElementIds: {} } as any,
          files: excalidrawAPI.getFiles(),
        },
        config: { canvasBackgroundColor: "#ffffff", padding: 24 },
      });
      const sketch = await blobToDataURL(blob);

      setStatus("AI 正在美化…");
      const result = await beautifySketch(sketch, prompt);
      setPreview(result.image);
      setStatus("已生成预览，可插入画布。");
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleInsert = async () => {
    if (!preview) {
      return;
    }
    try {
      const { width: naturalWidth, height: naturalHeight } =
        await loadImageSize(preview);
      const maxWidth = 640;
      const scale = Math.min(1, maxWidth / naturalWidth);
      const width = Math.round(naturalWidth * scale);
      const height = Math.round(naturalHeight * scale);

      const maxX = Math.max(
        ...selectedElements.map((el) => (el.x || 0) + (el.width || 0)),
      );
      const minY = Math.min(...selectedElements.map((el) => el.y || 0));
      const x = selectedElements.length ? maxX + 80 : 0;
      const y = selectedElements.length ? minY : 0;

      const mimeType = preview.match(/^data:(image\/\w+);/)?.[1] || "image/png";
      const fileId = crypto.randomUUID() as any;
      excalidrawAPI.addFiles([
        {
          id: fileId,
          mimeType: mimeType as any,
          dataURL: preview as any,
          created: Date.now(),
        },
      ]);

      const [imageElement] = convertToExcalidrawElements([
        { type: "image", fileId, x, y, width, height },
      ] as any);
      excalidrawAPI.updateScene({
        elements: [
          ...excalidrawAPI.getSceneElements(),
          ...[imageElement],
        ] as any,
        appState: { selectedElementIds: { [imageElement.id]: true } } as any,
      });
      setStatus("已插入画布，可继续手动编辑或再次让 AI 调整。");
    } catch (error: any) {
      setStatus(error.message);
    }
  };

  return (
    <div className="ai-panel">
      <div className="ai-panel__head">
        <span className="ai-panel__title">AI 美化手绘</span>
        <button className="ai-panel__close" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>

      <p className="ai-panel__hint">
        {selectedElements.length
          ? `已选择 ${selectedElements.length} 个图形。AI 会保留结构，重建视觉层级并输出可直接插入的图片。`
          : "请先选中要美化的手绘草图。"}
      </p>

      <textarea
        className="ai-panel__textarea"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
      />

      <div className="ai-panel__row" style={{ marginTop: 8 }}>
        <button
          className="ai-panel__button"
          onClick={handleGenerate}
          disabled={busy || !selectedElements.length}
        >
          {busy ? "生成中…" : "生成美化图"}
        </button>
        <button
          className="ai-panel__button ai-panel__button--ghost"
          onClick={handleInsert}
          disabled={!preview}
        >
          插入画布
        </button>
      </div>

      {preview && (
        <img className="ai-preview" src={preview} alt="AI 美化预览" />
      )}
      {status && <p className="ai-panel__status">{status}</p>}
    </div>
  );
};
