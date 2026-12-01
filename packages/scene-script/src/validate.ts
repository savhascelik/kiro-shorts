// Strict checks of scene scripts. Every object must have exactly its keys,
// every word must come from the vocabulary and every number must be an
// integer in range. A shot is checked against the kind of its beat: only the
// code beat's shot may show the code window, and with `requireCode` it must
// show exactly one. `shotIssues` lists what failed, path by path, for the
// narrator's repair round. Never throws.
import type { SceneScript, Shot } from "./types";
import {
  camera,
  castCue,
  effectCue,
  hasKeys,
  keysOk,
  propCue,
  report,
  textOk,
  wordOk,
  type Issues,
  type SafeText,
} from "./validate-cues";
import {
  MAX_CAST,
  MAX_EFFECTS,
  MAX_HEADLINE_CHARS,
  MAX_PROPS,
  MAX_SEED_CHARS,
  MAX_SHOTS,
  SCENE_SCRIPT_VERSION,
  SET_IDS,
  type BeatKind,
} from "./vocabulary";
export type { SafeText } from "./validate-cues";
export interface ShotsContext {
  /** Kinds of the storyboard beats, one shot each. */
  beats: readonly BeatKind[];
  isSafeText: SafeText;
  /** The code beat's shot must show exactly one code window (reply checks); default false: at most one. */
  requireCode?: boolean;
}
/** Most issues `shotIssues` returns. */
export const MAX_ISSUES = 12;
/** Longest issue `shotIssues` returns, in characters. */
export const MAX_ISSUE_CHARS = 160;
const SHOT_KEYS = ["set", "camera", "cast", "props", "effects", "headline"] as const;
/** Each entry of `value` through `check`, or null when it is not an array of at most `max` valid entries. */
function listOf<T>(value: unknown, max: number, path: string, issues: Issues, check: (entry: unknown, path: string) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) {
    report(issues, path, `must be an array of at most ${max} entries`);
    return null;
  }
  const out: T[] = [];
  let ok = true;
  for (let i = 0; i < value.length; i += 1) {
    const checked = check(value[i], `${path}[${i}]`);
    if (checked === null) ok = false;
    else out.push(checked);
  }
  return ok ? out : null;
}
const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;
function codeWindowsOk(windows: number, beat: BeatKind, requireCode: boolean, path: string, issues: Issues): boolean {
  if (beat !== "code") {
    if (windows === 0) return true;
    report(issues, path, `"code-window" belongs only in the shot of the "code" beat`);
    return false;
  }
  if (windows > 1) {
    report(issues, path, `at most one "code-window"`);
    return false;
  }
  if (requireCode && windows === 0) {
    report(issues, path, `the shot of the "code" beat needs exactly one "code-window"`);
    return false;
  }
  return true;
}
function checkShot(value: unknown, beat: BeatKind, isSafeText: SafeText, requireCode: boolean, path: string, issues: Issues): Shot | null {
  if (!keysOk(value, SHOT_KEYS, path, issues)) return null;
  const setOk = wordOk(SET_IDS, value.set, `${path}.set`, issues);
  const cam = camera(value.camera, `${path}.camera`, issues);
  const cast = listOf(value.cast, MAX_CAST, `${path}.cast`, issues, (entry, at) => castCue(entry, at, issues));
  const props = listOf(value.props, MAX_PROPS, `${path}.props`, issues, (entry, at) => propCue(entry, at, issues, isSafeText));
  const effects = listOf(value.effects, MAX_EFFECTS, `${path}.effects`, issues, (entry, at) => effectCue(entry, at, issues));
  const headlineOk = textOk(value.headline, MAX_HEADLINE_CHARS, isSafeText, `${path}.headline`, issues);
  let ok = setOk && headlineOk;
  if (cast !== null && (!unique(cast.map((cue) => cue.who)) || !unique(cast.map((cue) => cue.at)))) {
    report(issues, `${path}.cast`, "each who and each at may appear only once");
    ok = false;
  }
  if (props !== null) {
    const windows = props.filter((prop) => prop.kind === "code-window").length;
    ok = codeWindowsOk(windows, beat, requireCode, `${path}.props`, issues) && ok;
  }
  if (!ok || cam === null || cast === null || props === null || effects === null) return null;
  return { set: value.set as Shot["set"], camera: cam, cast, props, effects, headline: value.headline as string | null };
}
/** A fresh copy of `value` when it is a valid shot for a beat of kind `beat`, else null. */
export function validateShot(value: unknown, beat: BeatKind, isSafeText: SafeText, requireCode = false): Shot | null {
  try {
    return checkShot(value, beat, isSafeText, requireCode, "shot", null);
  } catch {
    return null;
  }
}
const beatsOk = (beats: readonly BeatKind[]): boolean => beats.length >= 1 && beats.length <= MAX_SHOTS;
/**
 * One entry per beat: the valid shot, or null for an invalid one. Null when
 * `value` is not an array with exactly one entry per beat.
 */
export function validateShots(value: unknown, ctx: ShotsContext): (Shot | null)[] | null {
  const { beats } = ctx;
  if (!Array.isArray(value) || !beatsOk(beats) || value.length !== beats.length) return null;
  const requireCode = ctx.requireCode === true;
  return value.map((shot: unknown, index) => validateShot(shot, beats[index] ?? "work", ctx.isSafeText, requireCode));
}
const clip = (issue: string): string => (issue.length <= MAX_ISSUE_CHARS ? issue : `${issue.slice(0, MAX_ISSUE_CHARS - 3)}...`);
/**
 * What is wrong with `value` as the shots of `ctx.beats`, path by path (at
 * most MAX_ISSUES, each at most MAX_ISSUE_CHARS long); empty when every shot
 * is valid. Never throws.
 */
export function shotIssues(value: unknown, ctx: ShotsContext): string[] {
  try {
    const { beats } = ctx;
    const issues: string[] = [];
    if (!beatsOk(beats)) report(issues, "shots", `the storyboard must have 1 to ${MAX_SHOTS} beats`);
    else if (!Array.isArray(value)) report(issues, "shots", `must be an array of ${beats.length} shots, one per beat`);
    else if (value.length !== beats.length) report(issues, "shots", `must have ${beats.length} shots, one per beat, not ${value.length}`);
    else {
      const requireCode = ctx.requireCode === true;
      value.forEach((shot: unknown, index) => {
        if (issues.length < MAX_ISSUES) checkShot(shot, beats[index] ?? "work", ctx.isSafeText, requireCode, `shots[${index}]`, issues);
      });
    }
    return issues.slice(0, MAX_ISSUES).map(clip);
  } catch {
    return ["shots: could not be checked"];
  }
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
