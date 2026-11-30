// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Episode } from "../../src/shared/episode";
import { App } from "../../src/webview/App";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);
const EPISODE: Episode = {
  v: 1,
  id: "100-s1",
  sessionId: "s1",
  scope: "workspace",
  synthetic: false,
  startedAt: 50,
  stoppedAt: 100,
  writtenAt: 120,
  prompt: "Add a dark mode toggle",
  tools: [{ name: "fsWrite", count: 2 }],
  files: [],
  treeStart: null,
  treeEnd: null,
  changes: [{ status: "M", path: "src/theme.ts" }],
  eventCount: 4,
};
let container: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  posted.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<App />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
describe("App", () => {
  it("posts ready on mount", () => {
    expect(posted).toContainEqual({ type: "ready" });
  });
  it("renders an episode and acknowledges it", async () => {
    const before = Date.now();
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "episode", episode: EPISODE, hostReceivedAt: 110, via: "vscode-watcher" },
        }),
      );
    });
    expect(container.textContent).toContain("Add a dark mode toggle");
    expect(container.textContent).toContain("M src/theme.ts");
    const ack = posted.find(
      (message): message is { type: string; id: string; webviewReceivedAt: number } =>
        typeof message === "object" && message !== null && (message as { type?: unknown }).type === "episodeAck",
    );
    expect(ack?.id).toBe("100-s1");
    expect(ack?.webviewReceivedAt).toBeGreaterThanOrEqual(before);
  });
  it("ignores messages that fail the host-message guard", async () => {
    await act(async () => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: "episode", episode: { id: "x" } } }));
    });
    expect(posted.filter((message) => (message as { type?: unknown }).type === "episodeAck")).toEqual([]);
  });
});
