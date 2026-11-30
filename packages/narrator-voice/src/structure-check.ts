/**
 * Structure_Check: proves the `reel-director` storyboard changed nothing but
 * the narrated-only fields of the deterministic feed.
 *
 * Both texts are validated with `parseReelFeedJson`, then `mode`, reel
 * `persona`, and scene `narration` / `audioSrc` are removed and the rest is
 * compared field by field. Code, titles, ids, order, and durations must all
 * be identical. Problems carry only a code and indexes, never narration
 * text, code, or file content.
 */
import { parseReelFeedJson } from "@kiro-shorts/core-parser";
import type { Reel, ReelFeedManifest, Scene } from "@kiro-shorts/core-parser";

/** Narrated Scenes allowed per Reel. */
export const MAX_NARRATED_SCENES_PER_REEL = 2;

/** Narration characters allowed per Scene. */
export const MAX_SCENE_NARRATION = 160;

export type CheckProblemCode =
  | "invalid-feed"
  | "invalid-storyboard"
  | "not-narrated"
  | "missing-persona"
  | "structure-changed"
  | "too-many-narrations"
  | "narration-too-long";

export interface CheckProblem {
  code: CheckProblemCode;
  reel?: number;
  scene?: number;
}

/** One problem as a single log line: `<code> reel=<r> scene=<s>`. */
export function formatProblem(problem: CheckProblem): string {
  const parts: string[] = [problem.code];
  if (problem.reel !== undefined) parts.push(`reel=${problem.reel}`);
  if (problem.scene !== undefined) parts.push(`scene=${problem.scene}`);
  return parts.join(" ");
}

function stripScene({ narration: _n, audioSrc: _a, ...rest }: Scene): Scene {
  return rest;
}

function stripReelHead({ persona: _p, scenes: _s, ...rest }: Reel): Omit<Reel, "persona" | "scenes"> {
  return rest;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function compareReels(feed: Reel, story: Reel, r: number, problems: CheckProblem[]): void {
  if (!same(stripReelHead(feed), stripReelHead(story)) || feed.scenes.length !== story.scenes.length) {
    problems.push({ code: "structure-changed", reel: r });
  }
  const count = Math.min(feed.scenes.length, story.scenes.length);
  for (let s = 0; s < count; s++) {
    if (!same(stripScene(feed.scenes[s]!), stripScene(story.scenes[s]!))) {
      problems.push({ code: "structure-changed", reel: r, scene: s });
    }
  }
}

function checkNarration(story: Reel, r: number, problems: CheckProblem[]): void {
  if (story.persona === undefined) problems.push({ code: "missing-persona", reel: r });
  let narrated = 0;
  story.scenes.forEach((scene, s) => {
    if (scene.narration === undefined) return;
    narrated += 1;
    if (scene.narration.length > MAX_SCENE_NARRATION) {
      problems.push({ code: "narration-too-long", reel: r, scene: s });
    }
  });
  if (narrated > MAX_NARRATED_SCENES_PER_REEL) problems.push({ code: "too-many-narrations", reel: r });
}

/** Checks a storyboard against the deterministic feed; an empty list means it passes. */
export function checkStoryboard(feedJson: string, storyboardJson: string): CheckProblem[] {
  const feed = parseReelFeedJson(feedJson);
  if (!feed.ok) return [{ code: "invalid-feed" }];
  const story = parseReelFeedJson(storyboardJson);
  if (!story.ok) return [{ code: "invalid-storyboard" }];
  return compareManifests(feed.manifest, story.manifest);
}

/** Compares two valid manifests (exported for tests). */
export function compareManifests(feed: ReelFeedManifest, story: ReelFeedManifest): CheckProblem[] {
  const problems: CheckProblem[] = [];
  if (story.mode !== "narrated") problems.push({ code: "not-narrated" });
  if (feed.source !== story.source || feed.reels.length !== story.reels.length) {
    problems.push({ code: "structure-changed" });
  }
  const count = Math.min(feed.reels.length, story.reels.length);
  for (let r = 0; r < count; r++) {
    compareReels(feed.reels[r]!, story.reels[r]!, r, problems);
    checkNarration(story.reels[r]!, r, problems);
  }
  return problems;
}
