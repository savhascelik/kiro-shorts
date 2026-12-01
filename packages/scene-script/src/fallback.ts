// The deterministic scene script: what a short shows when the narrator wrote
// no scenes (template shorts, animated shorts off) or wrote an invalid shot.
// Pure: the only variation comes from a string hash of `${seed}#${index}`.
import type { CastCue, EffectCue, PropCue, SceneScript, Shot } from "./types";
import {
  MAX_CUE_DURATION,
  MAX_SEED_CHARS,
  type Action,
  type BeatKind,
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
  "crypt-keeper": ["crypt", "graveyard"],
  "mad-scientist": ["lab", "server-room"],
  ghost: ["library"],
};
const EXPRESSION_OF: Readonly<Record<Mood, Expression>> = {
  triumphant: "happy",
  eerie: "spooky",
  playful: "smug",
  calm: "neutral",
};
const WORK_ACTION: Readonly<Record<CastId, Action>> = { "crypt-keeper": "dig", "mad-scientist": "type", ghost: "read" };
const WORK_EFFECT: Readonly<Record<CastId, EffectKind>> = { "crypt-keeper": "sparks", "mad-scientist": "bubbles", ghost: "fog" };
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
function cast(who: CastId, at: Position, enter: Entrance, action: Action, expression: Expression): CastCue {
  return { who, at, enter, action, expression, from: 0 };
}
function prop(kind: PropKind, at: Position, from: number, stat: Stat | null = null): PropCue {
  return { kind, at, from, stat, label: null };
}
function effect(kind: EffectKind, from: number): EffectCue {
  return { kind, from, durationInFrames: MAX_CUE_DURATION - from };
}
function shot(set: SetId, move: Shot["camera"]["move"], castCues: CastCue[], props: PropCue[], effects: EffectCue[]): Shot {
  return { set, camera: { move, from: 0, durationInFrames: MAX_CUE_DURATION }, cast: castCues, props, effects, headline: null };
}
function resultShot(set: SetId, ctx: FallbackContext, delay: number): Shot {
  const { narrator } = ctx;
  if (ctx.testsFailed > 0) {
    const props = [prop("tombstone", "left", delay, "tests-failed"), prop("bug", "right", delay + 10)];
    return shot(set, "pull-out", [cast(narrator, "center", "none", "shrug", "worried")], props, [effect("lightning", delay)]);
  }
  const expression = EXPRESSION_OF[ctx.mood];
  const cheer = [cast(narrator, "center", "none", "cheer", expression)];
  if (ctx.testsPassed > 0) {
    const props = [prop("test-tube", "left", delay, "tests-passed"), prop("checkmark", "right", delay + 10)];
    return shot(set, "pull-out", cheer, props, [effect("confetti", delay)]);
  }
  const props = [prop("stat-counter", "left", delay, "added"), prop("stat-counter", "right", delay + 5, "removed")];
  return shot(set, "pull-out", cheer, [...props, prop("checkmark", "center", delay + 15)], [effect("sparks", delay)]);
}
/** The deterministic shot for beat `index` of kind `beat`. */
export function fallbackShot(beat: BeatKind, ctx: FallbackContext, index: number): Shot {
  const h = hash(`${seedOf(ctx.seed)}#${index}`);
  const sets = SETS[ctx.narrator];
  const set = sets[h % sets.length] ?? "library";
  const delay = 5 + (h % 11);
  const { narrator } = ctx;
  const expression = EXPRESSION_OF[ctx.mood];
  switch (beat) {
    case "hook": {
      const enter: Entrance = narrator === "ghost" ? "rise" : "pop";
      return shot(set, "push-in", [cast(narrator, "center", enter, "talk", expression)], [], []);
    }
    case "work": {
      const counter = prop("stat-counter", "right", delay + 10, ctx.workflow ? "steps" : "turns");
      const props = [prop("file-stack", "center", delay, "files"), counter];
      return shot(set, "pan-left", [cast(narrator, "left", "none", WORK_ACTION[narrator], expression)], props, [effect(WORK_EFFECT[narrator], delay)]);
    }
    case "code":
      return shot(set, "static", [cast(narrator, "right", "none", "point", expression)], [prop("code-window", "center", 0)], [effect("glow", delay)]);
    case "result":
      return resultShot(set, ctx, delay);
  }
}
/** The deterministic script: one fallback shot per beat. */
export function fallbackSceneScript(ctx: FallbackContext): SceneScript {
  return { v: 1, seed: seedOf(ctx.seed), shots: ctx.beats.map((beat, index) => fallbackShot(beat, ctx, index)) };
}
/** A script of `shots`, one per beat, where every missing or null shot is the beat's fallback shot. */
export function mergeShots(shots: readonly (Shot | null)[], ctx: FallbackContext): SceneScript {
  return {
    v: 1,
    seed: seedOf(ctx.seed),
    shots: ctx.beats.map((beat, index) => shots[index] ?? fallbackShot(beat, ctx, index)),
  };
}
