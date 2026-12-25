import { useState } from "react";

import {
  Excalidraw,
  useExcalidrawAPI,
  useOnExcalidrawStateChange,
} from "@excalidraw/excalidraw";
import { vi } from "vitest";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  act,
  fireEvent,
  render,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  AI_DOCK_BASE_SIZE,
  AI_DOCK_DEFAULT_SIZE,
  getAIDockSize,
  setAIDockSize,
} from "../aiDockSettings";
import { AIDock } from "../components/ai/AIDock";
import { streamAI } from "../components/ai/aiApi";

vi.mock("../components/ai/aiApi", () => ({
  getAIConfig: vi.fn(),
  saveAIConfig: vi.fn(),
  testAIConfig: vi.fn(),
  editDiagram: vi.fn(),
  beautifySketch: vi.fn(),
  streamAI: vi.fn(),
}));

let api: ExcalidrawImperativeAPI | null = null;

const DockBridge = () => {
  const instance = useExcalidrawAPI();
  const [selectedElements, setSelectedElements] = useState<readonly any[]>([]);

  useOnExcalidrawStateChange(
    (appState) => appState.selectedElementIds,
    (selectedIds) => {
      if (!instance) {
        return;
      }
      const ids = selectedIds || {};
      setSelectedElements(
        instance
          .getSceneElements()
          .filter((element) => !element.isDeleted && ids[element.id]),
      );
    },
  );

  return instance ? (
    <AIDock excalidrawAPI={instance} selectedElements={selectedElements} />
  ) : null;
};

const TestApp = () => (
  <Excalidraw
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  >
    <DockBridge />
  </Excalidraw>
);

const sector = (label: string) =>
  document.querySelector<HTMLButtonElement>(
    `.ai-dock__sector[aria-label="${label}"]`,
  );
const core = () => document.querySelector<HTMLButtonElement>(".ai-dock__core");
const copilot = () => document.querySelector<HTMLElement>(".ai-copilot");
const iconButton = (label: string) =>
  document.querySelector<HTMLButtonElement>(
    `.ai-copilot__icon[aria-label="${label}"]`,
  );
const messages = () =>
  Array.from(document.querySelectorAll(".ai-copilot__message")).map(
    (node) => node.textContent || "",
  );

const selectRect = () => {
  const rect = API.createElement({
    type: "rectangle",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    backgroundColor: "transparent",
  });
  act(() => {
    api!.updateScene({
      elements: [rect],
      appState: { selectedElementIds: { [rect.id]: true } },
    });
  });
  return rect;
};

const mockStream = (reply: string) => {
  vi.mocked(streamAI).mockImplementation(async ({ onDelta }: any) => {
    onDelta?.(reply.slice(0, 3));
    await Promise.resolve();
    onDelta?.(reply);
    return {
      reply,
      reasoning: "",
      operations: [
        {
          type: "update",
          id: "rect-1",
          changes: { backgroundColor: "#a5d8ff" },
        },
      ],
    };
  });
};

describe("AIDock radial fan and Copilot chat", () => {
  beforeEach(() => {
    api = null;
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("renders three fan sectors around the central Copilot button", async () => {
    await render(<TestApp />);

    expect(sector("AI 设置")).not.toBeNull();
    expect(sector("AI 改图")).not.toBeNull();
    expect(sector("AI 美化")).not.toBeNull();
    expect(core()?.getAttribute("aria-label")).toBe("AI Copilot 对话");
    expect(copilot()).toBeNull();

    // Each sector has an accessible label shown as a tooltip on hover.
    expect(
      sector("AI 改图")?.querySelector(".ai-dock__sector-tip")?.textContent,
    ).toBe("AI 改图");
  });

  it("renders the compact default size and scales from the settings panel", async () => {
    await render(<TestApp />);
    const fanSlot = () =>
      document.querySelector<HTMLElement>(".ai-dock__fan-slot")!;
    const fan = () => document.querySelector<HTMLElement>(".ai-dock__fan")!;

    expect(getAIDockSize()).toBe(AI_DOCK_DEFAULT_SIZE);
    expect(fanSlot().style.width).toBe(`${AI_DOCK_DEFAULT_SIZE}px`);
    expect(fan().style.transform).toBe(
      `scale(${AI_DOCK_DEFAULT_SIZE / AI_DOCK_BASE_SIZE})`,
    );

    await act(async () => {
      fireEvent.click(sector("AI 设置")!);
    });
    const slider = document.querySelector<HTMLInputElement>(
      '.ai-panel input[type="range"]',
    )!;
    expect(slider.value).toBe(String(AI_DOCK_DEFAULT_SIZE));

    fireEvent.change(slider, { target: { value: "128" } });

    expect(getAIDockSize()).toBe(128);
    expect(fanSlot().style.width).toBe("128px");
    expect(fan().style.transform).toBe("scale(1)");
    expect(slider.value).toBe("128");

    act(() => setAIDockSize(80));
    expect(fanSlot().style.width).toBe("80px");
  });

  it("opens the Copilot chat and manages sessions via history", async () => {
    await render(<TestApp />);
    fireEvent.click(core()!);

    expect(copilot()).not.toBeNull();
    expect(iconButton("新增会话")).not.toBeNull();
    expect(iconButton("会话历史")).not.toBeNull();

    // Send a first chat message, then start a fresh session.
    fireEvent.change(document.querySelector(".ai-copilot__input")!, {
      target: { value: "聊聊这张图" },
    });
    mockStream("这是一张流程图。");
    fireEvent.click(document.querySelector(".ai-copilot__send")!);
    await waitFor(() => {
      expect(messages()).toEqual(["聊聊这张图", "这是一张流程图。"]);
    });

    fireEvent.click(iconButton("新增会话")!);
    expect(messages()).toEqual([]);

    // History lists both sessions, can switch back and delete.
    fireEvent.click(iconButton("会话历史")!);
    const items = () =>
      Array.from(document.querySelectorAll(".ai-copilot__history-item"));
    expect(items().length).toBe(2);
    expect(document.querySelector(".ai-copilot__title")?.textContent).toBe(
      "会话历史",
    );

    fireEvent.click(
      items()[1].querySelector<HTMLButtonElement>(
        ".ai-copilot__history-delete",
      )!,
    );
    expect(items().length).toBe(1);

    fireEvent.click(iconButton("返回聊天")!);
    expect(document.querySelector(".ai-copilot__input")).not.toBeNull();
  });

  it("activates Copilot with streamed reply when submitting from the inline bubble", async () => {
    await render(<TestApp />);
    selectRect();
    mockStream("已改成蓝色。");

    fireEvent.click(document.querySelector(".ai-bubble-trigger")!);
    fireEvent.change(document.querySelector(".ai-bubble__input")!, {
      target: { value: "改成蓝色" },
    });
    fireEvent.click(document.querySelector(".ai-bubble__send")!);

    await waitFor(() => {
      expect(copilot()).not.toBeNull();
      expect(messages()).toEqual(["改成蓝色", "已改成蓝色。"]);
    });
    expect(streamAI).toHaveBeenCalledWith(
      expect.objectContaining({ elements: expect.any(Array) }),
    );
  });

  it("activates Copilot with streamed reply when submitting from the dock edit panel", async () => {
    await render(<TestApp />);
    selectRect();
    mockStream("已放大图形。");

    fireEvent.click(sector("AI 改图")!);
    fireEvent.change(document.querySelector(".ai-panel__textarea")!, {
      target: { value: "放大两倍" },
    });
    fireEvent.click(
      Array.from(document.querySelectorAll(".ai-panel__button")).find(
        (button) => button.textContent === "应用修改",
      )!,
    );

    await waitFor(() => {
      expect(copilot()).not.toBeNull();
      expect(messages()).toEqual(["放大两倍", "已放大图形。"]);
    });
    expect(streamAI).toHaveBeenCalledWith(
      expect.objectContaining({ elements: expect.any(Array) }),
    );
  });

  it("streams live reasoning before the reply and lets it collapse", async () => {
    await render(<TestApp />);
    fireEvent.click(core()!);

    let emitReasoning: (text: string) => void = () => {};
    let emitPhase: (phase: "thinking" | "replying") => void = () => {};
    let emitDelta: (text: string) => void = () => {};
    let finish: () => void = () => {};
    vi.mocked(streamAI).mockImplementation(
      ({ onReasoning, onPhase, onDelta }: any) => {
        emitReasoning = onReasoning;
        emitPhase = onPhase;
        emitDelta = onDelta;
        return new Promise((resolve) => {
          finish = () =>
            resolve({ reply: "结论", reasoning: "逐步推理", operations: [] });
        });
      },
    );

    fireEvent.change(document.querySelector(".ai-copilot__input")!, {
      target: { value: "这个流程合理吗" },
    });
    fireEvent.click(document.querySelector(".ai-copilot__send")!);

    // Before the first token arrives, show an animated thinking placeholder.
    expect(document.querySelector(".ai-copilot__thinking-dots")).not.toBeNull();
    expect(document.querySelector(".ai-copilot__send")?.textContent).toBe(
      "思考中…",
    );

    await act(async () => {
      emitPhase("thinking");
      emitReasoning("先梳理");
    });
    expect(
      document.querySelector(".ai-copilot__reasoning-body")?.textContent,
    ).toContain("先梳理");
    expect(
      document.querySelector(".ai-copilot__reasoning-head")?.textContent,
    ).toContain("进行中");

    await act(async () => {
      emitPhase("replying");
      emitReasoning("先梳理节点");
      emitDelta("结论");
    });
    expect(
      document.querySelector(".ai-copilot__reasoning-head")?.textContent,
    ).toBe("思考过程▾");
    expect(
      document.querySelector(
        ".ai-copilot__message--assistant .ai-copilot__content",
      )?.textContent,
    ).toBe("结论");
    expect(document.querySelector(".ai-copilot__send")?.textContent).toBe(
      "回复中…",
    );

    await act(async () => {
      finish();
    });
    fireEvent.click(document.querySelector(".ai-copilot__reasoning-head")!);
    expect(document.querySelector(".ai-copilot__reasoning-body")).toBeNull();
  });
});
