import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AudioCache, audioKey, readStoryAudio } from "../src/host/tts/audio-cache";
import { isStoryAudio } from "../src/shared/neural-audio";
import { STORYBOARD } from "./webview/story-fixtures";
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kiro-shorts-audio-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
const WORDS = [{ word: "Hello", startMs: 0, endMs: 300 }];
/** Writes what the runner and the service write for every beat of STORYBOARD. */
function fill(cache: AudioCache): void {
  cache.begin(STORYBOARD.storyId, audioKey(STORYBOARD));
  STORYBOARD.beats.forEach((_, beat) => {
    writeFileSync(cache.wavPath(STORYBOARD.storyId, beat), Buffer.alloc(100, 1));
    cache.writeWords(STORYBOARD.storyId, beat, WORDS);
  });
}
describe("AudioCache", () => {
  it("is incomplete until every beat has a wav and words.json, then reads them in the pack format", () => {
    const cache = new AudioCache(root);
    expect(cache.complete(STORYBOARD)).toBe(false);
    cache.begin(STORYBOARD.storyId, audioKey(STORYBOARD));
    writeFileSync(cache.wavPath(STORYBOARD.storyId, 0), Buffer.alloc(100));
    cache.writeWords(STORYBOARD.storyId, 0, WORDS);
    expect(cache.complete(STORYBOARD)).toBe(false);
    fill(cache);
    expect(cache.complete(STORYBOARD)).toBe(true);
    const audio = cache.read(STORYBOARD);
    expect(isStoryAudio(audio)).toBe(true);
    expect(audio?.beats).toHaveLength(STORYBOARD.beats.length);
    expect(audio?.beats[0]?.words).toEqual(WORDS);
    expect(JSON.parse(readFileSync(join(cache.dir(STORYBOARD.storyId), "0.words.json"), "utf8"))).toEqual({ v: 1, words: WORDS });
  });
  it("ignores audio made for other narration or another persona", () => {
    const cache = new AudioCache(root);
    fill(cache);
    const edited = { ...STORYBOARD, beats: STORYBOARD.beats.map((beat, i) => (i === 0 ? { ...beat, narration: "Changed." } : beat)) };
    expect(audioKey(edited)).not.toBe(audioKey(STORYBOARD));
    expect(cache.read(edited)).toBeNull();
    expect(audioKey({ ...STORYBOARD, persona: "ghost" })).not.toBe(audioKey({ ...STORYBOARD, persona: "crypt-keeper" }));
  });
  it("begin removes the audio of an older key and remove deletes the story folder", () => {
    const cache = new AudioCache(root);
    fill(cache);
    cache.begin(STORYBOARD.storyId, "other");
    expect(cache.read(STORYBOARD)).toBeNull();
    fill(cache);
    cache.remove(STORYBOARD.storyId);
    expect(cache.complete(STORYBOARD)).toBe(false);
  });
});
describe("readStoryAudio", () => {
  it("reads a folder without meta.json (the demo pack) and skips invalid beats", () => {
    writeFileSync(join(root, "0.wav"), Buffer.alloc(100));
    writeFileSync(join(root, "0.words.json"), JSON.stringify({ v: 1, words: WORDS }));
    writeFileSync(join(root, "1.wav"), Buffer.alloc(100));
    writeFileSync(join(root, "1.words.json"), "not json");
    const audio = readStoryAudio(root, 3, "ghost");
    expect(audio?.persona).toBe("ghost");
    expect(audio?.beats.map((beat) => beat !== null)).toEqual([true, false, false]);
    expect(readStoryAudio(join(root, "missing"), 3, "ghost")).toBeNull();
  });
});
