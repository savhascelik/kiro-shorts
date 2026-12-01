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
export const MIN_BEAT_FRAMES = 90;
export const MAX_BEAT_FRAMES = 300;
/** A code beat stays long enough for the Magic Move to play. */
export const MIN_CODE_FRAMES = 180;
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
/** Builds the timeline of `storyboard`; a code beat is dropped when the short has no scene. */
export function buildStoryTimeline(storyboard: Storyboard, hasScene: boolean): StoryTimeline {
  const entries: StoryEntry[] = [];
  let from = 0;
  for (const [index, beat] of storyboard.beats.entries()) {
    if (beat.kind === "code" && !hasScene) continue;
    const durationInFrames = beatFrames(beat.narration, storyboard.persona, beat.kind);
    entries.push({
      kind: beat.kind,
      beat: index,
      from,
      durationInFrames,
      narration: beat.narration,
      spans: wordSpans(beat.narration, durationInFrames),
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
