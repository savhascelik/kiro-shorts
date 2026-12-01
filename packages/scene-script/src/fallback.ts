// The deterministic scene script: what a short shows when the narrator wrote
// no scenes (template shorts, animated shorts off) or wrote an invalid shot.
// Pure: every pick comes from a string hash of `${seed}#${index}#${slot}`, so
// the same story always gets the same video and different stories differ.
// Neighbouring shots never share a set.
import type { CastCue, EffectCue, PropCue, SceneScript, Shot } from "./types";
import {
  MAX_CUE_DURATION,
  MAX_SEED_CHARS,
  type Action,
  type BeatKind,
  type CameraMove,
  type CastId,
  type EffectKind,
  type Entrance,
  type Expression,
  type Mood,
  type Position,
  type PropKind,
  type SetId,
  type Stat,
} from "./vocabulary";
export interface FallbackContext {
  /** The story id. */
  seed: string;
  narrator: CastId;
  mood: Mood;
  /** Kinds of the storyboard beats, one shot each. */
  beats: readonly BeatKind[];
  /** The story is a workflow run (its work shot counts steps instead of turns). */
  workflow: boolean;
  testsPassed: number;
  testsFailed: number;
}
const SETS: Readonly<Record<CastId, readonly SetId[]>> = {
  "crypt-keeper": ["crypt", "graveyard", "bell-tower", "haunted-hall"],
  "mad-scientist": ["lab", "server-room", "pumpkin-patch"],
  ghost: ["library", "haunted-hall", "bell-tower"],
};
const EXPRESSION_OF: Readonly<Record<Mood, Expression>> = {
  triumphant: "happy",
  eerie: "spooky",
  playful: "smug",
  calm: "neutral",
};
const HOOK_MOVES: readonly CameraMove[] = ["push-in", "zoom-punch", "drift"];
const WORK_MOVES: readonly CameraMove[] = ["pan-left", "pan-right", "whip-pan", "tilt-up"];
const CODE_MOVES: readonly CameraMove[] = ["static", "drift"];
const HOOK_ENTRANCES: Readonly<Record<CastId, readonly Entrance[]>> = {
  "crypt-keeper": ["pop", "walk-in", "drop"],
  "mad-scientist": ["pop", "walk-in", "drop"],
  ghost: ["rise", "fade"],
};
/** The hook's transition: none on some seeds. */
const HOOK_TRANSITIONS: readonly (EffectKind | null)[] = [null, "flash", "iris"];
const TRANSITION_FRAMES = 24;
const WORK_ACTIONS: Readonly<Record<CastId, readonly Action[]>> = {
  "crypt-keeper": ["dig", "read"],
  "mad-scientist": ["type", "mix"],
  ghost: ["read", "float"],
};
const WORK_EFFECT: Readonly<Record<CastId, EffectKind>> = { "crypt-keeper": "sparks", "mad-scientist": "bubbles", ghost: "fog" };
const WIN_ACTIONS: readonly Action[] = ["cheer", "dance"];
const LOSS_ACTIONS: readonly Action[] = ["shrug", "facepalm"];
const FALLBACK_SEED = "kiro-shorts";
/** A non-negative 32-bit hash of `text` (FNV-1a with a final mix). */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}
function seedOf(seed: string): string {
  return seed.slice(0, MAX_SEED_CHARS) || FALLBACK_SEED;
}
/** A hash for one pick (`slot`) of shot `index`. */
function roll(ctx: FallbackContext, index: number, slot: string): number {
  return hash(`${seedOf(ctx.seed)}#${index}#${slot}`);
}
function pick<T>(values: readonly T[], ctx: FallbackContext, index: number, slot: string): T {
  return values[roll(ctx, index, slot) % values.length] as T;
}
/** The set of shot `index`: from the narrator's pool, never `previous`. */
function setOf(ctx: FallbackContext, index: number, previous: SetId | null): SetId {
  const pool = SETS[ctx.narrator].filter((set) => set !== previous);
  return pick(pool, ctx, index, "set");
}
/** The set the fallback script itself would give shot `index - 1`. */
function previousSetOf(ctx: FallbackContext, index: number): SetId | null {
  let previous: SetId | null = null;
  for (let i = 0; i < index; i += 1) previous = setOf(ctx, i, previous);
  return previous;
}
function cast(who: CastId, at: Position, enter: Entrance, action: Action, expression: Expression): CastCue {
  return { who, at, enter, action, expression, from: 0 };
}
function prop(kind: PropKind, at: Position, from: number, stat: Stat | null = null): PropCue {
  return { kind, at, from, stat, label: null };
}
function effect(kind: EffectKind, from: number, durationInFrames = MAX_CUE_DURATION - from): EffectCue {
  return { kind, from, durationInFrames };
}
function shot(set: SetId, move: CameraMove, castCues: CastCue[], props: PropCue[], effects: EffectCue[]): Shot {
  return { set, camera: { move, from: 0, durationInFrames: MAX_CUE_DURATION }, cast: castCues, props, effects, headline: null };
}
function hookShot(set: SetId, ctx: FallbackContext, index: number): Shot {
  const enter = pick(HOOK_ENTRANCES[ctx.narrator], ctx, index, "enter");
  const transition = pick(HOOK_TRANSITIONS, ctx, index, "transition");
  const effects = transition === null ? [] : [effect(transition, 0, TRANSITION_FRAMES)];
  const move = pick(HOOK_MOVES, ctx, index, "camera");
  return shot(set, move, [cast(ctx.narrator, "center", enter, "talk", EXPRESSION_OF[ctx.mood])], [], effects);
}
function workShot(set: SetId, ctx: FallbackContext, index: number, delay: number): Shot {
  const { narrator } = ctx;
  const counter = prop("stat-counter", "right", delay + 10, ctx.workflow ? "steps" : "turns");
  const props = [prop("file-stack", "center", delay, "files"), counter];
  const action = pick(WORK_ACTIONS[narrator], ctx, index, "action");
  const move = pick(WORK_MOVES, ctx, index, "camera");
  return shot(set, move, [cast(narrator, "left", "none", action, EXPRESSION_OF[ctx.mood])], props, [effect(WORK_EFFECT[narrator], delay)]);
}
function resultShot(set: SetId, ctx: FallbackContext, index: number, delay: number): Shot {
  const { narrator } = ctx;
  const eerie = ctx.mood === "eerie" ? [effect("bats", delay + 5)] : [];
  if (ctx.testsFailed > 0) {
    const props = [prop("tombstone", "left", delay, "tests-failed"), prop("bug", "right", delay + 10)];
    const action = pick(LOSS_ACTIONS, ctx, index, "action");
    return shot(set, "pull-out", [cast(narrator, "center", "none", action, "worried")], props, [effect("lightning", delay), ...eerie]);
  }
  const action = pick(WIN_ACTIONS, ctx, index, "action");
  const cheer = [cast(narrator, "center", "none", action, EXPRESSION_OF[ctx.mood])];
  if (ctx.testsPassed > 0) {
    const props = [prop("test-tube", "left", delay, "tests-passed"), prop("checkmark", "right", delay + 10)];
    return shot(set, "pull-out", cheer, props, [effect("confetti", delay), ...eerie]);
  }
  const props = [prop("stat-counter", "left", delay, "added"), prop("stat-counter", "right", delay + 5, "removed")];
  return shot(set, "pull-out", cheer, [...props, prop("checkmark", "center", delay + 15)], [effect("sparks", delay), ...eerie]);
}
/**
 * The deterministic shot for beat `index` of kind `beat`. `previous` is the
 * set of the shot before it (default: the fallback script's own shot), so
 * neighbouring shots never share a set.
 */
export function fallbackShot(beat: BeatKind, ctx: FallbackContext, index: number, previous?: SetId | null): Shot {
  const set = setOf(ctx, index, previous === undefined ? previousSetOf(ctx, index) : previous);
  const delay = 5 + (roll(ctx, index, "delay") % 11);
  switch (beat) {
    case "hook":
      return hookShot(set, ctx, index);
    case "work":
      return workShot(set, ctx, index, delay);
    case "code": {
      const move = pick(CODE_MOVES, ctx, index, "camera");
      const narrator = [cast(ctx.narrator, "right", "none", "point", EXPRESSION_OF[ctx.mood])];
      return shot(set, move, narrator, [prop("code-window", "center", 0)], [effect("glow", delay)]);
    }
    case "result":
      return resultShot(set, ctx, index, delay);
  }
}
/** The deterministic script: one fallback shot per beat. */
export function fallbackSceneScript(ctx: FallbackContext): SceneScript {
  return mergeShots([], ctx);
}
/**
 * A script of `shots`, one per beat, where every missing or null shot is the
 * beat's fallback shot, never on the same set as the shot before it.
 */
export function mergeShots(shots: readonly (Shot | null)[], ctx: FallbackContext): SceneScript {
  const out: Shot[] = [];
  ctx.beats.forEach((beat, index) => {
    const previous = out[index - 1]?.set ?? null;
    out.push(shots[index] ?? fallbackShot(beat, ctx, index, previous));
  });
  return { v: 1, seed: seedOf(ctx.seed), shots: out };
}
