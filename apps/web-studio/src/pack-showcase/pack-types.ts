// The demo pack as the static showcase reads it (showcase/demo-pack/): a
// manifest, one StoredShort record per story, and per beat a WAV with the word
// times of its narration. The record shapes mirror
// apps/ide-extension/src/shared/stored-short.ts (apps never import apps), so
// this file is small duplicated glue; unifying it in a package is a follow-up.
import type { Persona, Scene } from "@kiro-shorts/core-parser";
import type { SceneScript } from "@kiro-shorts/scene-script";

export type BeatKind = "hook" | "work" | "code" | "result";
export type Mood = "triumphant" | "eerie" | "playful" | "calm";

export interface PackBeat {
  kind: BeatKind;
  narration: string;
}

export interface PackStoryboard {
  v: 1;
  storyId: string;
  memberIds: string[];
  source: "ai" | "template";
  model: string | null;
  title: string;
  language: string;
  persona: Persona;
  mood: Mood;
  beats: PackBeat[];
  codeMoment: number | null;
  fallbackReason: string | null;
}

export interface PackCardFile {
  status: "A" | "M" | "D" | "R";
  path: string;
  line: number | null;
  added: number;
  removed: number;
}

export interface PackCard {
  id: string;
  kind: "workflow-run" | "session";
  title: string;
  startedAt: number;
  endedAt: number;
  turns: number;
  steps: number;
  complete: boolean;
  files: PackCardFile[];
  totals: { files: number; added: number; removed: number } | null;
  testRuns: { passed: number; failed: number };
  short: "none" | "writing" | "ready";
  narrator: "ai" | "template" | null;
  notice: string | null;
}

/** One record of `shorts/<storyId>.json`. */
export interface PackShort {
  v: 2;
  storyboard: PackStoryboard;
  card: PackCard;
  scene: Scene | null;
  file: PackCardFile | null;
  folder: { key: string; name: string };
  savedAt: number;
  script: SceneScript | null;
}

export interface PackManifestEntry {
  storyId: string;
  file: string;
  curated?: boolean;
}

export interface PackManifest {
  v: 1;
  shorts: PackManifestEntry[];
}

/** One spoken word of a beat, in milliseconds from the start of its WAV. */
export interface PackWord {
  word: string;
  startMs: number;
  endMs: number;
}

export interface PackWords {
  v: 1;
  words: PackWord[];
}

/** A short of the pack with its manifest flags. */
export interface LoadedShort {
  storyId: string;
  curated: boolean;
  record: PackShort;
}

/** The audio of one beat: where the WAV plays from, how long it is and when each word is spoken. */
export interface BeatAudio {
  src: string;
  durationMs: number;
  words: PackWord[];
}
