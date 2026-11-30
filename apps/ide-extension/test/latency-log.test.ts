import { describe, expect, it } from "vitest";
import { addSample, MAX_SAMPLES, readSamples, type LatencySample } from "../src/host/latency-log";
function sample(n: number): LatencySample {
  return {
    episodeId: `${n}-s`,
    synthetic: false,
    via: "vscode-watcher",
    stoppedAt: n,
    hostReceivedAt: n + 10,
    webviewReceivedAt: n + 20,
    stopToWebviewMs: 20,
  };
}
describe("addSample", () => {
  it("appends in arrival order without mutating the input", () => {
    const first = [sample(1)];
    const next = addSample(first, sample(2));
    expect(next.map((s) => s.episodeId)).toEqual(["1-s", "2-s"]);
    expect(first).toHaveLength(1);
  });
  it("keeps only the newest samples, 50 by default", () => {
    let samples: LatencySample[] = [];
    for (let n = 1; n <= 60; n += 1) samples = addSample(samples, sample(n));
    expect(MAX_SAMPLES).toBe(50);
    expect(samples).toHaveLength(50);
    expect(samples[0]?.episodeId).toBe("11-s");
    expect(samples[49]?.episodeId).toBe("60-s");
    expect(addSample([sample(1), sample(2)], sample(3), 2).map((s) => s.stoppedAt)).toEqual([2, 3]);
  });
});
describe("readSamples", () => {
  it("returns only valid samples from a stored value", () => {
    expect(readSamples(undefined)).toEqual([]);
    expect(readSamples({})).toEqual([]);
    expect(readSamples([sample(1), { episodeId: 2 }, null, { ...sample(3), via: "poll" }])).toEqual([sample(1)]);
  });
});
