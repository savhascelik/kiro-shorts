// The timeline of a pack short: one entry per beat (the code beat is dropped
// when the short has no scene), as long as the beat's neural audio plus a
// short pause, with the karaoke word spans in local frames taken from the
// word times of the audio. Without audio a beat is timed from its word count,
// and the spans are spread over it like the extension's template timing.
import { REEL_FPS, wordSpans, type WordSpan } from "@kiro-shorts/reel-player";
import type { AudioTrack } from "@kiro-shorts/reel-player";
import type { BeatAudio, BeatKind, PackShort } from "./pack-types";

/** Frames kept after the last word of a beat, so the line lands before the cut. */
export const PAUSE_FRAMES = 24;
/** Shortest beat. */
export const MIN_BEAT_FRAMES = 90;
/** Spoken words per second assumed for a beat without audio. */
const SILENT_WPS = 2.4;

export interface ShowcaseEntry {
  kind: BeatKind;
  /** Index in the storyboard beats, and of its shot in the scene script. */
  beat: number;
  from: number;
  durationInFrames: number;
  narration: string;
  spans: WordSpan[];
}

export interface ShowcaseTimeline {
  entries: ShowcaseEntry[];
  durationInFrames: number;
  /** One track per beat that has audio, in its entry's slot. */
  tracks: AudioTrack[];
}

const framesOf = (ms: number): number => Math.round((ms / 1000) * REEL_FPS);

function spansOf(narration: string, audio: BeatAudio | undefined, durationInFrames: number): WordSpan[] {
  if (audio === undefined) return wordSpans(narration, durationInFrames);
  return audio.words.map((word) => {
    const from = framesOf(word.startMs);
    return { word: word.word, from, to: Math.max(from + 1, framesOf(word.endMs)) };
  });
}

/** Builds the timeline; `audio[i]` belongs to beat i, and `null` means the short plays silently. */
export function buildShowcaseTimeline(record: PackShort, audio: readonly BeatAudio[] | null): ShowcaseTimeline {
  const entries: ShowcaseEntry[] = [];
  const tracks: AudioTrack[] = [];
  let from = 0;
  record.storyboard.beats.forEach((beat, index) => {
    if (beat.kind === "code" && record.scene === null) return;
    const beatAudio = audio?.[index];
    const words = beat.narration.split(/\s+/).filter(Boolean).length;
    const spoken = beatAudio === undefined ? Math.round((words / SILENT_WPS) * REEL_FPS) : Math.ceil(framesOf(beatAudio.durationMs));
    const durationInFrames = Math.max(MIN_BEAT_FRAMES, spoken + PAUSE_FRAMES);
    entries.push({ kind: beat.kind, beat: index, from, durationInFrames, narration: beat.narration, spans: spansOf(beat.narration, beatAudio, durationInFrames) });
    if (beatAudio !== undefined) tracks.push({ src: beatAudio.src, from, durationInFrames: Math.min(durationInFrames, Math.ceil(framesOf(beatAudio.durationMs)) + 1) });
    from += durationInFrames;
  });
  return { entries, durationInFrames: from, tracks };
}
