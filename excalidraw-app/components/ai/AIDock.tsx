import React, { useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { getAIDockSize, subscribeAIDockSettings } from "../../aiDockSettings";

import { AICopilotChat } from "./AICopilotChat";
import { AIDockFan } from "./AIDockFan";
import { AIBeautifyPanel } from "./AIBeautifyPanel";
import { AIEditPanel } from "./AIEditPanel";
import { AISettingsPanel } from "./AISettingsPanel";
import { streamAI } from "./aiApi";
import { runEditStream } from "./aiEdit";
import {
  createCopilotSession,
  loadCopilotSessions,
  saveCopilotSessions,
  titleFromMessages,
} from "./copilotSessions";
import { InlineEditBubble } from "./InlineEditBubble";

import type { CopilotView } from "./AICopilotChat";
import type { FanPanel } from "./AIDockFan";
import type { AIMessage } from "./aiApi";

export const AIDock = ({
  excalidrawAPI,
  selectedElements,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  selectedElements: readonly any[];
}) => {
  const [panel, setPanel] = useState<FanPanel | null>(null);
  const [dockSize, setDockSize] = useState(getAIDockSize);
  const [copilotView, setCopilotView] = useState<CopilotView>("chat");
  const [sessions, setSessions] = useState(loadCopilotSessions);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"" | "thinking" | "replying">("");
  const [status, setStatus] = useState("");

  const activeSession =
    sessions.find((session) => session.id === activeId) || sessions[0];

  useEffect(() => {
    saveCopilotSessions(sessions);
  }, [sessions]);

  useEffect(
    () => subscribeAIDockSettings(() => setDockSize(getAIDockSize())),
    [],
  );

  const toggle = (next: FanPanel) => {
    if (next === "copilot" && panel !== "copilot") {
      setCopilotView("chat");
    }
    setPanel((current) => (current === next ? null : next));
  };

  const updateSession = (
    id: string,
    updater: (session: typeof sessions[number]) => typeof sessions[number],
  ) =>
    setSessions((prev) =>
      prev.map((session) =>
        session.id === id
          ? { ...updater(session), updatedAt: Date.now() }
          : session,
      ),
    );

  const appendMessage = (sessionId: string, message: AIMessage) =>
    updateSession(sessionId, (session) => ({
      ...session,
      title:
        session.messages.length === 0 && message.role === "user"
          ? titleFromMessages([message])
          : session.title,
      messages: [...session.messages, message],
    }));

  const patchStreamMessage = (
    sessionId: string,
    patch: Partial<Pick<AIMessage, "content" | "reasoning">>,
  ) =>
    updateSession(sessionId, (session) => {
      const messages = [...session.messages];
      if (
        messages.length &&
        messages[messages.length - 1].role === "assistant"
      ) {
        messages[messages.length - 1] = {
          ...messages[messages.length - 1],
          ...patch,
        };
      } else {
        messages.push({ role: "assistant", content: "", ...patch });
      }
      return { ...session, messages };
    });

  /**
   * Single entry point for every AI edit / chat submission. With `editElements`
   * it streams the reply and applies diagram operations; without them it is a
   * plain copilot conversation turn. Both activate the Copilot chat panel.
   */
  const submitPrompt = async (text: string, editElements?: readonly any[]) => {
    const trimmed = text.trim();
    if (!trimmed || busy || !activeSession) {
      return;
    }

    const sessionId = activeSession.id;
    const requestMessages: AIMessage[] = [
      ...activeSession.messages.slice(-3).map(({ role, content }) => ({
        role,
        content,
      })),
      { role: "user", content: trimmed },
    ];

    setPanel("copilot");
    setCopilotView("chat");
    setBusy(true);
    setPhase("thinking");
    setStatus(editElements ? "AI 正在修改…" : "AI 正在回复…");
    appendMessage(sessionId, { role: "user", content: trimmed });

    const live = {
      onReasoning: (fullReasoning: string) =>
        patchStreamMessage(sessionId, { reasoning: fullReasoning }),
      onPhase: (next: "thinking" | "replying") => setPhase(next),
      onDelta: (fullText: string) =>
        patchStreamMessage(sessionId, { content: fullText }),
    };

    try {
      const outcome = editElements
        ? await runEditStream(
            excalidrawAPI,
            editElements,
            requestMessages,
            live.onDelta,
            { onReasoning: live.onReasoning, onPhase: live.onPhase },
          )
        : await (async () => {
            const { reply } = await streamAI({
              messages: requestMessages,
              elements: null,
              ...live,
            });
            return { reply, count: 0 };
          })();

      patchStreamMessage(sessionId, { content: outcome.reply });
      setStatus(outcome.count ? `已应用 ${outcome.count} 项修改。` : "");
    } catch (error: any) {
      updateSession(sessionId, (session) => {
        const messages = [...session.messages];
        const last = messages[messages.length - 1];
        if (last?.role === "assistant" && !last.content && !last.reasoning) {
          messages.pop();
        }
        return { ...session, messages };
      });
      setStatus(error?.message || "AI 请求失败");
    } finally {
      setBusy(false);
      setPhase("");
    }
  };

  const handleNewSession = () => {
    const session = createCopilotSession();
    setSessions((prev) => [session, ...prev]);
    setActiveId(session.id);
    setCopilotView("chat");
    setStatus("");
  };

  const handleSelectSession = (id: string) => {
    setActiveId(id);
    setCopilotView("chat");
    setStatus("");
  };

  const handleDeleteSession = (id: string) => {
    const remaining = sessions.filter((session) => session.id !== id);
    if (!remaining.length) {
      const fresh = createCopilotSession();
      setSessions([fresh]);
      setActiveId(fresh.id);
    } else {
      setSessions(remaining);
      if (id === activeId) {
        setActiveId(remaining[0].id);
      }
    }
    setStatus("");
  };

  return (
    <>
      {/* The full panel supersedes the inline bubble while it is open. */}
      {!panel && (
        <InlineEditBubble
          excalidrawAPI={excalidrawAPI}
          onExpand={() => setPanel("edit")}
          onSubmitEdit={submitPrompt}
        />
      )}

      <div className="ai-dock">
        {panel === "settings" && (
          <AISettingsPanel dockSize={dockSize} onClose={() => setPanel(null)} />
        )}
        {panel === "edit" && (
          <AIEditPanel
            selectedElements={selectedElements}
            onSubmitEdit={submitPrompt}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "beautify" && (
          <AIBeautifyPanel
            excalidrawAPI={excalidrawAPI}
            selectedElements={selectedElements}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "copilot" && activeSession && (
          <AICopilotChat
            sessions={sessions}
            activeSession={activeSession}
            view={copilotView}
            busy={busy}
            phase={phase}
            status={status}
            onSubmit={(text) => submitPrompt(text)}
            onNewSession={handleNewSession}
            onShowHistory={() => setCopilotView("history")}
            onBackToChat={() => setCopilotView("chat")}
            onSelectSession={handleSelectSession}
            onDeleteSession={handleDeleteSession}
            onClose={() => setPanel(null)}
          />
        )}

        <AIDockFan activePanel={panel} onToggle={toggle} size={dockSize} />
      </div>
    </>
  );
};
