// Strict checks of scene scripts. Every object must have exactly its keys,
// every word must come from the vocabulary and every number must be an
// integer in range. A shot is checked against the kind of its beat: only the
// code beat's shot may show the code window. Never throws.
import { isSceneText } from "./safe-text";
import type { CameraCue, CastCue, EffectCue, PropCue, SceneScript, Shot } from "./types";
import {
  ACTIONS,
  CAMERA_MOVES,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  MAX_CAST,
  MAX_CUE_DURATION,
  MAX_CUE_FRAME,
  MAX_EFFECTS,
  MAX_HEADLINE_CHARS,
  MAX_LABEL_CHARS,
  MAX_PROPS,
  MAX_SEED_CHARS,
  MAX_SHOTS,
  POSITIONS,
  PROP_KINDS,
  SCENE_SCRIPT_VERSION,
  SET_IDS,
  STAT_PROPS,
  STATS,
  type BeatKind,
} from "./vocabulary";
/** Extra check of on-screen text, such as "secret redaction leaves it unchanged". */
export type SafeText = (text: string) => boolean;
export interface ShotsContext {
  /** Kinds of the storyboard beats, one shot each. */
  beats: readonly BeatKind[];
  isSafeText: SafeText;
}
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasKeys(value: unknown, keys: readonly string[]): value is Json {
  if (!isObject(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}
function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}
const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isFrame = (value: unknown): value is number => isInt(value, 0, MAX_CUE_FRAME);
const isDuration = (value: unknown): value is number => isInt(value, 1, MAX_CUE_DURATION);
function isText(value: unknown, max: number, isSafeText: SafeText): boolean {
  return value === null || (isSceneText(value, max) && isSafeText(value));
}
function camera(value: unknown): CameraCue | null {
  if (!hasKeys(value, ["move", "from", "durationInFrames"])) return null;
  const { move, from, durationInFrames } = value;
  if (!isOneOf(CAMERA_MOVES, move) || !isFrame(from) || !isDuration(durationInFrames)) return null;
  return { move, from, durationInFrames };
}
function castCue(value: unknown): CastCue | null {
  if (!hasKeys(value, ["who", "at", "enter", "action", "expression", "from"])) return null;
  const { who, at, enter, action, expression, from } = value;
  if (!isOneOf(CAST_IDS, who) || !isOneOf(POSITIONS, at) || !isOneOf(ENTRANCES, enter)) return null;
  if (!isOneOf(ACTIONS, action) || !isOneOf(EXPRESSIONS, expression) || !isFrame(from)) return null;
  return { who, at, enter, action, expression, from };
}
function propCue(value: unknown, isSafeText: SafeText): PropCue | null {
  if (!hasKeys(value, ["kind", "at", "from", "stat", "label"])) return null;
  const { kind, at, from, stat, label } = value;
  if (!isOneOf(PROP_KINDS, kind) || !isOneOf(POSITIONS, at) || !isFrame(from)) return null;
  if (STAT_PROPS.includes(kind) ? !isOneOf(STATS, stat) : stat !== null) return null;
  if (!isText(label, MAX_LABEL_CHARS, isSafeText)) return null;
  return { kind, at, from, stat: stat as PropCue["stat"], label: label as string | null };
}
function effectCue(value: unknown): EffectCue | null {
  if (!hasKeys(value, ["kind", "from", "durationInFrames"])) return null;
  const { kind, from, durationInFrames } = value;
  if (!isOneOf(EFFECT_KINDS, kind) || !isFrame(from) || !isDuration(durationInFrames)) return null;
  return { kind, from, durationInFrames };
}
/** Each entry of `value` through `check`, or null when it is not an array of at most `max` valid entries. */
function listOf<T>(value: unknown, max: number, check: (entry: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const out: T[] = [];
  for (const entry of value) {
    const checked = check(entry);
    if (checked === null) return null;
    out.push(checked);
  }
  return out;
}
const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;
function checkShot(value: unknown, beat: BeatKind, isSafeText: SafeText): Shot | null {
  if (!hasKeys(value, ["set", "camera", "cast", "props", "effects", "headline"])) return null;
  if (!isOneOf(SET_IDS, value.set)) return null;
  const cam = camera(value.camera);
  const cast = listOf(value.cast, MAX_CAST, castCue);
  const props = listOf(value.props, MAX_PROPS, (entry) => propCue(entry, isSafeText));
  const effects = listOf(value.effects, MAX_EFFECTS, effectCue);
  if (cam === null || cast === null || props === null || effects === null) return null;
  if (!unique(cast.map((cue) => cue.who)) || !unique(cast.map((cue) => cue.at))) return null;
  const windows = props.filter((prop) => prop.kind === "code-window").length;
  if (windows > (beat === "code" ? 1 : 0)) return null;
  if (!isText(value.headline, MAX_HEADLINE_CHARS, isSafeText)) return null;
  return { set: value.set, camera: cam, cast, props, effects, headline: value.headline as string | null };
}
/** A fresh copy of `value` when it is a valid shot for a beat of kind `beat`, else null. */
export function validateShot(value: unknown, beat: BeatKind, isSafeText: SafeText): Shot | null {
  try {
    return checkShot(value, beat, isSafeText);
  } catch {
    return null;
  }
}
/**
 * One entry per beat: the valid shot, or null for an invalid one. Null when
 * `value` is not an array with exactly one entry per beat.
 */
export function validateShots(value: unknown, ctx: ShotsContext): (Shot | null)[] | null {
  const { beats } = ctx;
  if (!Array.isArray(value) || beats.length < 1 || beats.length > MAX_SHOTS || value.length !== beats.length) return null;
  return value.map((shot: unknown, index) => validateShot(shot, beats[index] ?? "work", ctx.isSafeText));
}
/** True when `value` is exactly a v1 scene script with one valid shot for each of `beats`. */
export function isSceneScript(value: unknown, beats: readonly BeatKind[]): value is SceneScript {
  try {
    if (!hasKeys(value, ["v", "seed", "shots"]) || value.v !== SCENE_SCRIPT_VERSION) return false;
    if (typeof value.seed !== "string" || value.seed.length < 1 || value.seed.length > MAX_SEED_CHARS) return false;
    const shots = validateShots(value.shots, { beats, isSafeText: () => true });
    return shots !== null && shots.every((shot) => shot !== null);
  } catch {
    return false;
  }
}
