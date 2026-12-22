import type { AIMessage } from "./aiApi";

export interface CopilotSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: AIMessage[];
}

export const COPILOT_STORAGE_KEY = "excalidraw-ai-copilot-sessions-v1";

const makeId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const createCopilotSession = (): CopilotSession => {
  const now = Date.now();
  return {
    id: makeId(),
    title: "新会话",
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
};

const isValidSession = (value: any): value is CopilotSession =>
  value &&
  typeof value.id === "string" &&
  Array.isArray(value.messages) &&
  value.messages.every(
    (message: any) =>
      message &&
      (message.role === "user" ||
        message.role === "assistant" ||
        message.role === "system") &&
      typeof message.content === "string",
  );

export const loadCopilotSessions = (): CopilotSession[] => {
  try {
    const raw = window.localStorage.getItem(COPILOT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const sessions = parsed.filter(isValidSession);
        if (sessions.length) {
          return sessions;
        }
      }
    }
  } catch {
    // Fall back to a fresh session when storage is unavailable or corrupted.
  }
  return [createCopilotSession()];
};

export const saveCopilotSessions = (sessions: CopilotSession[]) => {
  try {
    window.localStorage.setItem(COPILOT_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore storage quota / privacy-mode failures.
  }
};

export const titleFromMessages = (
  messages: readonly AIMessage[],
  fallback = "新会话",
) => {
  const firstUser = messages.find((message) => message.role === "user");
  return firstUser
    ? firstUser.content.trim().slice(0, 24) || fallback
    : fallback;
};
