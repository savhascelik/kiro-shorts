import type { Scene } from "@kiro-shorts/core-parser";
import { describe, expect, it } from "vitest";
import type { Episode } from "../src/shared/episode";
import type { EpisodeReel } from "../src/shared/episode-reel";
import type { UiStreamEvent } from "../src/shared/stream";
import {
  MAX_POSTED_EPISODES,
  MAX_POSTED_STREAM_EVENTS,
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
    workspaceEpisodes: null,
  },
  canRecordWorkspace: false,
  setupError: null,
};
const SCENE: Scene = {
  kind: "code",
  durationInFrames: 120,
  path: "src/a.ts",
  language: "typescript",
  before: { code: ["a"], startLine: 1 },
  after: { code: ["b"], startLine: 1 },
};
const REEL: EpisodeReel = {
  scenes: [SCENE],
  files: [
    { status: "M", path: "src/a.ts", line: 4, added: 1, removed: 1 },
    { status: "D", path: "src/b.ts", line: null, added: 0, removed: 3 },
  ],
};
const STREAM_EVENT: UiStreamEvent = { at: 5, trigger: "Stop", sessionId: "s1", folder: "proj" };
const WEBVIEW: WebviewMessage[] = [
  { type: "ready" },
  { type: "setup", scope: "global" },
  { type: "setup", scope: "workspace" },
  { type: "dismissOnboarding" },
  { type: "showAllWindows" },
  { type: "openEpisode", id: "100-s1" },
  { type: "openFile", episodeId: "100-s1", path: "src/a.ts", line: 3 },
  { type: "openFile", episodeId: "100-s1", path: "src/a.ts", line: null },
  { type: "openRun", sessionId: "s1", at: 100 },
];
const HOST: HostMessage[] = [
  { type: "state", state: STATE },
  { type: "state", state: { ...STATE, recording: "both", onboarding: "hidden", setupError: "failed" } },
  { type: "episodes", episodes: [] },
  { type: "episodes", episodes: [EPISODE] },
  { type: "episodeReel", id: "100-s1", reel: REEL },
  { type: "episodeReel", id: "100-s1", reel: { scenes: [], files: [] } },
  { type: "episodeReel", id: "100-s1", reel: null },
  { type: "stream", events: [], enabled: false },
  { type: "stream", events: [STREAM_EVENT, { ...STREAM_EVENT, prompt: null, toolName: "x", filePath: "a" }], enabled: true },
  { type: "runEpisode", sessionId: "s1", at: 5, episode: EPISODE },
  { type: "runEpisode", sessionId: "s1", at: 5, episode: null },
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
      { type: "openEpisode" },
      { type: "openEpisode", id: 1 },
      { type: "openFile", episodeId: "e", path: "a" },
      { type: "openFile", episodeId: "e", path: "a", line: 0 },
      { type: "openFile", episodeId: "e", path: "a", line: 1.5 },
      { type: "openFile", episodeId: "e", path: 3, line: 1 },
      { type: "openRun", sessionId: "s1" },
      { type: "openRun", sessionId: "s1", at: Number.NaN },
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
      { type: "state", state: { ...STATE, paths: { ...STATE.paths, workspaceEpisodes: undefined } } },
      { type: "state", state: { ...STATE, canRecordWorkspace: "yes" } },
      { type: "episodes" },
      { type: "episodes", episodes: [{ ...EPISODE, prompt: 3 }] },
      { type: "episodes", episodes: Array.from({ length: MAX_POSTED_EPISODES + 1 }, () => EPISODE) },
      { type: "episodeReel", id: "e" },
      { type: "episodeReel", id: "e", reel: { scenes: [{ ...SCENE, kind: "problem" }], files: [] } },
      { type: "episodeReel", id: "e", reel: { scenes: [{ ...SCENE, durationInFrames: 0 }], files: [] } },
      { type: "episodeReel", id: "e", reel: { scenes: [{ ...SCENE, after: { code: [1], startLine: 1 } }], files: [] } },
      { type: "episodeReel", id: "e", reel: { scenes: [{ ...SCENE, before: { code: [], startLine: 0.5 } }], files: [] } },
      { type: "episodeReel", id: "e", reel: { scenes: [], files: [{ ...REEL.files[0], line: 0 }] } },
      { type: "episodeReel", id: "e", reel: { scenes: [], files: [{ ...REEL.files[0], added: -1 }] } },
      { type: "stream", events: [] },
      { type: "stream", events: [{ ...STREAM_EVENT, folder: 1 }], enabled: true },
      { type: "stream", events: Array.from({ length: MAX_POSTED_STREAM_EVENTS + 1 }, () => STREAM_EVENT), enabled: true },
      { type: "runEpisode", sessionId: "s1", at: 5 },
      { type: "runEpisode", sessionId: "s1", at: 5, episode: { ...EPISODE, tools: "x" } },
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
