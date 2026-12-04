import React, { useCallback, useEffect, useRef, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  createMcpScene,
  deleteMcpScene,
  getMcpScene,
  listMcpScenes,
  saveMcpScene,
} from "./aiApi";

import type { AISceneSummary } from "./aiApi";

const CURRENT_KEY = "excalidraw-ai-pages-current";
const UNTITLED = "Untitled";

export const PageSwitcher = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
}) => {
  const [pages, setPages] = useState<AISceneSummary[]>([]);
  const [current, setCurrent] = useState<string>("");
  const [docName, setDocName] = useState(
    () => excalidrawAPI.getName() || UNTITLED,
  );
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const switchLock = useRef(false);

  const captureCurrent = useCallback(async () => {
    if (!current || switchLock.current) {
      return;
    }
    const elements = excalidrawAPI.getSceneElements();
    const appState = excalidrawAPI.getAppState();
    try {
      await saveMcpScene(current, {
        type: "excalidraw",
        version: 2,
        source: "excalidraw-ai-pages",
        elements,
        appState: {
          viewBackgroundColor: appState.viewBackgroundColor,
          name: appState.name,
        },
        files: excalidrawAPI.getFiles() as any,
      });
    } catch (error: any) {
      console.warn("[pages] 自动保存失败", error);
    }
  }, [current, excalidrawAPI]);

  const loadPage = useCallback(
    async (name: string) => {
      const scene = await getMcpScene(name);
      const files = Object.values(scene.files || {}) as any[];
      if (files.length) {
        excalidrawAPI.addFiles(files);
      }
      excalidrawAPI.updateScene({
        elements: scene.elements as any,
        appState: {
          ...(scene.appState || {}),
          selectedElementIds: {},
        } as any,
      });
      excalidrawAPI.history.clear();
      setCurrent(name);
      setDocName(
        (scene.appState?.name as string) || excalidrawAPI.getName() || UNTITLED,
      );
      try {
        window.localStorage.setItem(CURRENT_KEY, name);
      } catch {
        // ignore storage failures
      }
    },
    [excalidrawAPI],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { scenes } = await listMcpScenes();
        if (cancelled) {
          return;
        }
        setPages(scenes);
        const remembered =
          (() => {
            try {
              return window.localStorage.getItem(CURRENT_KEY);
            } catch {
              return null;
            }
          })() || "";
        const initial =
          scenes.find((scene) => scene.name === remembered) || scenes[0];
        if (initial) {
          await loadPage(initial.name);
        } else {
          // 没有任何页面时，把画布现有内容作为第一个页面保存下来，避免丢失
          const existing = excalidrawAPI.getSceneElements();
          const created = await createMcpScene("默认页面");
          if (existing.length) {
            const appState = excalidrawAPI.getAppState();
            await saveMcpScene(created.name, {
              type: "excalidraw",
              version: 2,
              source: "excalidraw-ai-pages",
              elements: existing,
              appState: {
                viewBackgroundColor: appState.viewBackgroundColor,
                name: appState.name,
              },
              files: excalidrawAPI.getFiles() as any,
            });
          }
          const fresh = await listMcpScenes();
          if (cancelled) {
            return;
          }
          setPages(fresh.scenes);
          await loadPage(created.name);
        }
      } catch (error: any) {
        if (!cancelled) {
          setStatus(`页面服务不可用：${error.message}`);
        }
      }
    })();
    const beforeUnload = () => {
      void captureCurrent();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      cancelled = true;
      window.removeEventListener("beforeunload", beforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitch = async (name: string) => {
    setOpen(false);
    if (name === current) {
      return;
    }
    setStatus(`切换到 ${name}…`);
    switchLock.current = true;
    try {
      await captureCurrent();
      await loadPage(name);
      setStatus("");
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      switchLock.current = false;
    }
  };

  const handleCreate = async () => {
    const name = window.prompt("新页面名称", `页面 ${pages.length + 1}`);
    if (!name || !name.trim()) {
      return;
    }
    setOpen(false);
    setStatus(`新建页面 ${name.trim()}…`);
    switchLock.current = true;
    try {
      await captureCurrent();
      const created = await createMcpScene(name.trim());
      const { scenes } = await listMcpScenes();
      setPages(scenes);
      await loadPage(created.name);
      setStatus("");
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      switchLock.current = false;
    }
  };

  const handleDelete = async (name: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (pages.length <= 1) {
      setStatus("至少保留一个页面");
      return;
    }
    if (!window.confirm(`删除页面「${name}」？此操作不可恢复。`)) {
      return;
    }
    setStatus(`删除 ${name}…`);
    try {
      await deleteMcpScene(name);
      const { scenes } = await listMcpScenes();
      setPages(scenes);
      if (name === current && scenes[0]) {
        await loadPage(scenes[0].name);
      }
      setStatus("");
    } catch (error: any) {
      setStatus(error.message);
    }
  };

  return (
    <div className="ai-pages">
      <button
        className="ai-pages__crumb ai-pages__crumb--doc"
        title={docName}
        onClick={() => setStatus("文档名来自当前画布，修改请到文件菜单")}
      >
        {docName}
      </button>
      <span className="ai-pages__sep">/</span>
      <div className="ai-pages__menu">
        <button
          className="ai-pages__crumb ai-pages__crumb--page"
          onClick={() => setOpen((value) => !value)}
        >
          {current || "页面"}
          <span className="ai-pages__caret">▾</span>
        </button>
        {open && (
          <div className="ai-pages__dropdown">
            <div className="ai-pages__list">
              {pages.map((page) => (
                <button
                  key={page.name}
                  className={`ai-pages__item ${
                    page.name === current ? "ai-pages__item--active" : ""
                  }`}
                  onClick={() => void handleSwitch(page.name)}
                >
                  <span>{page.name}</span>
                  <span
                    className="ai-pages__delete"
                    role="button"
                    title="删除页面"
                    onClick={(event) => void handleDelete(page.name, event)}
                  >
                    ×
                  </span>
                </button>
              ))}
            </div>
            <button
              className="ai-pages__create"
              onClick={() => void handleCreate()}
            >
              <span>Create new page</span>
              <span className="ai-pages__plus">+</span>
            </button>
          </div>
        )}
      </div>
      {status && <span className="ai-pages__status">{status}</span>}
    </div>
  );
};
