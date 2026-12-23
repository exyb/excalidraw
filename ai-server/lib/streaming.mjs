import { loadConfig } from "./config.mjs";
import { mockEdit } from "./mock.mjs";
import { normalizeMessages, streamText } from "./providers.mjs";

export const splitReply = (text, size = 80) =>
  String(text || "").match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) || [];

const CHAT_SYSTEM =
  "You are a helpful Excalidraw AI copilot. Reply concisely in the user's language and help them reason about or improve their diagram.";
const EDIT_SYSTEM =
  'Return strict JSON: {"reply":"...","operations":[{"type":"update","id":"...","changes":{}}]}. No prose.';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Streams Copilot SSE events as the upstream model produces them.
 * `reasoning` deltas carry the model's live thinking, `content` deltas carry
 * the answer, and `phase` marks the transition from thinking to replying.
 *
 * In edit mode the model emits a JSON envelope, so its reasoning is forwarded
 * live while raw JSON is buffered until complete; the parsed `reply` is then
 * streamed in small chunks followed by the diagram `operations`.
 */
export async function emitAIStreamEvents({ messages, elements, emit }) {
  const send = typeof emit === "function" ? emit : () => {};
  const normalized = normalizeMessages(messages);

  if (elements) {
    send({ type: "phase", phase: "thinking" });
    const fallback = () =>
      mockEdit(
        Array.isArray(messages) ? messages.at(-1)?.content : messages,
        elements,
      );
    let raw = "";
    try {
      raw = await streamText(
        [
          { role: "system", content: EDIT_SYSTEM },
          ...normalized,
          {
            role: "user",
            content: `Current scene elements:\n${JSON.stringify(elements)}`,
          },
        ],
        {
          onReasoning: (delta) => send({ type: "reasoning", delta }),
          onContent: (delta) => {
            raw += delta;
          },
        },
      );
    } catch (error) {
      console.warn("[ai-server] edit stream fallback:", error.message);
      raw = "";
    }

    let result;
    try {
      result = JSON.parse(raw.replace(/```json|```/g, "").trim());
    } catch {
      result = fallback();
    }

    send({ type: "phase", phase: "replying" });
    for (const delta of splitReply(result?.reply || "", 14)) {
      send({ type: "content", delta });
      await sleep(8);
    }
    send({ type: "operations", operations: result?.operations || [] });
    send({ type: "done", finishReason: "stop" });
    return;
  }

  send({ type: "phase", phase: "thinking" });
  let replying = false;
  try {
    await streamText(
      [{ role: "system", content: CHAT_SYSTEM }, ...normalized],
      {
        onReasoning: (delta) => send({ type: "reasoning", delta }),
        onContent: (delta) => {
          if (!replying) {
            replying = true;
            send({ type: "phase", phase: "replying" });
          }
          send({ type: "content", delta });
        },
      },
    );
  } catch (error) {
    console.warn("[ai-server] chat stream error:", error.message);
    send({ type: "error", error: { message: error.message } });
  }
  send({ type: "done", finishReason: "stop" });
}

/** Collects the full event sequence (used by tests and non-streaming callers). */
export async function buildAIStreamEvents({ messages, elements }) {
  const events = [];
  await emitAIStreamEvents({
    messages,
    elements,
    emit: (event) => events.push(event),
  });
  return events;
}

/** Mock provider streams slowly enough for the typing effect to be visible. */
export const streamDelayMs = () => (loadConfig().provider === "mock" ? 16 : 0);
