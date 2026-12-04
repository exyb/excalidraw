import React, { useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  getAIConfig,
  getMcpScene,
  listMcpScenes,
  saveAIConfig,
  testAIConfig,
} from "./aiApi";

import type { AISceneSummary, AIConfig, AIProvider } from "./aiApi";

export const AISettingsPanel = ({
  excalidrawAPI,
  onClose,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onClose: () => void;
}) => {
  const [config, setConfig] = useState<AIConfig | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState("");
  const [scenes, setScenes] = useState<AISceneSummary[]>([]);

  const refresh = async () => {
    try {
      const [nextConfig, nextScenes] = await Promise.all([
        getAIConfig(),
        listMcpScenes(),
      ]);
      setConfig(nextConfig);
      setScenes(nextScenes.scenes);
    } catch (error: any) {
      setStatus(`连接 AI 服务失败：${error.message}`);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const changeProvider = (provider: AIProvider) => {
    if (!config) {
      return;
    }
    const preset = config.providers[provider];
    setConfig({
      ...config,
      provider,
      model: preset.model,
      imageModel: preset.imageModel,
      baseUrl: preset.baseUrl,
    });
  };

  const handleSave = async () => {
    if (!config) {
      return;
    }
    setStatus("保存中…");
    try {
      const next = await saveAIConfig({
        provider: config.provider,
        model: config.model,
        imageModel: config.imageModel,
        baseUrl: config.baseUrl,
        permissions: config.permissions,
        apiKey: config.permissions.personalKeysAllowed ? apiKey : "",
      });
      setConfig(next);
      setApiKey("");
      setStatus(
        next.permissions.aiEnabled
          ? "已保存，API Key 仅保存在本地服务端。"
          : "已保存；AI 已被禁用，生成与修改请求将被拒绝。",
      );
    } catch (error: any) {
      setStatus(error.message);
    }
  };

  const handleTest = async () => {
    setStatus("测试中…");
    try {
      const result = await testAIConfig();
      setStatus(
        result.ok
          ? `连接成功：${result.message}`
          : `连接失败：${result.message}`,
      );
    } catch (error: any) {
      setStatus(error.message);
    }
  };

  const handleLoadScene = async (name: string) => {
    setStatus(`载入 ${name}…`);
    try {
      const scene = await getMcpScene(name);
      const files = Object.values(scene.files || {}) as any[];
      if (files.length) {
        excalidrawAPI.addFiles(files);
      }
      excalidrawAPI.updateScene({
        elements: scene.elements as any,
        appState: { ...(scene.appState || {}), selectedElementIds: {} } as any,
      });
      setStatus(`已载入 ${name}`);
    } catch (error: any) {
      setStatus(error.message);
    }
  };

  const copyMcpConfig = async () => {
    if (!config) {
      return;
    }
    const snippet = JSON.stringify(
      { mcpServers: { excalidraw: { url: config.mcpEndpoint } } },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(snippet);
      setStatus("MCP 配置已复制。");
    } catch {
      setStatus(`MCP 配置：${snippet}`);
    }
  };

  if (!config) {
    return (
      <div className="ai-panel">
        <div className="ai-panel__head">
          <span className="ai-panel__title">AI 设置</span>
          <button
            className="ai-panel__close"
            onClick={onClose}
            aria-label="关闭"
          >
            ×
          </button>
        </div>
        <p className="ai-panel__hint">正在连接本地 AI 服务…</p>
        <p className="ai-panel__hint">{status}</p>
      </div>
    );
  }

  return (
    <div className="ai-panel">
      <div className="ai-panel__head">
        <span className="ai-panel__title">AI 设置 · Provider / Model</span>
        <button className="ai-panel__close" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">Provider</label>
        <select
          className="ai-panel__select"
          value={config.provider}
          onChange={(event) => changeProvider(event.target.value as AIProvider)}
        >
          {Object.entries(config.providers).map(([key, info]) => (
            <option key={key} value={key}>
              {info.label}
            </option>
          ))}
        </select>
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">文本模型</label>
        <input
          className="ai-panel__input"
          value={config.model}
          onChange={(event) =>
            setConfig({ ...config, model: event.target.value })
          }
        />
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">图片模型</label>
        <input
          className="ai-panel__input"
          value={config.imageModel}
          onChange={(event) =>
            setConfig({ ...config, imageModel: event.target.value })
          }
        />
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">Base URL</label>
        <input
          className="ai-panel__input"
          value={config.baseUrl}
          onChange={(event) =>
            setConfig({ ...config, baseUrl: event.target.value })
          }
        />
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">API Key</label>
        <input
          className="ai-panel__input"
          type="password"
          placeholder={
            config.permissions.personalKeysAllowed
              ? config.hasKey
                ? `已配置 ${config.keyMasked}`
                : "留空则不更新"
              : "个人 Key 已被管理员禁用"
          }
          value={apiKey}
          disabled={!config.permissions.personalKeysAllowed}
          onChange={(event) => setApiKey(event.target.value)}
        />
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">启用 AI</label>
        <input
          type="checkbox"
          checked={config.permissions.aiEnabled}
          onChange={(event) =>
            setConfig({
              ...config,
              permissions: {
                ...config.permissions,
                aiEnabled: event.target.checked,
              },
            })
          }
        />
        <span className="ai-panel__hint" style={{ margin: 0 }}>
          关闭后所有生成与修改请求将被拒绝
        </span>
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">Key 权限</label>
        <select
          className="ai-panel__select"
          value={config.permissions.keyMode}
          onChange={(event) =>
            setConfig({
              ...config,
              permissions: {
                ...config.permissions,
                keyMode: event.target.value as "readonly" | "readwrite",
              },
            })
          }
        >
          <option value="readwrite">读写（可修改画布）</option>
          <option value="readonly">只读（仅生成/查看）</option>
        </select>
      </div>

      <div className="ai-panel__row">
        <label className="ai-panel__label">个人 Key</label>
        <input
          type="checkbox"
          checked={config.permissions.personalKeysAllowed}
          onChange={(event) =>
            setConfig({
              ...config,
              permissions: {
                ...config.permissions,
                personalKeysAllowed: event.target.checked,
              },
            })
          }
        />
        <span className="ai-panel__hint" style={{ margin: 0 }}>
          允许成员使用自己的 Provider Key
        </span>
      </div>

      <div className="ai-panel__row">
        <button className="ai-panel__button" onClick={handleSave}>
          保存配置
        </button>
        <button
          className="ai-panel__button ai-panel__button--ghost"
          onClick={handleTest}
        >
          测试连接
        </button>
      </div>

      <div className="ai-scenes">
        <div className="ai-panel__title">内置 MCP</div>
        <p className="ai-panel__hint">{config.mcpEndpoint}</p>
        <div className="ai-panel__row">
          <button
            className="ai-panel__button ai-panel__button--ghost"
            onClick={copyMcpConfig}
          >
            复制 MCP 配置
          </button>
        </div>
        {scenes.length > 0 && (
          <>
            <p className="ai-panel__hint">MCP 生成的场景：</p>
            {scenes.map((scene) => (
              <div className="ai-scene" key={scene.name}>
                <span>{scene.name}</span>
                <button
                  className="ai-panel__button ai-panel__button--ghost"
                  onClick={() => handleLoadScene(scene.name)}
                >
                  载入
                </button>
              </div>
            ))}
          </>
        )}
      </div>

      <p className="ai-panel__hint">
        Mock 模式无需密钥即可体验；选择 OpenAI / Anthropic / Gemini / Grok /
        OpenRouter 后填写自己的 Key 即走真实模型。
      </p>
      {status && <p className="ai-panel__status">{status}</p>}
    </div>
  );
};
