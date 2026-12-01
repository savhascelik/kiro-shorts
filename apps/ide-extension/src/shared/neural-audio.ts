// Neural narration audio of one story as the host posts it: per beat the WAV
// (mono, 16-bit PCM, base64) and the real word timings in ms. The same
// `<beat>.words.json` format is stored in the audio cache and in the demo
// pack. Environment-neutral: no Node or DOM imports. Guards never throw.
import type { Persona } from "@kiro-shorts/core-parser";
import { MAX_BEATS, PERSONA_IDS } from "./storyboard";
export interface WordTiming {
  word: string;
  startMs: number;
  endMs: number;
}
/** The content of `<beat>.words.json`. */
export interface WordsFile {
  v: 1;
  words: WordTiming[];
}
export interface BeatAudio {
  /** Base64 of the WAV file. */
  wav: string;
  words: WordTiming[];
}
export interface StoryAudio {
  /** The persona whose voice narrated; the audio is not used for another persona. */
  persona: Persona;
  /** One entry per storyboard beat, null where a beat has no audio. */
  beats: (BeatAudio | null)[];
}
/** Longest base64 WAV of one beat that is posted (about 8 MB of audio, far above a 160-character line). */
export const MAX_WAV_BASE64_CHARS = 12_000_000;
export const MAX_WORDS_PER_BEAT = 200;
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isMs = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
export function isWordTiming(value: unknown): value is WordTiming {
  return isObject(value) && typeof value.word === "string" && isMs(value.startMs) && isMs(value.endMs) && Object.keys(value).length === 3;
}
const areWords = (value: unknown): value is WordTiming[] =>
  Array.isArray(value) && value.length <= MAX_WORDS_PER_BEAT && value.every(isWordTiming);
/** True when `value` is a `WordsFile`. */
export function isWordsFile(value: unknown): value is WordsFile {
  return isObject(value) && value.v === 1 && areWords(value.words);
}
function isBeatAudio(value: unknown): value is BeatAudio {
  return isObject(value) && typeof value.wav === "string" && value.wav.length > 0 && value.wav.length <= MAX_WAV_BASE64_CHARS && areWords(value.words);
}
/** True when `value` is a `StoryAudio`. */
export function isStoryAudio(value: unknown): value is StoryAudio {
  if (!isObject(value) || !(PERSONA_IDS as readonly unknown[]).includes(value.persona)) return false;
  const beats = value.beats;
  return Array.isArray(beats) && beats.length <= MAX_BEATS && beats.every((beat) => beat === null || isBeatAudio(beat));
}
