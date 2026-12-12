import { Excalidraw, useExcalidrawAPI } from "@excalidraw/excalidraw";
import {
  render as renderWithoutWait,
  waitFor as waitForWithoutLoadCheck,
} from "@testing-library/react";
import { vi } from "vitest";

import {
  act,
  fireEvent,
  render,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { PageSwitcher } from "../components/ai/PageSwitcher";
import { getMcpScene, renameMcpScene } from "../components/ai/aiApi";
import {
  activateDocumentSession,
  AI_CURRENT_PAGE_KEY,
} from "../documentSession";

// The page switcher lists scenes on a local AI server; stub the transport so
// the component only needs something to resolve.
vi.mock("../components/ai/aiApi", () => ({
  createMcpScene: vi.fn(),
  deleteMcpScene: vi.fn(),
  getMcpScene: vi.fn(async () => ({
    elements: [],
    appState: { viewBackgroundColor: "#ffffff" },
    files: {},
  })),
  listMcpScenes: vi.fn(async () => ({
    scenes: [{ name: "默认页面", path: "default.excalidraw", modified: 0 }],
  })),
  renameMcpScene: vi.fn(async () => ({ name: "新页面", renamed: true })),
  saveMcpScene: vi.fn(),
}));

let api: ExcalidrawImperativeAPI | null = null;

// must live inside the <Excalidraw> tree to see the API from context
const PageSwitcherBridge = () => {
  const instance = useExcalidrawAPI();

  return instance ? <PageSwitcher excalidrawAPI={instance} /> : null;
};

const TestApp = ({
  initialData,
}: {
  initialData?: Promise<any> | (() => Promise<any>);
}) => (
  <Excalidraw
    initialData={initialData}
    onExcalidrawAPI={(next) => {
      api = next;
    }}
  >
    <PageSwitcherBridge />
  </Excalidraw>
);

const docCrumb = () =>
  document.querySelector<HTMLButtonElement>(".ai-pages__crumb--doc");
const pageCrumb = () =>
  document.querySelector<HTMLButtonElement>(".ai-pages__crumb--page");
const status = () => document.querySelector<HTMLElement>(".ai-pages__status");

describe("Test PageSwitcher", () => {
  beforeEach(() => {
    api = null;
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.removeItem(AI_CURRENT_PAGE_KEY);
  });

  // Most tests exercise an already-open document, which is what the session
  // flag stands for. A cold start is covered separately below.
  const renderWithActiveDocument = async () => {
    activateDocumentSession();
    await render(<TestApp />);
    await waitFor(() => expect(pageCrumb()?.textContent).toContain("默认页面"));
  };

  it("stays on a scratch document on a cold start", async () => {
    await render(<TestApp />);

    await waitFor(() => expect(pageCrumb()?.textContent).toContain("页面"));
    expect(pageCrumb()?.textContent).not.toContain("默认页面");
    expect(getMcpScene).not.toHaveBeenCalled();
  });

  it("keeps the document name in sync with the canvas", async () => {
    await renderWithActiveDocument();

    expect(docCrumb()?.textContent).not.toBe("我的设计图");

    act(() => {
      api!.updateScene({ appState: { name: "我的设计图" } });
    });

    await waitFor(() => expect(docCrumb()?.textContent).toBe("我的设计图"));
  });

  it("dismisses the document name hint on its own", async () => {
    await renderWithActiveDocument();
    vi.useFakeTimers();

    try {
      fireEvent.click(docCrumb()!);
      expect(status()?.textContent).toBe(
        "文档名来自当前画布，修改请到文件菜单",
      );

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(status()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns a clicked page into an inline rename input and saves on Enter", async () => {
    await renderWithActiveDocument();

    fireEvent.click(pageCrumb()!);
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(".ai-pages__item")!,
    );

    const input = await waitFor(() => {
      const found =
        document.querySelector<HTMLInputElement>(".ai-pages__rename");
      expect(found).not.toBeNull();
      return found!;
    });
    expect(input.value).toBe("默认页面");

    fireEvent.change(input, { target: { value: "新页面" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() =>
      expect(renameMcpScene).toHaveBeenCalledWith("默认页面", "新页面"),
    );
    await waitFor(() => expect(pageCrumb()?.textContent).toContain("新页面"));
  });

  it("cancels an inline rename on Escape", async () => {
    await renderWithActiveDocument();

    fireEvent.click(pageCrumb()!);
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(".ai-pages__item")!,
    );

    const input = await waitFor(
      () => document.querySelector<HTMLInputElement>(".ai-pages__rename")!,
    );
    fireEvent.change(input, { target: { value: "不该保存" } });
    fireEvent.keyDown(input, { key: "Escape" });

    await waitFor(() =>
      expect(document.querySelector(".ai-pages__rename")).toBeNull(),
    );
    expect(renameMcpScene).not.toHaveBeenCalled();
  });

  it("waits for the initial scene before restoring the remembered page", async () => {
    activateDocumentSession();
    let resolveInitialData!: (data: any) => void;
    const initialData = new Promise<any>((resolve) => {
      resolveInitialData = resolve;
    });

    // The shared `render` helper waits for the initial scene, which would
    // deadlock a test that deliberately holds `initialData` pending.
    renderWithoutWait(<TestApp initialData={initialData} />);
    await waitForWithoutLoadCheck(() => expect(api).not.toBeNull());

    // The switcher is mounted, but the editor is still loading. Restoring the
    // page now would be overwritten by the initial scene and leave stale
    // breadcrumbs behind.
    expect(getMcpScene).not.toHaveBeenCalled();

    await act(async () => {
      resolveInitialData({ elements: [], appState: { name: "来自文件" } });
    });

    await waitFor(() => expect(getMcpScene).toHaveBeenCalledWith("默认页面"));
    await waitFor(() => expect(docCrumb()?.textContent).toBe("来自文件"));
  });
});
