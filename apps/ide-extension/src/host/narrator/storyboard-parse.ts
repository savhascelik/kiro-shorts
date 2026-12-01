// Reads the narrator's reply: the JSON value in Kiro CLI output, then a
// strict check of the storyboard it holds. Anything unexpected is rejected
// (fail closed), so only short, speakable, secret-free lines reach the voice.
// The scenes of an animated reply are checked shot by shot instead: a bad
// shot is dropped, never the storyboard.
import { redactSecrets, type Persona } from "@kiro-shorts/core-parser";
import { shotIssues, validateShots, type Shot } from "@kiro-shorts/scene-script";
import type { NarrationLanguage } from "../../shared/settings";
import {
  BEAT_KINDS,
  MAX_BEATS,
  MAX_NARRATION_CHARS,
  MAX_TITLE_CHARS,
  MIN_BEATS,
  MOODS,
  PERSONA_IDS,
  type Beat,
  type Mood,
  type Storyboard,
} from "../../shared/storyboard";
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const FENCED_JSON = /```json[^\S\n]*\n([\s\S]*?)```/g;
/** Characters and words a spoken line must not contain. */
export const UNSPEAKABLE = /https?:|`|[{}<>\\/]|\[REDACTED\]|=>/;
/** Keys of the object the narrator replies with; an animated reply also has SCENES_KEY. */
export const REPLY_KEYS = ["title", "language", "persona", "mood", "beats", "codeMoment"];
export const SCENES_KEY = "scenes";
function parse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
/**
 * The JSON value in CLI output: the whole output when it is JSON, else the
 * last fenced json block, else first `{` to last `}`; undefined when none.
 */
export function extractJson(stdout: string): unknown {
  const text = stdout.replace(ANSI, "");
  const whole = parse(text.trim());
  if (whole !== undefined) return whole;
  const fenced = [...text.matchAll(FENCED_JSON)];
  const last = fenced[fenced.length - 1];
  if (last !== undefined) return parse(last[1] ?? "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start === -1 || end <= start ? undefined : parse(text.slice(start, end + 1));
}
export interface ReplyContext {
  storyId: string;
  memberIds: readonly string[];
  model: string | null;
  language: NarrationLanguage;
  /** Number of code scenes the story has; codeMoment must index one. */
  hunkCount: number;
}
/**
 * A usable reply: the storyboard and its checked shots, one per beat (null
 * for an invalid shot), or `shots: null` when the reply has no scenes or
 * not exactly one per beat. `issues` says what is wrong with the scenes it
 * has (empty when they are all valid or there are none).
 */
export type ReplyCheck = { ok: true; storyboard: Storyboard; shots: (Shot | null)[] | null; issues: string[] } | { ok: false };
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
/** `text` comes out of secret redaction unchanged. */
export function isClean(text: string): boolean {
  const result = redactSecrets(text);
  return result.ok && result.text === text;
}
/** True when `text` is a speakable narration line. */
export function isSpeakable(text: string): boolean {
  return text.trim().length >= 1 && text.length <= MAX_NARRATION_CHARS && !UNSPEAKABLE.test(text) && isClean(text);
}
function isTitle(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() === "" || value.length > MAX_TITLE_CHARS) return false;
  return !/[\r\n]/.test(value) && isClean(value);
}
function beatsOf(value: unknown): Beat[] | null {
  if (!Array.isArray(value) || value.length < MIN_BEATS || value.length > MAX_BEATS) return null;
  const beats: Beat[] = [];
  for (const [index, beat] of value.entries()) {
    if (!isObject(beat) || !hasKeys(beat, ["kind", "narration"]) || !isOneOf(BEAT_KINDS, beat.kind)) return null;
    if (typeof beat.narration !== "string" || !isSpeakable(beat.narration)) return null;
    const first = index === 0;
    const last = index === value.length - 1;
    if ((beat.kind === "hook") !== first || (beat.kind === "result") !== last) return null;
    beats.push({ kind: beat.kind, narration: beat.narration });
  }
  return beats.filter((beat) => beat.kind === "code").length <= 1 ? beats : null;
}
function codeMomentOf(value: unknown, hasCodeBeat: boolean, hunkCount: number): number | null | undefined {
  if (value === null) return hasCodeBeat ? undefined : null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= hunkCount) return undefined;
  return value;
}
/**
 * The storyboard and scene shots in a parsed narrator reply, or `{ ok: false }`
 * on any deviation of the storyboard. Shot labels and headlines must also
 * come out of secret redaction unchanged, and the code beat's shot needs
 * exactly one code window.
 */
export function validateAiReply(value: unknown, ctx: ReplyContext): ReplyCheck {
  if (!isObject(value)) return { ok: false };
  const scenes = Object.prototype.hasOwnProperty.call(value, SCENES_KEY);
  if (!hasKeys(value, scenes ? [...REPLY_KEYS, SCENES_KEY] : REPLY_KEYS)) return { ok: false };
  const storyboard = storyboardOf(value, ctx);
  if (storyboard === null) return { ok: false };
  if (!scenes) return { ok: true, storyboard, shots: null, issues: [] };
  const shotsCtx = { beats: storyboard.beats.map((beat) => beat.kind), isSafeText: isClean, requireCode: true };
  const shots = validateShots(value[SCENES_KEY], shotsCtx);
  const issues = shots === null || shots.includes(null) ? shotIssues(value[SCENES_KEY], shotsCtx) : [];
  return { ok: true, storyboard, shots, issues };
}
function storyboardOf(value: Json, ctx: ReplyContext): Storyboard | null {
  if (!isTitle(value.title) || value.language !== ctx.language) return null;
  if (!isOneOf<Persona>(PERSONA_IDS, value.persona) || !isOneOf<Mood>(MOODS, value.mood)) return null;
  const beats = beatsOf(value.beats);
  if (beats === null) return null;
  const codeMoment = codeMomentOf(value.codeMoment, beats.some((beat) => beat.kind === "code"), ctx.hunkCount);
  if (codeMoment === undefined) return null;
  return {
    v: 1,
    storyId: ctx.storyId,
    memberIds: [...ctx.memberIds],
    source: "ai",
    model: ctx.model,
    title: value.title,
    language: ctx.language,
    persona: value.persona,
    mood: value.mood,
    beats,
    codeMoment,
    fallbackReason: null,
  };
}
