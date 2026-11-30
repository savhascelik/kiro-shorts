import { describe, expect, it } from "vitest";
import type { Episode } from "../src/shared/episode";
import {
  isHostMessage,
  isWebviewMessage,
  type HostMessage,
  type SpikeAnswer,
  type WebviewMessage,
} from "../src/shared/messages";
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
const ANSWER: SpikeAnswer = { id: 3, question: "Q3", answer: "not verified", detail: "d", howChecked: "h" };
const REEL = { highlighterReady: true, playerMounted: true, framesAdvanced: 6, error: null };
const SPEECH = { available: true, voiceCount: 3, localVoiceCount: 2, localVoiceNames: ["A", "B"] };
const WEBVIEW: WebviewMessage[] = [
  { type: "ready" },
  { type: "episodeAck", id: "100-s1", webviewReceivedAt: 130 },
  { type: "probeResults", reel: REEL, speech: SPEECH, cspViolations: ["script-src inline"] },
];
const HOST: HostMessage[] = [
  { type: "episode", episode: EPISODE, hostReceivedAt: 125, via: "vscode-watcher" },
  { type: "episode", episode: EPISODE, hostReceivedAt: 125, via: "fs-watch" },
  { type: "runProbes" },
  { type: "spikeResults", answers: [ANSWER] },
];
describe("isWebviewMessage", () => {
  it("accepts every variant", () => {
    for (const message of WEBVIEW) expect(isWebviewMessage(message)).toBe(true);
  });
  it("rejects unknown types, missing fields and wrong shapes", () => {
    for (const bad of [
      null,
      "ready",
      [],
      {},
      { type: "hello" },
      { type: "episodeAck", id: "x" },
      { type: "episodeAck", webviewReceivedAt: 1 },
      { type: "probeResults", reel: REEL, speech: SPEECH },
      { type: "probeResults", reel: { ...REEL, error: 1 }, speech: SPEECH, cspViolations: [] },
      { type: "probeResults", reel: REEL, speech: { ...SPEECH, localVoiceNames: [1] }, cspViolations: [] },
      { type: "runProbes" },
    ]) {
      expect(isWebviewMessage(bad)).toBe(false);
    }
  });
});
describe("isHostMessage", () => {
  it("accepts every variant", () => {
    for (const message of HOST) expect(isHostMessage(message)).toBe(true);
  });
  it("rejects unknown types, missing fields and wrong shapes", () => {
    for (const bad of [
      undefined,
      { type: "ready" },
      { type: "episode", episode: EPISODE, hostReceivedAt: 1 },
      { type: "episode", episode: EPISODE, hostReceivedAt: 1, via: "poll" },
      { type: "episode", episode: { ...EPISODE, prompt: 3 }, hostReceivedAt: 1, via: "fs-watch" },
      { type: "episode", hostReceivedAt: 1, via: "fs-watch" },
      { type: "spikeResults" },
      { type: "spikeResults", answers: [{ ...ANSWER, id: 6 }] },
      { type: "spikeResults", answers: [{ ...ANSWER, answer: "maybe" }] },
    ]) {
      expect(isHostMessage(bad)).toBe(false);
    }
  });
});
