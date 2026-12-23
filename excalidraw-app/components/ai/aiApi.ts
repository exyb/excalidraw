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
  /** Live reasoning / thinking emitted by models that support it. */
  reasoning?: string;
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

export interface AIStreamEvent {
  type: "reasoning" | "content" | "operations" | "phase" | "done" | "error";
  delta?: string;
  phase?: "thinking" | "replying";
  operations?: AIEditOperation[];
  error?: { message?: string };
}

export interface StreamAIOptions {
  messages: AIMessage[];
  /** Omit (or pass null) for a plain copilot chat without diagram edits. */
  elements?: readonly Record<string, unknown>[] | null;
  onReasoning?: (fullReasoning: string) => void;
  onPhase?: (phase: "thinking" | "replying") => void;
  onDelta?: (fullText: string) => void;
  onOperations?: (operations: AIEditOperation[]) => void;
  signal?: AbortSignal;
}

const parseSSEFrames = async (
  body: ReadableStream<Uint8Array>,
  onEvent: (event: AIStreamEvent) => void,
) => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) {
      return;
    }
    const data = trimmed.slice(5).trim();
    if (!data) {
      return;
    }
    try {
      onEvent(JSON.parse(data) as AIStreamEvent);
    } catch {
      // Ignore malformed SSE frames rather than dropping the whole stream.
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      lines.forEach(handleLine);
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      handleLine(buffer);
    }
  } finally {
    reader.releaseLock();
  }
};

/**
 * Streams the assistant reply via SSE. With `elements` the backend also returns
 * diagram operations once the reply has been emitted; without them it is a
 * plain copilot conversation turn.
 */
export const streamAI = async ({
  messages,
  elements,
  onReasoning,
  onPhase,
  onDelta,
  onOperations,
  signal,
}: StreamAIOptions): Promise<{
  reply: string;
  reasoning: string;
  operations: AIEditOperation[];
}> => {
  const response = await fetch(`${AI_BASE}/v1/ai/edit-diagram/streaming`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ messages, elements: elements ?? null }),
    signal,
  });

  if (!response.ok) {
    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      throw new Error(text?.slice(0, 300) || `请求失败: ${response.status}`);
    }
    throw new Error(parsed?.error || `请求失败: ${response.status}`);
  }

  if (!response.body) {
    throw new Error("流式响应不可用");
  }

  let reply = "";
  let reasoning = "";
  let operations: AIEditOperation[] = [];
  let streamError: Error | null = null;

  await parseSSEFrames(response.body, (event) => {
    if (event.type === "reasoning" && event.delta) {
      reasoning += event.delta;
      onReasoning?.(reasoning);
    } else if (event.type === "phase" && event.phase) {
      onPhase?.(event.phase);
    } else if (event.type === "content" && event.delta) {
      reply += event.delta;
      onDelta?.(reply);
    } else if (event.type === "operations" && Array.isArray(event.operations)) {
      operations = event.operations;
      onOperations?.(operations);
    } else if (event.type === "error") {
      streamError = new Error(event.error?.message || "AI 请求失败");
    }
  });

  if (streamError) {
    throw streamError;
  }

  return { reply, reasoning, operations };
};
