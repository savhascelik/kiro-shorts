/**
 * Code scenes for one change set: `buildChangeSetScenes`.
 *
 * A change set (one commit, or one Kiro prompt episode turned into a commit)
 * becomes one reel, so its code scenes must cover the change instead of
 * repeating one file. Selection:
 *
 * 1. Skip Noisy_Files (`isNoisyFileDiff`), binary and patch-unavailable
 *    File_Diffs.
 * 2. Rank every remaining hunk with `scoreHunks` (commit index 0, the trimmed
 *    first line of the commit message), as `buildReelFeed` does.
 * 3. Pass 1 takes the best hunk of each file in rank order; pass 2 fills the
 *    remaining slots with the next ranked hunks not taken yet.
 * 4. Each pick becomes a code scene through `buildCodeScene`.
 *
 * `maxScenes` defaults to 3; a finite value is floored and clamped to at
 * least 0; `NaN` or a non-number falls back to the default. Pure,
 * deterministic, never throws, and never mutates its input.
 */
import { isNoisyFileDiff } from "../diff/noise.js";
import { scoreHunks } from "../diff/score.js";
import { firstLine } from "./safe-text.js";
import { buildCodeScene } from "./scenes.js";
import type { ScoreInput, ScoredHunk } from "../diff/score.js";
import type { ParsedCommit } from "../diff/types.js";
import type { Redacted } from "../redact/pipeline.js";
import type { Scene } from "../schema/types.js";

/** Options for `buildChangeSetScenes`. */
export interface ChangeSetOptions {
  /** Maximum number of code scenes. Default 3. */
  maxScenes?: number;
}

/** Default `maxScenes`. */
export const DEFAULT_CHANGE_SET_SCENES = 3;

function resolveMaxScenes(options: ChangeSetOptions | undefined): number {
  const raw: unknown = options?.maxScenes;
  if (typeof raw !== "number" || Number.isNaN(raw)) return DEFAULT_CHANGE_SET_SCENES;
  if (raw === Infinity) return Infinity;
  return Math.max(0, Math.floor(raw));
}

function scoreInputs(commit: Redacted<ParsedCommit>): ScoreInput[] {
  const subject = firstLine(commit.message);
  const inputs: ScoreInput[] = [];
  for (const fileDiff of commit.files) {
    if (isNoisyFileDiff(fileDiff) || fileDiff.isBinary || fileDiff.patchUnavailable) continue;
    fileDiff.hunks.forEach((hunk, hunkIndex) => {
      inputs.push({ commitIndex: 0, commitMessageFirstLine: subject, fileDiff, hunkIndex, hunk });
    });
  }
  return inputs;
}

function pickHunks(ranked: readonly ScoredHunk[], max: number): ScoredHunk[] {
  const picked: ScoredHunk[] = [];
  const taken = new Set<ScoredHunk>();
  const files = new Set<object>();
  for (const scored of ranked) {
    if (picked.length >= max) return picked;
    if (files.has(scored.fileDiff)) continue;
    files.add(scored.fileDiff);
    taken.add(scored);
    picked.push(scored);
  }
  for (const scored of ranked) {
    if (picked.length >= max) return picked;
    if (taken.has(scored)) continue;
    taken.add(scored);
    picked.push(scored);
  }
  return picked;
}

/**
 * The code scenes of one redacted change set: at most `maxScenes` (default
 * 3), the best hunk of each file first. Returns `[]` when nothing is
 * scorable or on unexpected input.
 */
export function buildChangeSetScenes(
  commit: Redacted<ParsedCommit>,
  options?: ChangeSetOptions,
): Scene[] {
  try {
    const max = resolveMaxScenes(options);
    if (max === 0) return [];
    const ranked = scoreHunks(scoreInputs(commit));
    return pickHunks(ranked, max).map((scored) => buildCodeScene(scored));
  } catch {
    return [];
  }
}
