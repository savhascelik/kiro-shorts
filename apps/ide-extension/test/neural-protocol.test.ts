import { describe, expect, it } from "vitest";
import { isHostMessage, isWebviewMessage } from "../src/shared/messages";
import { isStoryAudio, isWordsFile, MAX_WAV_BASE64_CHARS } from "../src/shared/neural-audio";
import { DEFAULT_SETTINGS, isSettings } from "../src/shared/settings";
const WORDS = [{ word: "Hi", startMs: 0, endMs: 200 }];
const AUDIO = { persona: "ghost", beats: [{ wav: "AAAA", words: WORDS }, null] };
describe("neural audio contract", () => {
  it("accepts the words.json format of the cache and the demo pack", () => {
    expect(isWordsFile({ v: 1, words: WORDS })).toBe(true);
    expect(isWordsFile({ v: 2, words: WORDS })).toBe(false);
    expect(isWordsFile({ v: 1, words: [{ word: "Hi", startMs: -1, endMs: 5 }] })).toBe(false);
    expect(isWordsFile({ v: 1, words: [{ word: "Hi", startMs: 0, endMs: 5, extra: 1 }] })).toBe(false);
    expect(isWordsFile({ v: 1 })).toBe(false);
  });
  it("accepts story audio with null beats and rejects malformed audio", () => {
    expect(isStoryAudio(AUDIO)).toBe(true);
    expect(isStoryAudio({ ...AUDIO, persona: "robot" })).toBe(false);
    expect(isStoryAudio({ ...AUDIO, beats: [{ wav: "", words: WORDS }] })).toBe(false);
    expect(isStoryAudio({ ...AUDIO, beats: [{ wav: "A".repeat(MAX_WAV_BASE64_CHARS + 1), words: WORDS }] })).toBe(false);
    expect(isStoryAudio({ ...AUDIO, beats: Array.from({ length: 7 }, () => null) })).toBe(false);
  });
  it("carries audio, audio requests and demo toggles in the messages", () => {
    expect(isHostMessage({ type: "audio", storyId: "s1", audio: AUDIO })).toBe(true);
    expect(isHostMessage({ type: "audio", storyId: "s1", audio: null })).toBe(true);
    expect(isHostMessage({ type: "audio", storyId: "", audio: null })).toBe(false);
    expect(isHostMessage({ type: "audio", storyId: "s1", audio: { persona: "ghost" } })).toBe(false);
    expect(isWebviewMessage({ type: "audioRequest", id: "s1" })).toBe(true);
    expect(isWebviewMessage({ type: "audioRequest", id: "" })).toBe(false);
    expect(isWebviewMessage({ type: "demo", on: true })).toBe(true);
    expect(isWebviewMessage({ type: "demo", on: "yes" })).toBe(false);
  });
  it("keeps the neural voice off by default", () => {
    expect(DEFAULT_SETTINGS.neuralVoice).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, neuralVoice: true })).toBe(true);
    const { neuralVoice: _omitted, ...without } = DEFAULT_SETTINGS;
    expect(isSettings(without)).toBe(false);
  });
});
