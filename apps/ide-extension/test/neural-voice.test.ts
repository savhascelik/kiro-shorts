import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostMessage } from "../src/shared/messages";
import { AudioCache } from "../src/host/tts/audio-cache";
import { NeuralVoice } from "../src/host/tts/neural-voice";
import { PERSONA_VOICES } from "../src/host/tts/model-spec";
import type { SynthesisJob } from "../src/host/tts/tts-client";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { STORYBOARD } from "./webview/story-fixtures";
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kiro-shorts-neural-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
function setup(overrides: Partial<Settings> = {}, installed = true, fail = false) {
  const posts: HostMessage[] = [];
  const jobs: SynthesisJob[] = [];
  const cache = new AudioCache(root);
  const settings: Settings = { ...DEFAULT_SETTINGS, neuralVoice: true, ...overrides };
  const voice = new NeuralVoice({
    settings: () => settings,
    modelInstalled: () => installed,
    cache,
    client: {
      synthesize: async (job) => {
        jobs.push(job);
        if (fail) throw new Error("runner down");
        writeFileSync(job.wavPath, Buffer.alloc(100, 1));
        return { durationMs: 900, words: [{ word: "Hi", startMs: 0, endMs: 300 }] };
      },
      dispose: vi.fn(),
    },
    board: (id) => (id === STORYBOARD.storyId ? STORYBOARD : null),
    post: async (message) => void posts.push(message),
  });
  return { voice, posts, jobs, cache };
}
const idle = () => new Promise((resolve) => setTimeout(resolve, 20));
describe("NeuralVoice", () => {
  it("synthesizes every beat of an English short with the persona's voice, caches it and posts the audio", async () => {
    const { voice, posts, jobs, cache } = setup();
    voice.schedule(STORYBOARD);
    await vi.waitFor(() => expect(posts).toHaveLength(1));
    const { voice: name, speed } = PERSONA_VOICES[STORYBOARD.persona];
    expect(jobs).toHaveLength(STORYBOARD.beats.length);
    expect(jobs.every((job) => job.voice === name && job.speed === speed)).toBe(true);
    expect(cache.complete(STORYBOARD)).toBe(true);
    expect(posts[0]).toMatchObject({ type: "audio", storyId: STORYBOARD.storyId, audio: { persona: STORYBOARD.persona } });
    voice.schedule(STORYBOARD);
    await idle();
    expect(jobs).toHaveLength(STORYBOARD.beats.length);
  });
  it("does nothing for Turkish or Spanish, when the option is off, voice is off or the model is missing", async () => {
    for (const [board, overrides, installed] of [
      [{ ...STORYBOARD, language: "tr" as const }, {}, true],
      [{ ...STORYBOARD, language: "es" as const }, {}, true],
      [STORYBOARD, { neuralVoice: false }, true],
      [STORYBOARD, { voice: false }, true],
      [STORYBOARD, {}, false],
    ] as const) {
      const { voice, jobs } = setup(overrides, installed);
      voice.schedule(board);
      await idle();
      expect(jobs).toEqual([]);
    }
  });
  it("answers a request with the cached audio, null when there is none, and starts missing audio", async () => {
    const { voice, posts, jobs } = setup();
    await voice.request("unknown");
    expect(posts.at(-1)).toEqual({ type: "audio", storyId: "unknown", audio: null });
    await voice.request(STORYBOARD.storyId);
    expect(posts[1]).toEqual({ type: "audio", storyId: STORYBOARD.storyId, audio: null });
    await vi.waitFor(() => expect(posts).toHaveLength(3));
    expect(posts[2]).toMatchObject({ audio: { persona: STORYBOARD.persona } });
    expect(jobs).toHaveLength(STORYBOARD.beats.length);
    await voice.request(STORYBOARD.storyId);
    expect(posts[3]).toMatchObject({ audio: { persona: STORYBOARD.persona } });
    expect(jobs).toHaveLength(STORYBOARD.beats.length);
  });
  it("answers null while the option is off", async () => {
    const { voice, posts } = setup({ neuralVoice: false });
    await voice.request(STORYBOARD.storyId);
    expect(posts).toEqual([{ type: "audio", storyId: STORYBOARD.storyId, audio: null }]);
  });
  it("removes partial audio after a failure and does not retry in the same session", async () => {
    const { voice, jobs, cache, posts } = setup({}, true, true);
    voice.schedule(STORYBOARD);
    await vi.waitFor(() => expect(jobs).toHaveLength(1));
    await idle();
    expect(cache.complete(STORYBOARD)).toBe(false);
    voice.schedule(STORYBOARD);
    await idle();
    expect(jobs).toHaveLength(1);
    expect(posts).toEqual([]);
  });
});
