import React, { useCallback, useEffect, useRef, useState } from "react";

import { useOnExcalidrawStateChange } from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  AI_CURRENT_PAGE_KEY,
  activateDocumentSession,
  isDocumentSessionActive,
  onDocumentSessionChange,
} from "../../documentSession";

import {
  createMcpScene,
  deleteMcpScene,
  getMcpScene,
  listMcpScenes,
  renameMcpScene,
  saveMcpScene,
} from "./aiApi";

import type { AISceneSummary } from "./aiApi";

const CURRENT_KEY = AI_CURRENT_PAGE_KEY;
const UNTITLED = "Untitled";
const STATUS_TIMEOUT_MS = 5000;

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

  // 下拉里的内联重命名：renameTarget 为正在编辑的页面原名
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameCommitLock = useRef(false);

  useEffect(() => {
    if (!renameTarget) {
      return;
    }
    renameInputRef.current?.focus();
    renameInputRef.current?.select();
  }, [renameTarget]);

  // 画布名可能在别处被修改（例如导出对话框里的「文件名」），面包屑要跟着变
  useOnExcalidrawStateChange(
    (appState) => appState.name,
    () => {
      setDocName(excalidrawAPI.getName() || UNTITLED);
    },
  );

  // 状态提示只作短暂反馈，到点自动消失，避免一直盖在工具栏上
  useEffect(() => {
    if (!status) {
      return;
    }
    const timer = setTimeout(() => setStatus(""), STATUS_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status]);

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
      // Loading a page is an explicit signal that this tab is now working on
      // a document (used to distinguish it from a cold-start scratch file).
      activateDocumentSession();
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
    let unsubscribeReady: (() => void) | null = null;

    // PageSwitcher mounts as soon as the imperative API exists, which is
    // before Excalidraw applies `initialData`. Restoring a page at that point
    // gets overwritten by the initial scene and leaves the breadcrumbs
    // describing a document that was never actually loaded.
    const waitForSceneReady = () =>
      new Promise<void>((resolve) => {
        if (!excalidrawAPI.getAppState().isLoading) {
          resolve();
          return;
        }
        unsubscribeReady = excalidrawAPI.onChange((_elements, appState) => {
          if (!appState.isLoading) {
            unsubscribeReady?.();
            unsubscribeReady = null;
            resolve();
          }
        });
      });

    (async () => {
      try {
        await waitForSceneReady();
        if (cancelled) {
          return;
        }
        // Refresh from the API after initialization so a cold scratch canvas
        // never keeps a stale name from the previous document.
        setDocName(excalidrawAPI.getName() || UNTITLED);
        const { scenes } = await listMcpScenes();
        if (cancelled) {
          return;
        }
        setPages(scenes);

        // A cold launch must stay on the scratch document: only list the
        // available pages, never load one over the blank canvas.
        if (!isDocumentSessionActive()) {
          return;
        }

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
      unsubscribeReady?.();
      window.removeEventListener("beforeunload", beforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing a file drops the user back on a scratch document. Forget the
  // current page association and reset the breadcrumbs/dropdown accordingly.
  useEffect(
    () =>
      onDocumentSessionChange(() => {
        if (!isDocumentSessionActive()) {
          setCurrent("");
          setDocName(UNTITLED);
          setOpen(false);
          setRenameTarget(null);
          switchLock.current = false;
        }
      }),
    [],
  );

  const handleSwitch = async (
    name: string,
    keepOpen = false,
  ): Promise<boolean> => {
    if (!keepOpen) {
      setOpen(false);
    }
    if (name === current) {
      return true;
    }
    setStatus(`切换到 ${name}…`);
    switchLock.current = true;
    try {
      await captureCurrent();
      await loadPage(name);
      setStatus("");
      return true;
    } catch (error: any) {
      setStatus(error.message);
      return false;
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

  const handlePageClick = async (name: string) => {
    // 点击页面时先切过去（会先把当前画布内容保存下来），再进入重命名输入框
    if (name !== current && !(await handleSwitch(name, true))) {
      return;
    }
    renameCommitLock.current = false;
    setRenameValue(name);
    setRenameTarget(name);
  };

  const commitRename = async () => {
    if (renameCommitLock.current || !renameTarget) {
      return;
    }
    const from = renameTarget;
    const to = renameValue.trim();
    renameCommitLock.current = true;
    setRenameTarget(null);
    if (!to || to === from) {
      renameCommitLock.current = false;
      return;
    }
    setStatus(`重命名 ${from} → ${to}…`);
    switchLock.current = true;
    try {
      const result = await renameMcpScene(from, to);
      const nextName = result.name || to;
      const { scenes } = await listMcpScenes();
      setPages(scenes);
      if (from === current) {
        setCurrent(nextName);
        try {
          window.localStorage.setItem(CURRENT_KEY, nextName);
        } catch {
          // ignore storage failures
        }
      }
      setOpen(false);
      setStatus("");
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      switchLock.current = false;
      renameCommitLock.current = false;
    }
  };

  const cancelRename = () => {
    renameCommitLock.current = true;
    setRenameTarget(null);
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
              {pages.map((page) =>
                renameTarget === page.name ? (
                  <div
                    key={page.name}
                    className="ai-pages__item ai-pages__item--editing"
                  >
                    <input
                      ref={renameInputRef}
                      className="ai-pages__rename"
                      value={renameValue}
                      aria-label="页面名称"
                      onChange={(event) => setRenameValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void commitRename();
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          cancelRename();
                        }
                      }}
                      onBlur={() => void commitRename()}
                    />
                    <span
                      className="ai-pages__delete ai-pages__delete--placeholder"
                      aria-hidden="true"
                    >
                      ×
                    </span>
                  </div>
                ) : (
                  <button
                    key={page.name}
                    className={`ai-pages__item ${
                      page.name === current ? "ai-pages__item--active" : ""
                    }`}
                    title="点击重命名页面"
                    onClick={() => void handlePageClick(page.name)}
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
                ),
              )}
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
