import { describe, expect, it } from "vitest";
import type { LatencySample } from "../src/host/latency-log";
import type { ScopeEvidence } from "../src/host/spike-evidence";
import {
  evaluateSpike,
  formatSpikeMarkdown,
  SPIKE_QUESTIONS,
  type ProbeReport,
  type SpikeEvidence,
} from "../src/host/spike-report";
const NONE: ScopeEvidence = { count: 0, firstAt: null, lastAt: null, triggers: [] };
const seen = (lastAt: number): ScopeEvidence => ({ count: 2, firstAt: lastAt - 50, lastAt, triggers: ["Stop", "UserPromptSubmit"] });
const GOOD_PROBE: ProbeReport = {
  reel: { highlighterReady: true, playerMounted: true, framesAdvanced: 12, error: null },
  speech: { available: true, voiceCount: 3, localVoiceCount: 2, localVoiceNames: ["Microsoft David", "Microsoft Zira"] },
  cspViolations: [],
};
const sample = (stopToWebviewMs: number, synthetic: boolean): LatencySample => ({
  episodeId: `e${stopToWebviewMs}`,
  synthetic,
  via: "vscode-watcher",
  stoppedAt: 1000,
  hostReceivedAt: 1000 + stopToWebviewMs - 5,
  webviewReceivedAt: 1000 + stopToWebviewMs,
  stopToWebviewMs,
});
function evidence(overrides: Partial<SpikeEvidence> = {}): SpikeEvidence {
  return {
    activationId: "act-1",
    platform: "win32",
    installs: { workspace: null, global: null },
    episodes: { workspace: NONE, global: NONE },
    probe: null,
    latency: [],
    syntheticStop: "not run (workspace recorder not installed)",
    ...overrides,
  };
}
const answerOf = (e: SpikeEvidence, id: number) => {
  const found = evaluateSpike(e).find((a) => a.id === id);
  if (found === undefined) throw new Error(`no answer ${id}`);
  return found;
};
describe("evaluateSpike", () => {
  it("returns the five questions in order", () => {
    const answers = evaluateSpike(evidence());
    expect(answers.map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect(answers.map((a) => a.question)).toEqual(Object.values(SPIKE_QUESTIONS));
  });
  describe("Q1 workspace hooks without a restart", () => {
    const install = { installedAt: 5000, activationId: "act-1" };
    it("yes, without a restart, when events follow the install in the same activation", () => {
      const a = answerOf(evidence({ installs: { workspace: install, global: null }, episodes: { workspace: seen(6000), global: NONE } }), 1);
      expect(a.answer).toBe("yes");
      expect(a.detail).toContain("without a restart");
    });
    it("yes with the reload note when the activation changed", () => {
      const reloaded = { installedAt: 5000, activationId: "act-0" };
      const a = answerOf(evidence({ installs: { workspace: reloaded, global: null }, episodes: { workspace: seen(6000), global: NONE } }), 1);
      expect(a.answer).toBe("yes");
      expect(a.detail).toContain("A window reload happened since install");
    });
    it("not verified without an install or without events after it, never no", () => {
      expect(answerOf(evidence(), 1).answer).toBe("not verified");
      const old = answerOf(evidence({ installs: { workspace: install, global: null }, episodes: { workspace: seen(4000), global: NONE } }), 1);
      expect(old.answer).toBe("not verified");
      expect(old.detail).toContain("no real workspace hook event after that");
    });
  });
  describe("Q2 global hooks", () => {
    const install = { installedAt: 5000, activationId: "act-1" };
    it("yes when global events follow the global install", () => {
      expect(answerOf(evidence({ installs: { workspace: null, global: install }, episodes: { workspace: NONE, global: seen(7000) } }), 2).answer).toBe("yes");
    });
    it("no when only workspace events follow the global install", () => {
      const a = answerOf(evidence({ installs: { workspace: null, global: install }, episodes: { workspace: seen(7000), global: seen(4000) } }), 2);
      expect(a.answer).toBe("no");
    });
    it("not verified without a global install or without any later event", () => {
      expect(answerOf(evidence({ episodes: { workspace: seen(7000), global: seen(7000) } }), 2).answer).toBe("not verified");
      expect(answerOf(evidence({ installs: { workspace: null, global: install } }), 2).answer).toBe("not verified");
    });
  });
  describe("Q3 reel stack under the CSP", () => {
    it("yes when the stack rendered without violations", () => {
      expect(answerOf(evidence({ probe: GOOD_PROBE }), 3).answer).toBe("yes");
    });
    it("no on an error, on a CSP violation, or when frames did not advance", () => {
      const error = { ...GOOD_PROBE, reel: { ...GOOD_PROBE.reel, error: "boom" } };
      expect(answerOf(evidence({ probe: error }), 3).answer).toBe("no");
      const csp = { ...GOOD_PROBE, cspViolations: ["script-src eval"] };
      const a = answerOf(evidence({ probe: csp }), 3);
      expect(a.answer).toBe("no");
      expect(a.detail).toContain("script-src eval");
      const still = { ...GOOD_PROBE, reel: { ...GOOD_PROBE.reel, framesAdvanced: 0 } };
      expect(answerOf(evidence({ probe: still }), 3).answer).toBe("no");
    });
    it("not verified without a probe report", () => {
      expect(answerOf(evidence(), 3).answer).toBe("not verified");
    });
  });
  describe("Q4 local voices", () => {
    it("yes on win32 with local voices", () => {
      expect(answerOf(evidence({ probe: GOOD_PROBE }), 4).answer).toBe("yes");
    });
    it("no on win32 without local voices or without speechSynthesis", () => {
      const none = { ...GOOD_PROBE, speech: { available: true, voiceCount: 1, localVoiceCount: 0, localVoiceNames: [] } };
      expect(answerOf(evidence({ probe: none }), 4).answer).toBe("no");
      const missing = { ...GOOD_PROBE, speech: { available: false, voiceCount: 0, localVoiceCount: 0, localVoiceNames: [] } };
      expect(answerOf(evidence({ probe: missing }), 4).answer).toBe("no");
    });
    it("not verified on another platform or without a probe report", () => {
      const mac = answerOf(evidence({ platform: "darwin", probe: GOOD_PROBE }), 4);
      expect(mac.answer).toBe("not verified");
      expect(mac.detail).toContain("ran on darwin");
      expect(mac.detail).toContain("2 local of 3");
      expect(answerOf(evidence(), 4).answer).toBe("not verified");
    });
  });
  describe("Q5 Stop-to-webview latency", () => {
    it("yes when the worst real sample is within 1000 ms", () => {
      expect(answerOf(evidence({ latency: [sample(300, false), sample(1000, false), sample(5000, true)] }), 5).answer).toBe("yes");
    });
    it("no when a real sample is over 1000 ms", () => {
      const a = answerOf(evidence({ latency: [sample(300, false), sample(1001, false)] }), 5);
      expect(a.answer).toBe("no");
      expect(a.detail).toContain("1001 ms via vscode-watcher");
    });
    it("not verified with only synthetic samples or none", () => {
      const a = answerOf(evidence({ latency: [sample(250, true)] }), 5);
      expect(a.answer).toBe("not verified");
      expect(a.detail).toContain("pending a real Kiro Stop");
      expect(a.detail).toContain("250 ms");
      expect(answerOf(evidence(), 5).answer).toBe("not verified");
    });
  });
});
describe("formatSpikeMarkdown", () => {
  it("renders the host meta, a summary table and one section per answer", () => {
    const answers = evaluateSpike(evidence({ probe: GOOD_PROBE }));
    const md = formatSpikeMarkdown(answers, { appName: "Kiro", version: "1.145.0", platform: "win32", timestamp: "2026-12-01T00:00:00.000Z" });
    expect(md).toContain("Host: Kiro (VS Code API 1.145.0)");
    expect(md).toContain("Platform: win32");
    expect(md).toContain("Run at: 2026-12-01T00:00:00.000Z");
    expect(md).toContain("| # | Question | Answer |");
    expect(md).toContain("| 3 | ");
    expect(md.match(/^## \d\. /gm)).toHaveLength(5);
  });
});
