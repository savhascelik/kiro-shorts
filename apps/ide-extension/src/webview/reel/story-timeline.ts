// The timeline of a story short: one entry per storyboard beat (the code
// beat is dropped when the short has no scene), long enough
// for the persona to speak its narration, with the karaoke word spans of
// that narration. Pure and deterministic: identical input, identical timeline.
import type { Persona } from "@kiro-shorts/core-parser";
import { REEL_FPS, wordSpans, type WordSpan } from "@kiro-shorts/reel-player";
import type { BeatKind, Storyboard } from "../../shared/storyboard";
/** Spoken words per second of each persona (matches its speech rate). */
export const WPS: Readonly<Record<Persona, number>> = Object.freeze({
  "crypt-keeper": 2.3,
  "mad-scientist": 2.9,
  ghost: 2.1,
});
/** Frames added to every beat so the line can land before the cut. */
export const BEAT_PAD_FRAMES = 30;
/** Frames of each persona's lead and sentence gap (its voice's `leadMs + gapMs` at 30 fps). */
export const PAUSE_FRAMES: Readonly<Record<Persona, number>> = Object.freeze({
  "crypt-keeper": 21,
  "mad-scientist": 5,
  ghost: 30,
});
/** Frames of silence before neural narration starts, so the line lands after the cut. */
export const NEURAL_LEAD_FRAMES = 6;
/** Frames that follow the end of neural narration before the next beat. */
export const NEURAL_TAIL_FRAMES = 18;
/** Longest beat of a short with neural narration (its lines can run past 10 s). */
export const MAX_NEURAL_BEAT_FRAMES = 450;
export const MIN_BEAT_FRAMES = 90;
export const MAX_BEAT_FRAMES = 300;
/** A code beat stays long enough for the Magic Move to play. */
export const MIN_CODE_FRAMES = 180;
/** What the timeline needs of one beat's neural audio: its length and the real word timings (ms). */
export interface BeatTiming {
  durationMs: number;
  words: readonly { word: string; startMs: number; endMs: number }[];
}
export interface StoryEntry {
  kind: BeatKind;
  /** Index of the beat in `storyboard.beats`, and of its shot in the scene script. */
  beat: number;
  /** First frame of the entry in the short. */
  from: number;
  durationInFrames: number;
  narration: string;
  /** Karaoke timing of `narration`, in local frames of the entry. */
  spans: WordSpan[];
}
export interface StoryTimeline {
  entries: StoryEntry[];
  /** Sum of the entry durations. */
  durationInFrames: number;
}
function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}
/** Frames of one beat: speaking time plus padding and pauses, clamped to [90, 300] (code: [180, 300]). */
export function beatFrames(narration: string, persona: Persona, kind: BeatKind): number {
  const speaking = Math.round((wordCount(narration) / WPS[persona]) * REEL_FPS);
  const spoken = speaking + BEAT_PAD_FRAMES + PAUSE_FRAMES[persona];
  const min = kind === "code" ? MIN_CODE_FRAMES : MIN_BEAT_FRAMES;
  return Math.min(MAX_BEAT_FRAMES, Math.max(min, spoken));
}
/** Frames of a beat with neural audio: the lead, the audio and the tail, never below the system-voice minimum. */
export function neuralBeatFrames(timing: BeatTiming, kind: BeatKind): number {
  const spoken = Math.ceil((timing.durationMs / 1000) * REEL_FPS) + NEURAL_LEAD_FRAMES + NEURAL_TAIL_FRAMES;
  const min = kind === "code" ? MIN_CODE_FRAMES : MIN_BEAT_FRAMES;
  return Math.min(MAX_NEURAL_BEAT_FRAMES, Math.max(min, spoken));
}
/**
 * Karaoke spans from the real word timings. When the audio has as many words
 * as the narration, the narration's own words are shown (digits stay digits).
 */
export function neuralSpans(narration: string, timing: BeatTiming): WordSpan[] {
  const own = narration.split(/\s+/).filter((word) => word !== "");
  const shown = own.length === timing.words.length ? own : timing.words.map((word) => word.word);
  let previous = NEURAL_LEAD_FRAMES;
  return timing.words.map((word, index) => {
    const from = Math.max(previous, NEURAL_LEAD_FRAMES + Math.round((word.startMs / 1000) * REEL_FPS));
    const to = Math.max(from + 1, NEURAL_LEAD_FRAMES + Math.round((word.endMs / 1000) * REEL_FPS));
    previous = from;
    return { word: shown[index] ?? word.word, from, to };
  });
}
/**
 * Builds the timeline of `storyboard`; a code beat is dropped when the short has no scene.
 * `neural` holds the timing of each beat's neural audio (null: system voice for that beat).
 */
export function buildStoryTimeline(
  storyboard: Storyboard,
  hasScene: boolean,
  neural: readonly (BeatTiming | null)[] | null = null,
): StoryTimeline {
  const entries: StoryEntry[] = [];
  let from = 0;
  for (const [index, beat] of storyboard.beats.entries()) {
    if (beat.kind === "code" && !hasScene) continue;
    const timing = neural?.[index] ?? null;
    const durationInFrames =
      timing === null ? beatFrames(beat.narration, storyboard.persona, beat.kind) : neuralBeatFrames(timing, beat.kind);
    entries.push({
      kind: beat.kind,
      beat: index,
      from,
      durationInFrames,
      narration: beat.narration,
      spans: timing === null ? wordSpans(beat.narration, durationInFrames) : neuralSpans(beat.narration, timing),
    });
    from += durationInFrames;
  }
  return { entries, durationInFrames: from };
}
/** Index of the entry that holds `frame`; the last entry for frames past the end. */
export function entryIndexAt(entries: readonly StoryEntry[], frame: number): number {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry !== undefined && frame >= entry.from) return i;
  }
  return 0;
}
