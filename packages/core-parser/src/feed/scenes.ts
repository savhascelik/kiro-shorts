/**
 * Scene durations, reel assembly, and commit reel builders
 * (Requirements 21.2, 21.3, 21.9, 21.10, 21.11).
 *
 * - Durations are fixed frame counts at 30 fps (`SCENE_FRAMES`); only a code
 *   scene grows with its line count, so every duration is a positive integer
 *   that depends on input data alone (Requirement 21.10).
 * - `makeReel` sets the reel duration to the sum of its scene durations.
 * - Code scenes take `before` / `after` from `buildCodeWindow` and `language`
 *   from the fixed extension table (Requirement 21.11). The scene `path` is
 *   the Normalized_Path the hunk was redacted under, passed through
 *   `safeText`; each code line is then re-checked with that same path, which
 *   is the path the validator uses for Env_File rules.
 * - Every emitted string goes through `safeText` (see `safe-text.ts`).
 * - Reel ids are base ids from `reel-ids.ts`; the feed builder makes them
 *   unique with `assignUniqueIds` after ordering.
 *
 * Artifact reels (spec-to-code, steering-brain, hook-xray) live in
 * `scenes-artifacts.ts`. Nothing here throws.
 */
import { buildCodeWindow } from "../diff/window.js";
import { languageForPath } from "../schema/language-table.js";
import { commitReelId } from "./reel-ids.js";
import { fileDiffPath, firstLine, safeText } from "./safe-text.js";
import type { ScoredHunk } from "../diff/score.js";
import type { Hunk, ParsedCommit } from "../diff/types.js";
import type { Redacted } from "../redact/pipeline.js";
import type { CodeStep, Reel, ReelKind, Scene } from "../schema/types.js";

/** Fixed scene durations in frames (30 fps). */
export const SCENE_FRAMES = Object.freeze({
  /** bugfix-story problem scene: 3 s. */
  problem: 90,
  /** Code scene base duration: 3 s, plus `codePerLine` per displayed line. */
  codeBase: 90,
  /** Extra frames per line of the longer code side (28 lines ⇒ +84). */
  codePerLine: 3,
  /** bugfix-story result scene: 2.5 s. */
  result: 75,
  /** spec-to-code requirement scene: 5 s. */
  requirement: 150,
  /** spec-to-code task progress scene: 3 s. */
  taskProgress: 90,
  /** steering-brain steering scene: 4 s. */
  steering: 120,
  /** steering-brain agent scene: 4 s. */
  agent: 120,
  /** hook-xray hook scene: 4 s. */
  hook: 120,
} as const);

/** Duration of a code scene showing sides of `before` and `after` lines. */
export function codeSceneFrames(before: number, after: number): number {
  return SCENE_FRAMES.codeBase + SCENE_FRAMES.codePerLine * Math.max(before, after);
}

/** Builds a reel whose duration is the sum of its scene durations (Requirement 21.10). */
export function makeReel(id: string, kind: ReelKind, title: string, scenes: Scene[]): Reel {
  let durationInFrames = 0;
  for (const scene of scenes) durationInFrames += scene.durationInFrames;
  return { id, kind, title: safeText(title), durationInFrames, scenes };
}

/** One side of a code transition, each line made stable under `scenePath`. */
function codeStep(lines: readonly string[], startLine: number, scenePath: string): CodeStep {
  return {
    code: lines.map((line) => safeText(line, scenePath)),
    startLine: Math.max(0, startLine),
  };
}

/** Counts of added and removed lines in a hunk. */
function changeCounts(hunk: Hunk): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const line of hunk.lines) {
    if (line.kind === "add") added++;
    else if (line.kind === "delete") removed++;
  }
  return { added, removed };
}

/**
 * The code transition scene of a scored hunk: `codeBefore` → `codeAfter`
 * from its Code_Window, with `language` from the extension table. The hunk
 * heading (already redacted) becomes the scene title when non-empty.
 */
export function buildCodeScene(scored: ScoredHunk): Scene {
  const rawPath = fileDiffPath(scored.fileDiff);
  const path = safeText(rawPath);
  const code = buildCodeWindow(scored.hunk);
  const scene: Scene = {
    kind: "code",
    durationInFrames: codeSceneFrames(code.codeBefore.length, code.codeAfter.length),
  };
  const heading = scored.hunk.heading.trim();
  if (heading !== "") scene.title = safeText(heading);
  scene.path = path;
  scene.language = languageForPath(rawPath);
  scene.before = codeStep(code.codeBefore, code.startLineBefore, path);
  scene.after = codeStep(code.codeAfter, code.startLineAfter, path);
  return scene;
}

/**
 * One `commit-magic-move` reel: a single code transition for `scored`, a
 * ranked hunk of `commit` (Requirement 21.3). Selection (category not
 * `style`, not used by a bugfix-story, `maxCommitReels` cap) is the feed
 * builder's job.
 */
export function buildCommitMagicMoveReel(
  commit: Redacted<ParsedCommit>,
  scored: ScoredHunk,
): Reel {
  const path = fileDiffPath(scored.fileDiff);
  const title = firstLine(commit.message);
  return makeReel(
    commitReelId("commit-magic-move", commit.sha, path, scored.hunkIndex),
    "commit-magic-move",
    title !== "" ? title : path,
    [buildCodeScene(scored)],
  );
}

/**
 * One `bugfix-story` reel for the top-ranked `bugfix` hunk of `commit`
 * (Requirement 21.2): a problem scene with the commit message first line, a
 * code transition scene, and a result scene summarizing the change.
 */
export function buildBugfixStoryReel(
  commit: Redacted<ParsedCommit>,
  scored: ScoredHunk,
): Reel {
  const path = fileDiffPath(scored.fileDiff);
  const subject = firstLine(commit.message);
  const { added, removed } = changeCounts(scored.hunk);
  const problem: Scene = {
    kind: "problem",
    durationInFrames: SCENE_FRAMES.problem,
    title: "The bug",
    text: safeText(subject),
  };
  const result: Scene = {
    kind: "result",
    durationInFrames: SCENE_FRAMES.result,
    title: "Fixed",
    text: safeText(`+${added} -${removed} in ${path}`),
  };
  return makeReel(
    commitReelId("bugfix-story", commit.sha, path, scored.hunkIndex),
    "bugfix-story",
    subject !== "" ? subject : `Fix in ${path}`,
    [problem, buildCodeScene(scored), result],
  );
}
