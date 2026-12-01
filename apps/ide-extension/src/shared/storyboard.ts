// Storyboard of one story short: the narrator's beats, persona and mood, plus
// the code scene the short shows. Environment-neutral: no Node or DOM imports,
// and the core-parser import is type-only, so the webview bundle gains no code.
import type { Persona, Scene } from "@kiro-shorts/core-parser";
// scene-script has no dependencies, so its runtime may enter the webview bundle.
import { isSceneScript, type SceneScript } from "@kiro-shorts/scene-script";
import { NARRATION_LANGUAGES, type NarrationLanguage } from "./settings";
import { isStoryFile, type StoryFile } from "./story";
/** Same ids as core-parser's PERSONAS, listed here to keep its runtime out of the webview. */
export const PERSONA_IDS: readonly Persona[] = ["crypt-keeper", "mad-scientist", "ghost"];
export const BEAT_KINDS = ["hook", "work", "code", "result"] as const;
export type BeatKind = (typeof BEAT_KINDS)[number];
export const MOODS = ["triumphant", "eerie", "playful", "calm"] as const;
export type Mood = (typeof MOODS)[number];
/** Most characters of one beat's narration. */
export const MAX_NARRATION_CHARS = 160;
/** Most characters of a storyboard title. */
export const MAX_TITLE_CHARS = 60;
export const MIN_BEATS = 3;
export const MAX_BEATS = 6;
export const FALLBACK_REASONS = [
  "no-ai",
  "cli-missing",
  "signed-out",
  "timeout",
  "failed",
  "invalid-output",
  "restricted",
  "lm-missing",
] as const;
/** Why the template narrator wrote a short instead of Kiro CLI. */
export type FallbackReason = (typeof FALLBACK_REASONS)[number];
export interface Beat {
  kind: BeatKind;
  narration: string;
}
export interface Storyboard {
  v: 1;
  storyId: string;
  /** Episode ids of the story when it was narrated; a changed story needs a new short. */
  memberIds: string[];
  source: "ai" | "template";
  /** Model setting of an AI short; null for a template short. */
  model: string | null;
  title: string;
  language: NarrationLanguage;
  persona: Persona;
  mood: Mood;
  beats: Beat[];
  /** Index into the story's code scenes, or null. */
  codeMoment: number | null;
  /** Set on template shorts only. */
  fallbackReason: FallbackReason | null;
}
/** What the webview plays: the storyboard with its code scene, that scene's file and the scene script. */
export interface Short {
  storyboard: Storyboard;
  scene: Scene | null;
  file: StoryFile | null;
  /** One shot per storyboard beat: the narrator's (animated shorts) or the deterministic script. */
  script: SceneScript;
}
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasKeys(o: Json, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(o, key));
}
function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isIndex = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0;
const STORYBOARD_KEYS = [
  "v",
  "storyId",
  "memberIds",
  "source",
  "model",
  "title",
  "language",
  "persona",
  "mood",
  "beats",
  "codeMoment",
  "fallbackReason",
];
function isBeat(value: unknown): value is Beat {
  if (!isObject(value) || !hasKeys(value, ["kind", "narration"]) || !isOneOf(BEAT_KINDS, value.kind)) return false;
  return isString(value.narration) && value.narration.length >= 1 && value.narration.length <= MAX_NARRATION_CHARS;
}
/** True when `value` is exactly a `Storyboard`. */
export function isStoryboard(value: unknown): value is Storyboard {
  if (!isObject(value) || !hasKeys(value, STORYBOARD_KEYS) || value.v !== 1) return false;
  if (!isString(value.storyId) || value.storyId === "") return false;
  if (!Array.isArray(value.memberIds) || !value.memberIds.every(isString)) return false;
  if (value.source !== "ai" && value.source !== "template") return false;
  if (value.model !== null && !isString(value.model)) return false;
  if (!isString(value.title) || value.title.length < 1 || value.title.length > MAX_TITLE_CHARS) return false;
  if (!isOneOf(NARRATION_LANGUAGES, value.language) || !isOneOf(PERSONA_IDS, value.persona)) return false;
  if (!isOneOf(MOODS, value.mood)) return false;
  const beats = value.beats;
  if (!Array.isArray(beats) || beats.length < MIN_BEATS || beats.length > MAX_BEATS || !beats.every(isBeat)) return false;
  if (value.codeMoment !== null && !isIndex(value.codeMoment)) return false;
  if (value.source === "ai") return value.fallbackReason === null;
  return value.fallbackReason === null || isOneOf(FALLBACK_REASONS, value.fallbackReason);
}
function isCodeStep(value: unknown): boolean {
  if (!isObject(value) || !Array.isArray(value.code) || !value.code.every(isString)) return false;
  return typeof value.startLine === "number" && Number.isInteger(value.startLine);
}
/** True when `value` is a code scene with before and after steps. */
export function isCodeScene(value: unknown): value is Scene {
  if (!isObject(value) || value.kind !== "code") return false;
  const duration = value.durationInFrames;
  if (typeof duration !== "number" || !Number.isInteger(duration) || duration <= 0) return false;
  if (!isString(value.path) || !isString(value.language)) return false;
  if (value.title !== undefined && !isString(value.title)) return false;
  return isCodeStep(value.before) && isCodeStep(value.after);
}
/** True when `script` is a valid scene script for the beats of `storyboard`. */
export function isScriptOf(script: unknown, storyboard: Storyboard): script is SceneScript {
  return isSceneScript(script, storyboard.beats.map((beat) => beat.kind));
}
/** True when `value` is exactly a `Short` whose scene, if any, is a code scene and whose script fits its beats. */
export function isShort(value: unknown): value is Short {
  if (!isObject(value) || !hasKeys(value, ["storyboard", "scene", "file", "script"])) return false;
  if (!isStoryboard(value.storyboard)) return false;
  if (value.scene !== null && !isCodeScene(value.scene)) return false;
  if (value.file !== null && !isStoryFile(value.file)) return false;
  return isScriptOf(value.script, value.storyboard);
}
