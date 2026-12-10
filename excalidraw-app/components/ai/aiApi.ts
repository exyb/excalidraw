const AI_BASE = String(
  import.meta.env.VITE_APP_AI_BACKEND || "http://localhost:3016",
).replace(/\/+$/, "");

export type AIProvider =
  | "mock"
  | "openai"
  | "anthropic"
  | "gemini"
  | "grok"
  | "openrouter";

export interface AIProviderInfo {
  label: string;
  baseUrl: string;
  model: string;
  imageModel: string;
}

export interface AIConfig {
  provider: AIProvider;
  model: string;
  imageModel: string;
  baseUrl: string;
  hasKey: boolean;
  keyMasked: string;
  permissions: {
    aiEnabled: boolean;
    personalKeysAllowed: boolean;
    keyMode: "readonly" | "readwrite";
  };
  mcpEndpoint: string;
  providers: Record<AIProvider, AIProviderInfo>;
}

export interface AIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface AISceneSummary {
  name: string;
  path: string;
  modified: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${AI_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(text?.slice(0, 300) || `请求失败: ${response.status}`);
  }
  if (!response.ok) {
    throw new Error(parsed?.error || `请求失败: ${response.status}`);
  }
  return parsed as T;
}

export const getAIConfig = () => request<AIConfig>("/v1/ai/config");

export const saveAIConfig = (patch: Partial<AIConfig> & { apiKey?: string }) =>
  request<AIConfig>("/v1/ai/config", {
    method: "PUT",
    body: JSON.stringify(patch),
  });

export const testAIConfig = () =>
  request<{ ok: boolean; message: string }>("/v1/ai/config/test", {
    method: "POST",
    body: "{}",
  });

export const editDiagram = (
  messages: AIMessage[],
  elements: readonly Record<string, unknown>[],
) =>
  request<{ reply: string; operations: AIEditOperation[] }>(
    "/v1/ai/edit-diagram",
    {
      method: "POST",
      body: JSON.stringify({ messages, elements }),
    },
  );

export interface AIEditOperation {
  type: "update" | "delete" | "add";
  id?: string;
  changes?: Record<string, unknown>;
  element?: Record<string, unknown>;
}

export const beautifySketch = (image: string, prompt: string) =>
  request<{ image: string }>("/v1/ai/beautify", {
    method: "POST",
    body: JSON.stringify({ image, prompt }),
  });

export const listMcpScenes = () =>
  request<{ scenes: AISceneSummary[] }>("/v1/ai/mcp/scenes");

export const getMcpScene = (name: string) =>
  request<{
    type?: string;
    version?: number;
    elements: readonly any[];
    appState?: Record<string, unknown>;
    files?: Record<string, unknown>;
  }>(`/v1/ai/mcp/scenes/${encodeURIComponent(name)}`);

export interface AISceneData {
  type?: string;
  version?: number;
  source?: string;
  elements: readonly any[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
}

export const createMcpScene = (name: string) =>
  request<{ name: string; elements: number }>("/v1/ai/mcp/scenes", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const saveMcpScene = (name: string, scene: AISceneData) =>
  request<{ name: string; elements: number }>(
    `/v1/ai/mcp/scenes/${encodeURIComponent(name)}`,
    {
      method: "PUT",
      body: JSON.stringify(scene),
    },
  );

export const deleteMcpScene = (name: string) =>
  request<{ name: string; deleted: boolean }>(
    `/v1/ai/mcp/scenes/${encodeURIComponent(name)}`,
    { method: "DELETE" },
  );

export const renameMcpScene = (oldName: string, newName: string) =>
  request<{ name: string; renamed: boolean }>(
    `/v1/ai/mcp/scenes/${encodeURIComponent(oldName)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ name: newName }),
    },
  );
