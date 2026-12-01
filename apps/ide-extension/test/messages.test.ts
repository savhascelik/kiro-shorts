import { describe, expect, it } from "vitest";
import { MAX_CHANNEL_ENTRIES, MAX_STARRED, type ChannelEntry } from "../src/shared/channel";
import {
  MAX_POSTED_STORIES,
  isHostMessage,
  isWebviewMessage,
  type HostMessage,
  type WebviewMessage,
} from "../src/shared/messages";
import { DEFAULT_SETTINGS } from "../src/shared/settings";
import type { Short } from "../src/shared/storyboard";
import { MAX_LM_MODELS, MAX_NARRATOR_MODELS, isNarratorStatus, isViewState, type ViewState } from "../src/shared/view-state";
import { CARD, SCENE, STORYBOARD, scriptFor } from "./webview/story-fixtures";
const NO_LM = { state: "unchecked" as const, models: [] };
const SCRIPT = scriptFor(STORYBOARD);
const STATE: ViewState = {
  recording: "off",
  paths: {
    globalHook: "/home/u/.kiro/hooks/kiro-shorts-episodes.json",
    globalRecorder: "/home/u/.kiro/kiro-shorts/recorder.mjs",
    streamDir: "/home/u/.kiro/kiro-shorts/stream",
    workspaceHook: null,
    workspaceRecorder: null,
    workspaceEpisodes: null,
  },
  canRecordWorkspace: false,
  restricted: false,
  setupDone: false,
  settings: { ...DEFAULT_SETTINGS },
  narrator: { cli: "unchecked", version: null, models: [], lm: NO_LM },
  setupError: null,
  demo: false,
};
const SHORT: Short = { storyboard: STORYBOARD, scene: SCENE, file: CARD.files[0] ?? null, script: SCRIPT };
const ENTRY: ChannelEntry = { card: CARD, storyboard: STORYBOARD, script: SCRIPT, hasScene: true, folder: "work", here: true, watched: false, local: true };
describe("isWebviewMessage", () => {
  it("accepts every v0.2 view message", () => {
    const valid: WebviewMessage[] = [
      { type: "ready" },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS }, scope: "global" },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS, shorts: "manual", model: "claude-sonnet-4.5" }, scope: "workspace" },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS, model: "template" }, scope: null },
      { type: "checkNarrator" },
      { type: "openStory", id: "100-s1" },
      { type: "makeShort", id: "100-s1" },
      { type: "openFile", storyId: "100-s1", path: "src/a.ts", line: 4 },
      { type: "openFile", storyId: "100-s1", path: "src/a.ts", line: null },
      { type: "openChannel" },
      { type: "openSettings" },
      { type: "watched", id: "100-s1" },
      { type: "narrateInChat", id: "100-s1" },
      { type: "fullscreen", on: true },
      { type: "fullscreen", on: false },
      { type: "playing" },
      { type: "star", id: "100-s1", on: true },
      { type: "star", id: "100-s1", on: false },
      { type: "deleteShort", id: "100-s1" },
      { type: "undoDelete", id: "100-s1" },
    ];
    for (const message of valid) expect(isWebviewMessage(message)).toBe(true);
  });
  it("rejects wrong shapes, removed v0.1 messages and bad settings", () => {
    const invalid: unknown[] = [
      null,
      "ready",
      [],
      { type: "setup", scope: "global" },
      { type: "dismissOnboarding" },
      { type: "showAllWindows" },
      { type: "openEpisode", id: "x" },
      { type: "openRun", sessionId: "s", at: 1 },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS }, scope: "both" },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS } },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS, model: "--trust-all-tools" }, scope: null },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS, language: "de" }, scope: null },
      { type: "saveSetup", settings: { ...DEFAULT_SETTINGS, extra: 1 }, scope: null },
      { type: "openStory" },
      { type: "openStory", id: "" },
      { type: "makeShort", id: 3 },
      { type: "openFile", storyId: "s", path: "", line: 1 },
      { type: "openFile", storyId: "s", path: "a.ts", line: 0 },
      { type: "openFile", storyId: "s", path: "a.ts", line: 1.5 },
      { type: "openFile", episodeId: "s", path: "a.ts", line: 1 },
      { type: "watched" },
      { type: "watched", id: "" },
      { type: "narrateInChat" },
      { type: "narrateInChat", id: "" },
      { type: "maximize", on: true },
      { type: "fullscreen" },
      { type: "fullscreen", on: "yes" },
      { type: "star", id: "100-s1" },
      { type: "star", id: "", on: true },
      { type: "deleteShort" },
      { type: "deleteShort", id: "" },
      { type: "undoDelete", id: 4 },
    ];
    for (const message of invalid) expect(isWebviewMessage(message)).toBe(false);
  });
});
describe("isHostMessage", () => {
  it("accepts every v0.2 host message", () => {
    const valid: HostMessage[] = [
      { type: "state", state: STATE },
      {
        type: "state",
        state: {
          ...STATE,
          recording: "both",
          restricted: true,
          setupDone: true,
          narrator: { cli: "ready", version: "kiro-cli 2.27.0", models: ["auto", "claude-sonnet-4.5"], lm: { state: "available", models: [{ id: "copilot-gpt-4o", label: "copilot GPT-4o" }] } },
          setupError: "failed",
        },
      },
      { type: "stories", stories: [] },
      { type: "stories", stories: [CARD, { ...CARD, id: "200-s2", short: "none", narrator: null }] },
      { type: "short", storyId: "100-s1", short: SHORT, writing: false },
      { type: "short", storyId: "100-s1", short: { storyboard: STORYBOARD, scene: null, file: null, script: SCRIPT }, writing: true },
      { type: "short", storyId: "100-s1", short: null, writing: false },
      { type: "showSettings" },
      { type: "channel", entries: [] },
      { type: "channel", entries: [ENTRY, { ...ENTRY, here: false, watched: true, folder: "other-repo" }] },
      { type: "layout", fullscreen: true },
      { type: "pause" },
      { type: "newShort", id: "100-s1" },
      { type: "channel", entries: [{ ...ENTRY, local: false }] },
      { type: "starred", ids: [] },
      { type: "starred", ids: ["100-s1", "200-s2"] },
    ];
    for (const message of valid) expect(isHostMessage(message)).toBe(true);
  });
  it("rejects wrong shapes, removed v0.1 messages and over-long lists", () => {
    const invalid: unknown[] = [
      undefined,
      { type: "episodes", episodes: [] },
      { type: "stream", events: [], enabled: false },
      { type: "episodeReel", id: "x", reel: null },
      { type: "state", state: { ...STATE, setupDone: "yes" } },
      { type: "state", state: { ...STATE, settings: { ...DEFAULT_SETTINGS, shorts: "always" } } },
      { type: "state", state: { ...STATE, narrator: { cli: "online", version: null, models: [], lm: NO_LM } } },
      { type: "stories", stories: Array.from({ length: MAX_POSTED_STORIES + 1 }, () => CARD) },
      { type: "stories", stories: [{ ...CARD, prompt: "raw prompt" }] },
      { type: "short", storyId: "100-s1", short: SHORT },
      { type: "short", storyId: "", short: null, writing: false },
      { type: "short", storyId: "100-s1", short: { ...SHORT, scene: { kind: "title" } }, writing: false },
      { type: "short", storyId: "100-s1", short: { ...SHORT, storyboard: { ...STORYBOARD, beats: [] } }, writing: false },
      { type: "short", storyId: "100-s1", short: { storyboard: STORYBOARD, scene: null, file: null }, writing: false },
      { type: "short", storyId: "100-s1", short: { ...SHORT, script: { ...SCRIPT, shots: SCRIPT.shots.slice(1) } }, writing: false },
      { type: "short", storyId: "100-s1", short: { ...SHORT, script: { ...SCRIPT, shots: [{ ...SCRIPT.shots[0], set: "beach" }, ...SCRIPT.shots.slice(1)] } }, writing: false },
      { type: "channel", entries: [{ ...ENTRY, script: null }] },
      { type: "channel", entries: Array.from({ length: MAX_CHANNEL_ENTRIES + 1 }, () => ENTRY) },
      { type: "channel", entries: [{ ...ENTRY, path: "C:\\work" }] },
      { type: "channel", entries: [{ ...ENTRY, card: { ...CARD, id: "other" } }] },
      { type: "channel", entries: [{ ...ENTRY, here: "yes" }] },
      { type: "layout" },
      { type: "layout", maximized: true },
      { type: "newShort" },
      { type: "newShort", id: "" },
      { type: "channel", entries: [{ ...ENTRY, local: "yes" }] },
      { type: "channel", entries: [{ card: CARD, storyboard: STORYBOARD, script: SCRIPT, hasScene: true, folder: "work", here: true, watched: false }] },
      { type: "starred" },
      { type: "starred", ids: [""] },
      { type: "starred", ids: [3] },
      { type: "starred", ids: Array.from({ length: MAX_STARRED + 1 }, (_, i) => `s${i}`) },
    ];
    for (const message of invalid) expect(isHostMessage(message)).toBe(false);
  });
});
describe("view state guards", () => {
  it("accepts every recording scope and narrator status", () => {
    for (const recording of ["off", "workspace", "global", "both"] as const) {
      expect(isViewState({ ...STATE, recording })).toBe(true);
    }
    for (const cli of ["unchecked", "checking", "missing", "signed-out", "ready"] as const) {
      expect(isNarratorStatus({ cli, version: null, models: [], lm: NO_LM })).toBe(true);
    }
  });
  it("rejects invalid or too many model ids", () => {
    expect(isNarratorStatus({ cli: "ready", version: null, models: ["-x"], lm: NO_LM })).toBe(false);
    const many = Array.from({ length: MAX_NARRATOR_MODELS + 1 }, (_, i) => `m${i}`);
    expect(isNarratorStatus({ cli: "ready", version: null, models: many, lm: NO_LM })).toBe(false);
    expect(isViewState({ ...STATE, restricted: undefined })).toBe(false);
  });
  it("checks the IDE language model status", () => {
    const status = (lm: unknown) => ({ cli: "missing", version: null, models: [], lm });
    for (const state of ["unchecked", "checking", "unsupported", "none", "available"]) {
      expect(isNarratorStatus(status({ state, models: [] }))).toBe(true);
    }
    expect(isNarratorStatus({ cli: "missing", version: null, models: [] })).toBe(false);
    expect(isNarratorStatus(status({ state: "ready", models: [] }))).toBe(false);
    expect(isNarratorStatus(status({ state: "available", models: [{ id: "has space", label: "x" }] }))).toBe(false);
    expect(isNarratorStatus(status({ state: "available", models: [{ id: "m", label: "x".repeat(61) }] }))).toBe(false);
    expect(isNarratorStatus(status({ state: "available", models: [{ id: "m", label: "x", extra: 1 }] }))).toBe(false);
    const many = Array.from({ length: MAX_LM_MODELS + 1 }, (_, i) => ({ id: `m${i}`, label: "x" }));
    expect(isNarratorStatus(status({ state: "available", models: many }))).toBe(false);
  });
});
