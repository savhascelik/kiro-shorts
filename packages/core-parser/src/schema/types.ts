/**
 * ReelFeedManifest schema types and constants (Requirements 21, 22).
 *
 * One uniform `Reel` / `Scene` shape covers all five Reel_Kinds; the kinds
 * differ only in which optional scene fields are populated. This keeps the
 * validator (Requirement 22.7) a single pass over a uniform structure.
 */

import type { InclusionMode } from "../kiro/types.js";

/** Manifest schema version (Requirement 21.1, 22.7). */
export const SCHEMA_VERSION = 1;

/** Generator name written into every manifest (Requirement 21.1). */
export const GENERATOR_NAME = "@kiro-shorts/core-parser";

/** Maximum `narration` length in characters on a narrated scene (Requirement 22.8). */
export const MAX_NARRATION_LENGTH = 500;

/** Narrator persona of a narrated reel: its accent color, caption style, and voice. */
export type Persona = "crypt-keeper" | "mad-scientist" | "ghost";

/** All Personas. */
export const PERSONAS: readonly Persona[] = Object.freeze([
  "crypt-keeper",
  "mad-scientist",
  "ghost",
] as const);

/**
 * A scene `audioSrc`: a plain `.wav` file name with no folder, scheme, or
 * `..`, so a storyboard can never point the player at another location. The
 * studio owns the folder it is resolved against.
 */
export const AUDIO_SRC_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.wav$/;

/** Composition_Defaults: 1080x1920 (9:16) at 30 fps (Requirement 21.1, 22.7). */
export interface Composition {
  width: 1080;
  height: 1920;
  fps: 30;
}

/** The only composition values a valid manifest may carry. */
export const COMPOSITION_DEFAULTS: Readonly<Composition> = Object.freeze({
  width: 1080,
  height: 1920,
  fps: 30,
});

/** Reel_Kind, in the reel ordering of Requirement 21.8. */
export type ReelKind =
  | "commit-magic-move"
  | "bugfix-story"
  | "spec-to-code"
  | "steering-brain"
  | "hook-xray";

/** All Reel_Kinds in feed order (Requirement 21.8). */
export const REEL_KINDS: readonly ReelKind[] = Object.freeze([
  "commit-magic-move",
  "bugfix-story",
  "spec-to-code",
  "steering-brain",
  "hook-xray",
] as const);

/** Operating mode: zero-LLM Deterministic_Mode, or Narrator-written storyboard. */
export type ReelMode = "deterministic" | "narrated";

/** All Reel_Modes (Requirement 22.8, 22.9). */
export const REEL_MODES: readonly ReelMode[] = Object.freeze([
  "deterministic",
  "narrated",
] as const);

/**
 * Scene role within a reel (Requirements 21.2, 21.4, 21.6, 21.7):
 * - `problem`, `code`, `result`: bugfix-story (`code` also for commit-magic-move
 *   and spec-to-code);
 * - `requirement`, `task-progress`: spec-to-code;
 * - `steering`, `agent`: steering-brain;
 * - `hook`: hook-xray.
 */
export type SceneKind =
  | "problem"
  | "code"
  | "result"
  | "requirement"
  | "task-progress"
  | "steering"
  | "agent"
  | "hook";

/** All Scene kinds. */
export const SCENE_KINDS: readonly SceneKind[] = Object.freeze([
  "problem",
  "code",
  "result",
  "requirement",
  "task-progress",
  "steering",
  "agent",
  "hook",
] as const);

/** Hook action type carried by a `hook` scene (Requirement 21.7). */
export type HookActionType = "command" | "agent";

/** All hook action types. */
export const HOOK_ACTION_TYPES: readonly HookActionType[] = Object.freeze([
  "command",
  "agent",
] as const);

/**
 * One side of a code transition: verbatim line texts and the 1-based line
 * number of the first line. `code` has at most Max_Window_Lines entries
 * (Requirement 22.7).
 */
export interface CodeStep {
  code: string[];
  startLine: number;
}

/**
 * One scene of a reel. `kind` and `durationInFrames` are always present; the
 * remaining fields are populated per scene kind:
 * - `problem` / `result`: `title`, `text` (commit message first line for `problem`);
 * - `code`: `path`, `language` (Requirement 21.11), `before`, `after`;
 * - `requirement`: `title`, `criteria` (at most 3, Requirement 21.4);
 * - `task-progress`: `completedTasks`, `totalTasks`;
 * - `steering`: `title`, `summary`, `inclusion`, optional `fileMatchPattern`;
 * - `agent`: `title`, `summary`;
 * - `hook`: `title`, `trigger`, optional `matcher`, `actionType`, and
 *   `command` (command hooks) or `prompt` (agent hooks).
 * `narration` is valid only when the manifest `mode` is `narrated`
 * (Requirements 22.8, 22.9).
 */
export interface Scene {
  kind: SceneKind;
  /** Positive integer (Requirement 21.10). */
  durationInFrames: number;
  title?: string;
  text?: string;
  summary?: string;
  path?: string;
  language?: string;
  before?: CodeStep;
  after?: CodeStep;
  criteria?: string[];
  completedTasks?: number;
  totalTasks?: number;
  inclusion?: InclusionMode;
  fileMatchPattern?: string;
  trigger?: string;
  matcher?: string;
  actionType?: HookActionType;
  command?: string;
  prompt?: string;
  narration?: string;
  /** Narrated mode only: file name of the scene's voice clip (`AUDIO_SRC_PATTERN`). */
  audioSrc?: string;
}

/** One reel of the feed. */
export interface Reel {
  /** Deterministic, unique within the manifest (Requirement 21.9). */
  id: string;
  kind: ReelKind;
  title: string;
  /** Narrated mode only: the narrator persona. */
  persona?: Persona;
  /** Sum of the scene durations (Requirement 21.10). */
  durationInFrames: number;
  scenes: Scene[];
}

/** The typed JSON payload consumed by the web studio (Requirement 21.1). */
export interface ReelFeedManifest {
  schemaVersion: typeof SCHEMA_VERSION;
  mode: ReelMode;
  generator: typeof GENERATOR_NAME;
  composition: Composition;
  /** Input source description. */
  source: string;
  reels: Reel[];
}
