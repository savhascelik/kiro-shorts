/**
 * Canonical key order per schema object type (Requirement 22.1).
 *
 * `serializeReelFeed` writes object keys in exactly this order, and the
 * validator walks fields in this order so Validation_Errors come out in
 * depth-first order (Requirement 22.5). Each order is built from a complete
 * key map, so the compiler rejects an order that misses or invents a key.
 */

import type { CodeStep, Composition, Reel, ReelFeedManifest, Scene } from "./types.js";

/** A map with exactly one entry per key of `T` (optional keys included). */
type CompleteKeyMap<T> = { readonly [K in keyof Required<T>]: true };

/** Returns the keys of a complete key map in insertion (canonical) order. */
function orderOf<T>(map: CompleteKeyMap<T>): readonly (keyof T & string)[] {
  return Object.freeze(Object.keys(map) as (keyof T & string)[]);
}

/** Canonical key order of `ReelFeedManifest`. */
export const MANIFEST_KEYS = orderOf<ReelFeedManifest>({
  schemaVersion: true,
  mode: true,
  generator: true,
  composition: true,
  source: true,
  reels: true,
});

/** Canonical key order of `Composition`. */
export const COMPOSITION_KEYS = orderOf<Composition>({
  width: true,
  height: true,
  fps: true,
});

/** Canonical key order of `Reel`. */
export const REEL_KEYS = orderOf<Reel>({
  id: true,
  kind: true,
  title: true,
  persona: true,
  durationInFrames: true,
  scenes: true,
});

/** Canonical key order of `Scene`. */
export const SCENE_KEYS = orderOf<Scene>({
  kind: true,
  durationInFrames: true,
  title: true,
  text: true,
  summary: true,
  path: true,
  language: true,
  before: true,
  after: true,
  criteria: true,
  completedTasks: true,
  totalTasks: true,
  inclusion: true,
  fileMatchPattern: true,
  trigger: true,
  matcher: true,
  actionType: true,
  command: true,
  prompt: true,
  narration: true,
  audioSrc: true,
});

/** Canonical key order of `CodeStep`. */
export const CODE_STEP_KEYS = orderOf<CodeStep>({
  code: true,
  startLine: true,
});

/** Keys every `Scene` must carry; all other scene keys are optional. */
export const SCENE_REQUIRED_KEYS: readonly (keyof Scene & string)[] = Object.freeze([
  "kind",
  "durationInFrames",
] as const);
