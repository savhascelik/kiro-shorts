// End to end with the real model: downloads it (or uses a model folder you
// already have), starts the real runner (HeadTTS + Kokoro q8 on
// onnxruntime-web WebAssembly) and voices a three-beat short into a temp
// storage folder. Skipped unless one of these is set, so the normal test run
// stays offline and fast:
//   KIRO_SHORTS_TTS_DOWNLOAD=1       download the model (about 90 MB) into the temp folder
//   KIRO_SHORTS_TTS_MODEL_DIR=<dir>  use a model folder (onnx/, tokenizer.json, voices/)
// The runner is staged into the temp folder first, so the test runs the layout of the .vsix.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { stageTts } from "../build/stage-extras";
import type { HostMessage } from "../src/shared/messages";
import { AudioCache } from "../src/host/tts/audio-cache";
import { ModelStore } from "../src/host/tts/model-store";
import { NeuralVoice } from "../src/host/tts/neural-voice";
import { speechInput } from "../src/host/tts/speech-input";
import { spawnRunner, TtsClient } from "../src/host/tts/tts-client";
import { DEFAULT_SETTINGS } from "../src/shared/settings";
import type { Storyboard } from "../src/shared/storyboard";
const DOWNLOAD = process.env["KIRO_SHORTS_TTS_DOWNLOAD"] === "1";
const MODEL_DIR = process.env["KIRO_SHORTS_TTS_MODEL_DIR"];
const REPO = fileURLToPath(new URL("../../../", import.meta.url));
const BOARD: Storyboard = {
  v: 1,
  storyId: "e2e-story",
  memberIds: ["e2e"],
  source: "template",
  model: null,
  title: "The lab hummed",
  language: "en",
  persona: "mad-scientist",
  mood: "playful",
  beats: [
    { kind: "hook", narration: "The lab hummed all night." },
    { kind: "work", narration: "Ninety three tests passed." },
    { kind: "result", narration: "Kiro stayed calm." },
  ],
  codeMoment: null,
  fallbackReason: "no-ai",
};
const storage = mkdtempSync(join(tmpdir(), "kiro-shorts-e2e-"));
afterAll(() => rmSync(storage, { recursive: true, force: true }));
describe.skipIf(!DOWNLOAD && MODEL_DIR === undefined)("neural voice with the real model", () => {
  it(
    "downloads the model, synthesizes every beat of an English short and caches wav and real word timings",
    async () => {
      const store = new ModelStore(storage);
      if (MODEL_DIR === undefined) await store.install();
      const modelDir = MODEL_DIR ?? store.dir();
      // The runner exactly as the .vsix ships it (tts/lib, no node_modules).
      stageTts(REPO, join(storage, "stage"));
      const client = new TtsClient(spawnRunner(join(storage, "stage", "tts", "runner.mjs")), () => modelDir);
      const cache = new AudioCache(join(storage, "shorts-audio"));
      const posts: HostMessage[] = [];
      const voice = new NeuralVoice({
        settings: () => ({ ...DEFAULT_SETTINGS, neuralVoice: true }),
        modelInstalled: () => true,
        cache,
        client,
        board: () => BOARD,
        post: async (message) => void posts.push(message),
      });
      try {
        // A direct job first, so a runner that cannot start fails with its own message.
        const direct = await client.synthesize({ input: speechInput("The lab hummed."), voice: "am_puck", speed: 1.1, wavPath: join(storage, "direct.wav") });
        expect(direct.words.map((word) => word.word)).toContain("hummed");
        expect(direct.durationMs).toBeGreaterThan(500);
        voice.schedule(BOARD);
        await expect.poll(() => posts.length, { timeout: 170_000, interval: 500 }).toBe(1);
      } finally {
        client.dispose();
      }
      expect(cache.complete(BOARD)).toBe(true);
      for (const [beat, line] of BOARD.beats.entries()) {
        const wav = readFileSync(cache.wavPath(BOARD.storyId, beat));
        expect(wav.subarray(0, 4).toString()).toBe("RIFF");
        expect(wav.subarray(8, 12).toString()).toBe("WAVE");
        expect([wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)]).toEqual([1, 24000, 16]);
        expect(wav.length).toBeGreaterThan(24000);
        const words = (JSON.parse(readFileSync(join(cache.dir(BOARD.storyId), `${beat}.words.json`), "utf8")) as { words: { word: string; startMs: number; endMs: number }[] }).words;
        expect(words.length).toBeGreaterThanOrEqual(line.narration.split(" ").length - 1);
        expect(words.every((word, i) => word.endMs > word.startMs && (i === 0 || word.startMs >= (words[i - 1]?.startMs ?? 0)))).toBe(true);
        if (beat === 0) expect(words.map((word) => word.word)).toContain("hummed");
        if (beat === 1) expect(words.map((word) => word.word)).toContain("Ninety");
      }
      expect(posts[0]).toMatchObject({ type: "audio", storyId: BOARD.storyId, audio: { persona: "mad-scientist" } });
    },
    180_000,
  );
});
