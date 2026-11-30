/**
 * Builds the Current_Feed from the raw payloads one Repo_Fetcher run
 * collected (Requirements 9.7, 9.11).
 *
 * Each single-commit body goes through `mapCommitPayload` and each contents
 * body through `mapContentsPayload`; the results then run through the shared
 * `runFeedPipeline` with the source description `github:<owner>/<repo>`.
 * `mapTreePayload` is not called here: it runs inside the fetcher, because it
 * decides which contents paths to request.
 *
 * Skips (Requirement 9.11): a commit whose mapping fails, and a contents body
 * that maps to no Kiro_File (excluded or invalid), each add one to
 * `skippedCount` on top of the fetcher's own skipped requests. Every mapping
 * issue adds to `issueCount` on top of the fetcher's tree issues. Exclusion
 * records from `mapContentsPayload` are kept with the redaction exclusions.
 *
 * Pure and synchronous: zero network requests (Requirement 11.1).
 */
import { mapCommitPayload, mapContentsPayload } from "@kiro-shorts/core-parser";
import type { ExclusionRecord, FileMap, ParsedCommit } from "@kiro-shorts/core-parser";
import { runFeedPipeline } from "./pipeline";
import type { RepoPayloads, RepoTarget } from "./repo-fetcher";
import type { CurrentFeed } from "./types";

/** Maps every fetched payload and builds the `github` Current_Feed. */
export function buildGithubFeed(target: RepoTarget, payloads: RepoPayloads): CurrentFeed {
  let skippedCount = payloads.skippedCount;
  let issueCount = payloads.issueCount;

  const commits: ParsedCommit[] = [];
  for (const body of payloads.commits) {
    const mapped = mapCommitPayload(body);
    issueCount += mapped.issues.length;
    if ("commit" in mapped) commits.push(mapped.commit);
    else skippedCount += 1;
  }

  const files: FileMap = [];
  const mappingExclusions: ExclusionRecord[] = [];
  for (const body of payloads.contents) {
    const mapped = mapContentsPayload(body);
    issueCount += mapped.issues.length;
    mappingExclusions.push(...mapped.exclusions);
    if (mapped.file !== undefined) files.push(mapped.file);
    else skippedCount += 1;
  }

  const { manifest, exclusions } = runFeedPipeline(
    commits,
    files,
    `github:${target.owner}/${target.repo}`,
  );
  return {
    manifest,
    source: "github",
    exclusions: [...mappingExclusions, ...exclusions],
    issueCount,
    skippedCount,
  };
}
