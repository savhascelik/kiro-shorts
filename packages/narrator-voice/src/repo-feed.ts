/**
 * Builds the deterministic feed of this repository from raw git log text and
 * Kiro_Files, with the same core-parser sequence the studio uses for every
 * Feed_Source: parse the log, redact commits, redact Kiro_Files, parse the
 * redacted artifacts, then `buildReelFeed`. Only redacted content leaves
 * this function.
 */
import {
  buildReelFeed,
  parseGitLog,
  parseRedactedArtifacts,
  redactCommits,
  redactKiroFiles,
} from "@kiro-shorts/core-parser";
import type { ExclusionRecord, KiroFile, ReelFeedManifest } from "@kiro-shorts/core-parser";

/** Feed source description of this repository's feed. */
export const REPO_FEED_SOURCE = "self:kiro-shorts";

/** The built feed, its Exclusion_Records, and the git log Parse_Issue count. */
export interface RepoFeed {
  manifest: ReelFeedManifest;
  exclusions: ExclusionRecord[];
  issueCount: number;
}

/** The repository feed, or `null` when no commit parses or no Reel is built. */
export function buildRepoFeed(gitLog: string, kiroFiles: KiroFile[]): RepoFeed | null {
  const parsed = parseGitLog(gitLog);
  if (parsed.commits.length === 0) {
    return null;
  }
  const commits = redactCommits(parsed.commits);
  const files = redactKiroFiles(kiroFiles);
  const artifacts = parseRedactedArtifacts(files.files);
  const manifest = buildReelFeed(commits.commits, artifacts, REPO_FEED_SOURCE);
  if (manifest.reels.length === 0) {
    return null;
  }
  return {
    manifest,
    exclusions: [...commits.exclusions, ...files.exclusions],
    issueCount: parsed.issues.length,
  };
}
