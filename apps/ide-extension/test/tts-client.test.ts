import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TtsClient, type RunnerChild, type SynthesisJob } from "../src/host/tts/tts-client";
const JOB: SynthesisJob = { input: ["Hello "], voice: "bm_george", speed: 0.9, wavPath: "/tmp/0.wav" };
class FakeChild extends EventEmitter implements RunnerChild {
  sent: { id: number; type: string }[] = [];
  killed = false;
  send(message: unknown): void {
    this.sent.push(message as { id: number; type: string });
  }
  kill(): void {
    this.killed = true;
  }
  reply(message: unknown): void {
    this.emit("message", message);
  }
}
function setup() {
  const children: FakeChild[] = [];
  const client = new TtsClient(
    () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    () => "/models",
  );
  return { client, children };
}
afterEach(() => vi.useRealTimers());
describe("TtsClient", () => {
  it("starts the runner on the first job, waits for ready and resolves the result", async () => {
    const { client, children } = setup();
    const result = client.synthesize(JOB);
    await Promise.resolve();
    const child = children[0] as FakeChild;
    expect(child.sent).toEqual([]);
    child.reply({ type: "ready" });
    await vi.waitFor(() => expect(child.sent).toHaveLength(1));
    expect(child.sent[0]).toMatchObject({ type: "synthesize", voice: "bm_george", speed: 0.9, wavPath: "/tmp/0.wav" });
    child.reply({ id: child.sent[0]?.id, type: "done", durationMs: 1200, words: [{ word: "Hello", startMs: 0, endMs: 400 }] });
    await expect(result).resolves.toEqual({ durationMs: 1200, words: [{ word: "Hello", startMs: 0, endMs: 400 }] });
    client.dispose();
    expect(child.killed).toBe(true);
  });
  it("serves jobs one after another on one runner", async () => {
    const { client, children } = setup();
    const first = client.synthesize(JOB);
    const second = client.synthesize({ ...JOB, wavPath: "/tmp/1.wav" });
    await Promise.resolve();
    const child = children[0] as FakeChild;
    child.reply({ type: "ready" });
    await vi.waitFor(() => expect(child.sent).toHaveLength(1));
    child.reply({ id: child.sent[0]?.id, type: "done", durationMs: 1, words: [] });
    await first;
    await vi.waitFor(() => expect(child.sent).toHaveLength(2));
    child.reply({ id: child.sent[1]?.id, type: "done", durationMs: 2, words: [] });
    await expect(second).resolves.toMatchObject({ durationMs: 2 });
    expect(children).toHaveLength(1);
    client.dispose();
  });
  it("rejects a failed job and a runner that fails to start, then starts a new runner", async () => {
    const { client, children } = setup();
    const failed = client.synthesize(JOB);
    await Promise.resolve();
    (children[0] as FakeChild).reply({ type: "startup-failed", message: "no wasm" });
    await expect(failed).rejects.toThrow(/failed to start: no wasm/);
    const next = client.synthesize(JOB);
    await vi.waitFor(() => expect(children).toHaveLength(2));
    const child = children[1] as FakeChild;
    child.reply({ type: "ready" });
    await vi.waitFor(() => expect(child.sent).toHaveLength(1));
    child.reply({ id: child.sent[0]?.id, type: "failed", message: "bad voice" });
    await expect(next).rejects.toThrow("bad voice");
    client.dispose();
  });
  it("rejects the job in flight when the runner exits", async () => {
    const { client, children } = setup();
    const result = client.synthesize(JOB);
    await Promise.resolve();
    const child = children[0] as FakeChild;
    child.reply({ type: "ready" });
    await vi.waitFor(() => expect(child.sent).toHaveLength(1));
    child.emit("exit");
    await expect(result).rejects.toThrow(/stopped/);
  });
});
