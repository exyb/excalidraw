import { loadConfig } from "./config.mjs";
import { callChat, callEdit } from "./providers.mjs";

export const splitReply = (text, size = 80) =>
  String(text || "").match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) || [];

/**
 * Builds the SSE event sequence for the Copilot streaming endpoint.
 * With `elements` it emits the edit reply followed by diagram operations;
 * without them it is a plain chat reply.
 */
export async function buildAIStreamEvents({ messages, elements }) {
  const events = [];
  if (elements) {
    const result = await callEdit(messages, elements);
    for (const delta of splitReply(result?.reply)) {
      events.push({ type: "content", delta });
    }
    events.push({ type: "operations", operations: result?.operations || [] });
  } else {
    const reply = await callChat(messages);
    for (const delta of splitReply(reply)) {
      events.push({ type: "content", delta });
    }
  }
  events.push({ type: "done", finishReason: "stop" });
  return events;
}

/** Mock provider streams slowly enough for the typing effect to be visible. */
export const streamDelayMs = () =>
  loadConfig().provider === "mock" ? 16 : 0;
