import { describe, expect, it } from "vitest";
import type { Episode } from "../src/shared/episode";
import {
  MAX_POSTED_EPISODES,
  isHostMessage,
  isWebviewMessage,
  type HostMessage,
  type WebviewMessage,
} from "../src/shared/messages";
import { isViewState, type ViewState } from "../src/shared/view-state";
const EPISODE: Episode = {
  v: 1,
  id: "100-s1",
  sessionId: "s1",
  scope: "workspace",
  synthetic: false,
  startedAt: 50,
  stoppedAt: 100,
  writtenAt: 120,
  prompt: "add a test",
  tools: [{ name: "fsWrite", count: 2 }],
  files: ["src/a.ts"],
  treeStart: null,
  treeEnd: null,
  changes: [{ status: "M", path: "src/a.ts" }],
  eventCount: 3,
};
const STATE: ViewState = {
  recording: "off",
  onboarding: "full",
  paths: {
    globalHook: "/home/u/.kiro/hooks/kiro-shorts-episodes.json",
    globalRecorder: "/home/u/.kiro/kiro-shorts/recorder.mjs",
    streamDir: "/home/u/.kiro/kiro-shorts/stream",
    workspaceHook: null,
    workspaceRecorder: null,
  },
  canRecordWorkspace: false,
  setupError: null,
};
const WEBVIEW: WebviewMessage[] = [
  { type: "ready" },
  { type: "setup", scope: "global" },
  { type: "setup", scope: "workspace" },
  { type: "dismissOnboarding" },
];
const HOST: HostMessage[] = [
  { type: "state", state: STATE },
  { type: "state", state: { ...STATE, recording: "both", onboarding: "hidden", setupError: "failed" } },
  { type: "episodes", episodes: [] },
  { type: "episodes", episodes: [EPISODE] },
];
describe("isWebviewMessage", () => {
  it("accepts every variant", () => {
    for (const message of WEBVIEW) expect(isWebviewMessage(message)).toBe(true);
  });
  it("rejects unknown types, old spike messages and wrong shapes", () => {
    for (const bad of [
      null,
      "ready",
      [],
      {},
      { type: "hello" },
      { type: "setup" },
      { type: "setup", scope: "everywhere" },
      { type: "episodeAck", id: "x", webviewReceivedAt: 1 },
      { type: "probeResults" },
      { type: "state", state: STATE },
    ]) {
      expect(isWebviewMessage(bad)).toBe(false);
    }
  });
});
describe("isHostMessage", () => {
  it("accepts every variant", () => {
    for (const message of HOST) expect(isHostMessage(message)).toBe(true);
  });
  it("rejects unknown types, old messages and wrong shapes", () => {
    for (const bad of [
      undefined,
      { type: "ready" },
      { type: "episode", episode: EPISODE, hostReceivedAt: 1, via: "fs-watch" },
      { type: "runProbes" },
      { type: "spikeResults", answers: [] },
      { type: "state" },
      { type: "state", state: { ...STATE, recording: "maybe" } },
      { type: "state", state: { ...STATE, onboarding: "big" } },
      { type: "state", state: { ...STATE, paths: { ...STATE.paths, workspaceHook: 1 } } },
      { type: "state", state: { ...STATE, canRecordWorkspace: "yes" } },
      { type: "episodes" },
      { type: "episodes", episodes: [{ ...EPISODE, prompt: 3 }] },
      { type: "episodes", episodes: Array.from({ length: MAX_POSTED_EPISODES + 1 }, () => EPISODE) },
    ]) {
      expect(isHostMessage(bad)).toBe(false);
    }
  });
});
describe("isViewState", () => {
  it("accepts every recording scope and onboarding mode", () => {
    for (const recording of ["off", "workspace", "global", "both"] as const) {
      for (const onboarding of ["full", "compact", "hidden"] as const) {
        expect(isViewState({ ...STATE, recording, onboarding })).toBe(true);
      }
    }
  });
  it("rejects a missing setupError or paths", () => {
    const { setupError: _setupError, ...noError } = STATE;
    const { paths: _paths, ...noPaths } = STATE;
    expect(isViewState(noError)).toBe(false);
    expect(isViewState(noPaths)).toBe(false);
  });
});
