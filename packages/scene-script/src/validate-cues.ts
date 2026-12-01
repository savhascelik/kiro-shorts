// Checks of the cues inside a shot: the camera, cast, prop and effect cues.
// Each check returns a fresh copy of a valid cue, or null. When `issues` is
// an array, every failed rule also pushes one short issue that names its
// path, such as `shots[1].props[0].kind: "x" is not in the vocabulary`. A
// value is echoed only when it is a short vocabulary-like word, so an issue
// never repeats free text from the reply.
import { isSceneText } from "./safe-text";
import type { CameraCue, CastCue, EffectCue, PropCue } from "./types";
import {
  ACTIONS,
  CAMERA_MOVES,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  MAX_CUE_DURATION,
  MAX_CUE_FRAME,
  MAX_LABEL_CHARS,
  POSITIONS,
  PROP_KINDS,
  STAT_PROPS,
  STATS,
  type Action,
  type CameraMove,
  type CastId,
  type EffectKind,
  type Entrance,
  type Expression,
  type Position,
  type PropKind,
  type Stat,
} from "./vocabulary";
/** Extra check of on-screen text, such as "secret redaction leaves it unchanged". */
export type SafeText = (text: string) => boolean;
/** Where failed rules are reported; null when only the verdict matters. */
export type Issues = string[] | null;
type Json = Record<string, unknown>;
const ECHO = /^[a-z0-9-]{1,24}$/;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function hasKeys(value: unknown, keys: readonly string[]): value is Json {
  if (!isObject(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}
export function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}
/** `value` quoted when it is a short lowercase word, else "an invalid value". */
export function shown(value: unknown): string {
  return typeof value === "string" && ECHO.test(value) ? `"${value}"` : "an invalid value";
}
export function report(issues: Issues, path: string, message: string): void {
  issues?.push(`${path}: ${message}`);
}
/** True when `value` is an object with exactly `keys`; else reports it. */
export function keysOk(value: unknown, keys: readonly string[], path: string, issues: Issues): value is Json {
  if (hasKeys(value, keys)) return true;
  report(issues, path, `must be an object with exactly the keys ${keys.join(", ")}`);
  return false;
}
/** True when `value` is one of `values`; else reports it. */
export function wordOk<T extends string>(values: readonly T[], value: unknown, path: string, issues: Issues): value is T {
  if (isOneOf(values, value)) return true;
  report(issues, path, `${shown(value)} is not in the vocabulary`);
  return false;
}
function intOk(value: unknown, min: number, max: number, path: string, issues: Issues): boolean {
  if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) return true;
  report(issues, path, `must be an integer from ${min} to ${max}`);
  return false;
}
const frameOk = (value: unknown, path: string, issues: Issues): boolean => intOk(value, 0, MAX_CUE_FRAME, path, issues);
const durationOk = (value: unknown, path: string, issues: Issues): boolean => intOk(value, 1, MAX_CUE_DURATION, path, issues);
/** True when `value` is null or safe on-screen text of at most `max` characters; else reports it. */
export function textOk(value: unknown, max: number, isSafeText: SafeText, path: string, issues: Issues): boolean {
  if (value === null || (isSceneText(value, max) && isSafeText(value as string))) return true;
  report(issues, path, `must be null or 1 to ${max} plain characters (letters, digits, spaces and . , ! ? ' -)`);
  return false;
}
/** True when every entry is true (every check has already run and reported). */
const all = (checks: readonly boolean[]): boolean => checks.every(Boolean);
export function camera(value: unknown, path: string, issues: Issues): CameraCue | null {
  if (!keysOk(value, ["move", "from", "durationInFrames"], path, issues)) return null;
  const { move, from, durationInFrames } = value;
  const ok = all([
    wordOk(CAMERA_MOVES, move, `${path}.move`, issues),
    frameOk(from, `${path}.from`, issues),
    durationOk(durationInFrames, `${path}.durationInFrames`, issues),
  ]);
  return ok ? { move: move as CameraMove, from: from as number, durationInFrames: durationInFrames as number } : null;
}
export function castCue(value: unknown, path: string, issues: Issues): CastCue | null {
  if (!keysOk(value, ["who", "at", "enter", "action", "expression", "from"], path, issues)) return null;
  const { who, at, enter, action, expression, from } = value;
  const ok = all([
    wordOk(CAST_IDS, who, `${path}.who`, issues),
    wordOk(POSITIONS, at, `${path}.at`, issues),
    wordOk(ENTRANCES, enter, `${path}.enter`, issues),
    wordOk(ACTIONS, action, `${path}.action`, issues),
    wordOk(EXPRESSIONS, expression, `${path}.expression`, issues),
    frameOk(from, `${path}.from`, issues),
  ]);
  if (!ok) return null;
  return {
    who: who as CastId,
    at: at as Position,
    enter: enter as Entrance,
    action: action as Action,
    expression: expression as Expression,
    from: from as number,
  };
}
function statOk(kind: PropKind, stat: unknown, path: string, issues: Issues): boolean {
  if (!STAT_PROPS.includes(kind)) {
    if (stat === null) return true;
    report(issues, path, `must be null for "${kind}"`);
    return false;
  }
  if (stat === null) {
    report(issues, path, `is required for "${kind}"`);
    return false;
  }
  return wordOk(STATS, stat, path, issues);
}
export function propCue(value: unknown, path: string, issues: Issues, isSafeText: SafeText): PropCue | null {
  if (!keysOk(value, ["kind", "at", "from", "stat", "label"], path, issues)) return null;
  const { kind, at, from, stat, label } = value;
  const kindOk = wordOk(PROP_KINDS, kind, `${path}.kind`, issues);
  const ok = all([
    kindOk,
    wordOk(POSITIONS, at, `${path}.at`, issues),
    frameOk(from, `${path}.from`, issues),
    kindOk && statOk(kind as PropKind, stat, `${path}.stat`, issues),
    textOk(label, MAX_LABEL_CHARS, isSafeText, `${path}.label`, issues),
  ]);
  if (!ok) return null;
  return { kind: kind as PropKind, at: at as Position, from: from as number, stat: stat as Stat | null, label: label as string | null };
}
export function effectCue(value: unknown, path: string, issues: Issues): EffectCue | null {
  if (!keysOk(value, ["kind", "from", "durationInFrames"], path, issues)) return null;
  const { kind, from, durationInFrames } = value;
  const ok = all([
    wordOk(EFFECT_KINDS, kind, `${path}.kind`, issues),
    frameOk(from, `${path}.from`, issues),
    durationOk(durationInFrames, `${path}.durationInFrames`, issues),
  ]);
  return ok ? { kind: kind as EffectKind, from: from as number, durationInFrames: durationInFrames as number } : null;
}
