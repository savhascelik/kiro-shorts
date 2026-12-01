// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Episode } from "../../src/shared/episode";
import type { EpisodeReel } from "../../src/shared/episode-reel";
import type { UiStreamEvent } from "../../src/shared/stream";
import type { ViewState } from "../../src/shared/view-state";
import { App, RUN_NOT_FOUND } from "../../src/webview/App";
import { PER_FOLDER_EPISODES } from "../../src/webview/OnboardingCard";
import { installDomStubs } from "./dom-stubs";
vi.mock("../../src/webview/reel/use-episode-code", () => ({ useEpisodeCode: () => null }));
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
const REEL: EpisodeReel = {
  scenes: [
    {
      kind: "code",
      durationInFrames: 90,
      path: "src/theme.ts",
      language: "typescript",
      before: { code: ["a"], startLine: 3 },
      after: { code: ["a", "b"], startLine: 3 },
    },
  ],
  files: [
    { status: "M", path: "src/theme.ts", line: 4, added: 3, removed: 1 },
    { status: "A", path: "src/toggle.ts", line: 1, added: 10, removed: 0 },
  ],
};
const STREAM: UiStreamEvent[] = [
  { at: 10, trigger: "UserPromptSubmit", sessionId: "w1", folder: "kiro-shorts", prompt: "Still working" },
  { at: 20, trigger: "UserPromptSubmit", sessionId: "w2", folder: "other-repo", prompt: "Write the README" },
  { at: 25, trigger: "PostToolUse", sessionId: "w2", folder: "other-repo", toolName: "fsWrite", filePath: "README.md" },
  { at: 30, trigger: "Stop", sessionId: "w2", folder: "other-repo" },
];
const STATE: ViewState = {
  recording: "off",
  onboarding: "full",
  paths: {
    globalHook: "/home/u/.kiro/hooks/kiro-shorts-episodes.json",
    globalRecorder: "/home/u/.kiro/kiro-shorts/recorder.mjs",
    streamDir: "/home/u/.kiro/kiro-shorts/stream",
    workspaceHook: "/work/.kiro/hooks/kiro-shorts-episodes.json",
    workspaceRecorder: "/work/.kiro/scripts/kiro-shorts-recorder.mjs",
    workspaceEpisodes: "/work/.kiro/episodes",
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
  installDomStubs();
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
    expect(container.textContent).toContain(PER_FOLDER_EPISODES);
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
    expect(container.querySelector('[aria-label="Set up episode recording"]')).toBeNull();
    expect([...container.querySelectorAll("button")].map((element) => element.textContent)).toEqual([
      "This workspace",
      "All windows",
    ]);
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
  it("opens an episode: posts openEpisode, then shows the reel and its changed files", async () => {
    await hostSends({ type: "episodes", episodes: [EPISODE] });
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Episodes"] button')?.click());
    expect(posted.slice(1)).toEqual([{ type: "openEpisode", id: "100-s1" }]);
    expect(container.textContent).toContain("Reading the changes");
    await hostSends({ type: "episodeReel", id: "100-s1", reel: REEL });
    expect(container.querySelector('[data-testid="reel-canvas"]')).not.toBeNull();
    expect(container.textContent).toContain("+3 -1");
    await act(async () => container.querySelector<HTMLButtonElement>('button[title^="Open src/theme.ts"]')?.click());
    expect(posted.slice(2)).toEqual([{ type: "openFile", episodeId: "100-s1", path: "src/theme.ts", line: 4 }]);
    await click("Back");
    expect(container.textContent).toContain("Add a dark mode toggle");
    expect(container.querySelector('[data-testid="reel-canvas"]')).toBeNull();
  });
  it("switches to All windows and lists the runs from the stream", async () => {
    await hostSends({ type: "stream", events: STREAM, enabled: true });
    await click("All windows");
    expect(posted.slice(1)).toEqual([{ type: "showAllWindows" }]);
    expect(button("All windows").getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain("other-repo");
    expect(container.textContent).toContain("Write the README");
    expect(container.textContent).toContain("running");
    expect(container.textContent).not.toContain("No episodes yet");
  });
  it("opens a finished run through openRun and runEpisode", async () => {
    await hostSends({ type: "stream", events: STREAM, enabled: true });
    await click("All windows");
    const run = [...container.querySelectorAll<HTMLButtonElement>('[aria-label="All windows"] button')];
    expect(run).toHaveLength(1);
    await act(async () => run[0]?.click());
    expect(posted.slice(1)).toEqual([{ type: "showAllWindows" }, { type: "openRun", sessionId: "w2", at: 30 }]);
    await hostSends({ type: "runEpisode", sessionId: "w2", at: 30, episode: null });
    expect(container.textContent).toContain(RUN_NOT_FOUND);
    await act(async () => run[0]?.click());
    await hostSends({ type: "runEpisode", sessionId: "w2", at: 30, episode: { ...EPISODE, id: "30-w2" } });
    expect(posted.at(-1)).toEqual({ type: "openEpisode", id: "30-w2" });
    expect(container.querySelector('[aria-label="Episode reel"]')).not.toBeNull();
  });
  it("offers the global consent under All windows while the stream is off", async () => {
    await hostSends({ type: "state", state: { ...STATE, onboarding: "hidden" } });
    await hostSends({ type: "stream", events: [], enabled: false });
    await click("All windows");
    expect(container.textContent).toContain(STATE.paths.streamDir);
    expect(container.textContent).toContain(PER_FOLDER_EPISODES);
    await click("Record All Kiro Windows");
    expect(posted.at(-1)).toEqual({ type: "setup", scope: "global" });
  });
});
