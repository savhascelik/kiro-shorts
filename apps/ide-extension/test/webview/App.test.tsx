// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Episode } from "../../src/shared/episode";
import type { ViewState } from "../../src/shared/view-state";
import { App } from "../../src/webview/App";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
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
  changes: [
    { status: "M", path: "src/theme.ts" },
    { status: "A", path: "src/toggle.ts" },
  ],
  eventCount: 4,
};
const STATE: ViewState = {
  recording: "off",
  onboarding: "full",
  paths: {
    globalHook: "/home/u/.kiro/hooks/kiro-shorts-episodes.json",
    globalRecorder: "/home/u/.kiro/kiro-shorts/recorder.mjs",
    streamDir: "/home/u/.kiro/kiro-shorts/stream",
    workspaceHook: "/work/.kiro/hooks/kiro-shorts-episodes.json",
    workspaceRecorder: "/work/.kiro/scripts/kiro-shorts-recorder.mjs",
  },
  canRecordWorkspace: true,
  setupError: null,
};
let container: HTMLDivElement;
let root: Root;
async function hostSends(data: unknown): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new MessageEvent("message", { data }));
  });
}
function button(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((element) => element.textContent === label);
  if (found === undefined) throw new Error(`no button ${label}`);
  return found;
}
async function click(label: string): Promise<void> {
  await act(async () => button(label).click());
}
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
    expect(posted).toEqual([{ type: "ready" }]);
  });
  it("shows the full onboarding card with every path", async () => {
    await hostSends({ type: "state", state: STATE });
    for (const path of Object.values(STATE.paths)) expect(container.textContent).toContain(path);
    expect(container.textContent).toContain("stays on this machine");
  });
  it("posts setup and dismissOnboarding from the card buttons", async () => {
    await hostSends({ type: "state", state: STATE });
    await click("Record All Kiro Windows");
    await click("This Workspace Only");
    await click("Not now");
    expect(posted.slice(1)).toEqual([
      { type: "setup", scope: "global" },
      { type: "setup", scope: "workspace" },
      { type: "dismissOnboarding" },
    ]);
  });
  it("disables the workspace button without a folder and shows the setup error", async () => {
    await hostSends({ type: "state", state: { ...STATE, canRecordWorkspace: false, setupError: "Kiro Shorts: nope" } });
    expect(button("This Workspace Only").disabled).toBe(true);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Kiro Shorts: nope");
  });
  it("shows the compact row, whose Set Up opens the full card without posting", async () => {
    await hostSends({ type: "state", state: { ...STATE, onboarding: "compact" } });
    expect(container.textContent).toContain("Recording is off");
    await click("Set Up");
    expect(posted).toEqual([{ type: "ready" }]);
    expect(container.textContent).toContain(STATE.paths.globalHook);
  });
  it("hides the onboarding while recording", async () => {
    await hostSends({ type: "state", state: { ...STATE, recording: "global", onboarding: "hidden" } });
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });
  it("renders the episode list with the prompt, file count and tool counts", async () => {
    await hostSends({ type: "episodes", episodes: [EPISODE] });
    expect(container.textContent).toContain("Add a dark mode toggle");
    expect(container.textContent).toContain("2 files · fsWrite ×2");
    expect(container.querySelector(".codicon-files")).not.toBeNull();
  });
  it("ignores messages that fail the host-message guard", async () => {
    await hostSends({ type: "episodes", episodes: [{ id: "x" }] });
    await hostSends({ type: "episode", episode: EPISODE, hostReceivedAt: 1, via: "fs-watch" });
    expect(container.textContent).toContain("No episodes yet");
  });
});
