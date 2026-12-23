import React, { useEffect, useRef, useState } from "react";

import {
  chevronLeftIcon,
  historyIcon,
  PlusIcon,
  TrashIcon,
} from "@excalidraw/excalidraw/components/icons";

import type { CopilotSession } from "./copilotSessions";

export type CopilotView = "chat" | "history";

const formatTime = (timestamp: number) => {
  try {
    return new Date(timestamp).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

export const AICopilotChat = ({
  sessions,
  activeSession,
  view,
  busy,
  phase,
  status,
  onSubmit,
  onNewSession,
  onShowHistory,
  onBackToChat,
  onSelectSession,
  onDeleteSession,
  onClose,
}: {
  sessions: readonly CopilotSession[];
  activeSession: CopilotSession;
  view: CopilotView;
  busy: boolean;
  phase: "" | "thinking" | "replying";
  status: string;
  onSubmit: (text: string) => void;
  onNewSession: () => void;
  onShowHistory: () => void;
  onBackToChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState("");
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (view === "chat") {
      bottomRef.current?.scrollIntoView?.({ block: "end" });
    }
  }, [activeSession.messages, view, busy]);

  const send = () => {
    const text = draft.trim();
    if (!text || busy) {
      return;
    }
    setDraft("");
    onSubmit(text);
  };

  const messages = activeSession.messages;

  return (
    <div className="ai-copilot" role="dialog" aria-label="AI Copilot">
      <div className="ai-copilot__head">
        {view === "history" ? (
          <button
            type="button"
            className="ai-copilot__icon"
            aria-label="返回聊天"
            title="返回聊天"
            onClick={onBackToChat}
          >
            {chevronLeftIcon}
          </button>
        ) : null}
        <span className="ai-copilot__title">
          {view === "history" ? "会话历史" : "AI Copilot"}
        </span>
        {view === "chat" ? (
          <div className="ai-copilot__head-actions">
            <button
              type="button"
              className="ai-copilot__icon"
              aria-label="新增会话"
              title="新增会话"
              onClick={onNewSession}
            >
              {PlusIcon}
            </button>
            <button
              type="button"
              className="ai-copilot__icon"
              aria-label="会话历史"
              title="会话历史"
              onClick={onShowHistory}
            >
              {historyIcon}
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="ai-copilot__close"
          aria-label="关闭"
          title="关闭"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      {view === "chat" ? (
        <>
          <div className="ai-copilot__messages">
            {messages.length === 0 && !busy ? (
              <div className="ai-copilot__empty">
                和 AI 聊聊画布，或用「AI 改图」直接修改选中的图形。
              </div>
            ) : null}
            {messages.map((message, index) => {
              const streamingThis =
                busy &&
                index === messages.length - 1 &&
                message.role === "assistant";
              const reasoning =
                message.role === "assistant" ? message.reasoning : undefined;
              const isCollapsed = collapsed[index] ?? false;
              return (
                <div
                  key={`${index}-${message.role}`}
                  className={`ai-copilot__message ai-copilot__message--${message.role}`}
                >
                  {reasoning ? (
                    <div className="ai-copilot__reasoning">
                      <button
                        type="button"
                        className="ai-copilot__reasoning-head"
                        aria-expanded={!isCollapsed}
                        onClick={() =>
                          setCollapsed((prev) => ({
                            ...prev,
                            [index]: !isCollapsed,
                          }))
                        }
                      >
                        <span>
                          思考过程
                          {streamingThis && phase === "thinking"
                            ? " · 进行中"
                            : ""}
                        </span>
                        <span aria-hidden="true">
                          {isCollapsed ? "▸" : "▾"}
                        </span>
                      </button>
                      {!isCollapsed ? (
                        <div className="ai-copilot__reasoning-body">
                          {reasoning}
                          {streamingThis && phase === "thinking" ? (
                            <span
                              className="ai-copilot__thinking-dots"
                              aria-hidden="true"
                            >
                              <i />
                              <i />
                              <i />
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {message.content ? (
                    <span className="ai-copilot__content">
                      {message.content}
                    </span>
                  ) : null}
                  {streamingThis && phase === "replying" ? (
                    <span className="ai-copilot__cursor" aria-hidden="true" />
                  ) : null}
                </div>
              );
            })}
            {busy &&
            (messages.length === 0 ||
              messages[messages.length - 1].role !== "assistant" ||
              (!messages[messages.length - 1].content &&
                !messages[messages.length - 1].reasoning)) ? (
              <div className="ai-copilot__message ai-copilot__message--assistant">
                思考中
                <span className="ai-copilot__thinking-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            ) : null}
            <div ref={bottomRef} />
          </div>

          <div className="ai-copilot__composer">
            {status ? <div className="ai-copilot__status">{status}</div> : null}
            <textarea
              className="ai-copilot__input"
              aria-label="输入消息"
              placeholder="继续和 AI 对话…"
              rows={2}
              value={draft}
              disabled={busy}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
                // Keep canvas shortcuts from firing while typing.
                event.stopPropagation();
              }}
            />
            <div className="ai-copilot__composer-row">
              <span className="ai-copilot__hint">
                Enter 发送 · Shift+Enter 换行
              </span>
              <button
                type="button"
                className="ai-copilot__send"
                aria-label="发送"
                onClick={send}
                disabled={busy || !draft.trim()}
              >
                {busy ? (phase === "replying" ? "回复中…" : "思考中…") : "发送"}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="ai-copilot__history">
          {sessions.length === 0 ? (
            <div className="ai-copilot__empty">暂无会话</div>
          ) : null}
          {sessions.map((session) => (
            <div
              key={session.id}
              className={`ai-copilot__history-item ${
                session.id === activeSession.id
                  ? "ai-copilot__history-item--active"
                  : ""
              }`}
              role="button"
              tabIndex={0}
              onClick={() => onSelectSession(session.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectSession(session.id);
                }
              }}
            >
              <div className="ai-copilot__history-info">
                <div className="ai-copilot__history-title">{session.title}</div>
                <div className="ai-copilot__history-meta">
                  {formatTime(session.updatedAt)} · {session.messages.length}{" "}
                  条消息
                </div>
              </div>
              <button
                type="button"
                className="ai-copilot__history-delete"
                aria-label={`删除会话：${session.title}`}
                title="删除会话"
                onClick={(event) => {
                  event.stopPropagation();
                  onDeleteSession(session.id);
                }}
              >
                {TrashIcon}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
