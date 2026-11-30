/**
 * Reel_Feed_Builder: `buildReelFeed` (Requirement 21).
 *
 * Pipeline:
 * 1. Accept only `Redacted<…>` inputs (Requirement 20.8). Noisy File_Diffs
 *    are dropped again defensively (Requirement 10.6); the Redaction_Pipeline
 *    already drops them.
 * 2. Score every hunk of every kept File_Diff that is not binary and not
 *    patch-unavailable (`scoreHunks`, Requirement 12). The hunk index is the
 *    hunk's position in `fileDiff.hunks`; the score input uses the trimmed
 *    first line of the commit message.
 * 3. `bugfix-story`: one reel per commit with a `bugfix` hunk, for its
 *    top-ranked one (Requirement 21.2). Not capped by `maxCommitReels`.
 * 4. `commit-magic-move`: one reel per ranked hunk whose category is not
 *    `style` and that no bugfix-story uses, up to `maxCommitReels`, in
 *    ranking order (Requirement 21.3).
 * 5. `spec-to-code`: one reel per spec with a requirements or tasks part, in
 *    spec name Code_Unit_Order, with the top-ranked hunk of its linked
 *    commits (Requirements 21.4, 21.5; see `spec-links.ts`).
 * 6. `steering-brain` and `hook-xray`: at most one each (21.6, 21.7).
 * 7. Order by Reel_Kind, then make ids unique in that order (21.8, 21.9).
 *
 * `maxCommitReels` is resolved deterministically by `resolveMaxCommitReels`:
 * absent, non-number, or `NaN` ⇒ 10; `+Infinity` ⇒ no cap; a finite value
 * is floored and clamped to at least 0 (negative values and `-Infinity` ⇒ 0).
 *
 * The manifest is always `schemaVersion` 1, `mode` `deterministic`, with the
 * generator name and Composition_Defaults (Requirement 21.1). `source` goes
 * through `safeText`, so the manifest passes the validator's
 * `unredacted-secret` check. Zero commits and an empty artifact set yield an
 * empty reel list (Requirement 21.12). No LLM or network calls happen here or
 * in any module this imports (Requirement 21.13). Never throws; inputs are
 * never mutated.
 */
import { isNoisyFileDiff } from "../diff/noise.js";
import { scoreHunks } from "../diff/score.js";
import { compareCodeUnits } from "../util/sort.js";
import { assignUniqueIds } from "./reel-ids.js";
import { firstLine, safeText } from "./safe-text.js";
import { buildBugfixStoryReel, buildCommitMagicMoveReel } from "./scenes.js";
import {
  buildHookXrayReel,
  buildSpecToCodeReel,
  buildSteeringBrainReel,
  hasSpecReelContent,
} from "./scenes-artifacts.js";
import { linkCommitsToSpecs, topLinkedHunk } from "./spec-links.js";
import { COMPOSITION_DEFAULTS, GENERATOR_NAME, SCHEMA_VERSION } from "../schema/types.js";
import type { ScoreInput, ScoredHunk } from "../diff/score.js";
import type { FileDiff, ParsedCommit } from "../diff/types.js";
import type { KiroArtifactSet, SpecRecord } from "../kiro/types.js";
import type { Redacted } from "../redact/pipeline.js";
import type { Reel, ReelFeedManifest } from "../schema/types.js";

/** Options for `buildReelFeed`. */
export interface BuildFeedOptions {
  /**
   * Cap on `commit-magic-move` reels (Requirement 21.3). Default 10. A
   * finite value is floored and clamped to at least 0; `+Infinity` means
   * no cap; `NaN` or a non-number falls back to the default.
   */
  maxCommitReels?: number;
}

/** Default `maxCommitReels` (Requirement 21.3). */
export const DEFAULT_MAX_COMMIT_REELS = 10;

/** Resolves `options.maxCommitReels` to a non-negative integer or `Infinity`. */
export function resolveMaxCommitReels(options: BuildFeedOptions | undefined): number {
  const raw: unknown = options?.maxCommitReels;
  if (typeof raw !== "number" || Number.isNaN(raw)) return DEFAULT_MAX_COMMIT_REELS;
  if (raw === Infinity) return Infinity;
  if (raw === -Infinity) return 0;
  return Math.max(0, Math.floor(raw));
}

/** A commit reduced to the File_Diffs the builder works with. */
interface KeptCommit {
  commit: Redacted<ParsedCommit>;
  files: FileDiff[];
}

/** Drops Noisy_Files defensively (Requirement 10.6). */
function keepCommits(commits: readonly Redacted<ParsedCommit>[]): KeptCommit[] {
  return commits.map((commit) => ({
    commit,
    files: commit.files.filter((file) => !isNoisyFileDiff(file)),
  }));
}

/** One ScoreInput per hunk of every scorable File_Diff. */
function collectScoreInputs(kept: readonly KeptCommit[]): ScoreInput[] {
  const inputs: ScoreInput[] = [];
  kept.forEach(({ commit, files }, commitIndex) => {
    const subject = firstLine(commit.message);
    for (const fileDiff of files) {
      if (fileDiff.isBinary || fileDiff.patchUnavailable) continue;
      fileDiff.hunks.forEach((hunk, hunkIndex) => {
        inputs.push({ commitIndex, commitMessageFirstLine: subject, fileDiff, hunkIndex, hunk });
      });
    }
  });
  return inputs;
}

/** Commit reels: bugfix-story picks first, then capped commit-magic-move. */
function buildCommitReels(
  kept: readonly KeptCommit[],
  ranked: readonly ScoredHunk[],
  maxCommitReels: number,
): { magic: Reel[]; bugfix: Reel[] } {
  const bugfix: Reel[] = [];
  const usedByBugfix = new Set<ScoredHunk>();
  const commitsWithBugfix = new Set<number>();
  for (const scored of ranked) {
    if (scored.category !== "bugfix" || commitsWithBugfix.has(scored.commitIndex)) continue;
    const entry = kept[scored.commitIndex];
    if (entry === undefined) continue;
    commitsWithBugfix.add(scored.commitIndex);
    usedByBugfix.add(scored);
    bugfix.push(buildBugfixStoryReel(entry.commit, scored));
  }
  const magic: Reel[] = [];
  for (const scored of ranked) {
    if (magic.length >= maxCommitReels) break;
    if (scored.category === "style" || usedByBugfix.has(scored)) continue;
    const entry = kept[scored.commitIndex];
    if (entry === undefined) continue;
    magic.push(buildCommitMagicMoveReel(entry.commit, scored));
  }
  return { magic, bugfix };
}

/** spec-to-code reels in spec name Code_Unit_Order (Requirements 21.4, 21.8). */
function buildSpecReels(
  specs: readonly SpecRecord[],
  kept: readonly KeptCommit[],
  ranked: readonly ScoredHunk[],
): Reel[] {
  const withContent = specs
    .filter(hasSpecReelContent)
    .map((spec, index) => ({ spec, index }))
    .sort((a, b) => compareCodeUnits(a.spec.name, b.spec.name) || a.index - b.index)
    .map((entry) => entry.spec);
  const links = linkCommitsToSpecs(
    kept.map(({ commit, files }) => ({ message: commit.message, files })),
    withContent.map((spec) => spec.name),
  );
  return withContent.map((spec) =>
    buildSpecToCodeReel(spec, topLinkedHunk(ranked, links.get(spec.name) ?? new Set<number>())),
  );
}

/**
 * Builds the deterministic ReelFeedManifest for redacted commits and a
 * redacted Kiro_Artifact_Set (Requirement 21).
 */
export function buildReelFeed(
  commits: Redacted<ParsedCommit>[],
  artifacts: Redacted<KiroArtifactSet>,
  sourceDescription: string,
  options?: BuildFeedOptions,
): ReelFeedManifest {
  const kept = keepCommits(commits);
  const ranked = scoreHunks(collectScoreInputs(kept));
  const { magic, bugfix } = buildCommitReels(kept, ranked, resolveMaxCommitReels(options));
  const reels: Reel[] = [...magic, ...bugfix, ...buildSpecReels(artifacts.specs, kept, ranked)];
  const steering = buildSteeringBrainReel(artifacts.steering, artifacts.agents);
  if (steering !== undefined) reels.push(steering);
  const hooks = buildHookXrayReel(artifacts.hooks);
  if (hooks !== undefined) reels.push(hooks);
  return {
    schemaVersion: SCHEMA_VERSION,
    mode: "deterministic",
    generator: GENERATOR_NAME,
    composition: { ...COMPOSITION_DEFAULTS },
    // A non-string at runtime (outside the type contract) becomes "".
    source: typeof sourceDescription === "string" ? safeText(sourceDescription) : "",
    reels: assignUniqueIds(reels),
  };
}
