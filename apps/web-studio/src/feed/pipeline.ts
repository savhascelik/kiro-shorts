/**
 * The one shared core-parser sequence every Feed_Source runs after it has
 * Parsed_Commits and a raw File_Map: redact commits, redact Kiro_Files,
 * parse the redacted artifacts, then build the deterministic feed
 * (Requirements 1.3, 3.2, 9.7, 10.7).
 *
 * No parsing, redaction, or validation logic lives here; every step is a
 * core-parser Public_API call.
 */
import {
  buildReelFeed,
  parseRedactedArtifacts,
  redactCommits,
  redactKiroFiles,
} from "@kiro-shorts/core-parser";
import type {
  ExclusionRecord,
  FileMap,
  ParsedCommit,
  ReelFeedManifest,
} from "@kiro-shorts/core-parser";

/** The built manifest and every Exclusion_Record from both redaction steps. */
export interface PipelineOutput {
  manifest: ReelFeedManifest;
  exclusions: ExclusionRecord[];
}

/** Parsed commits + raw File_Map → redact → parse artifacts → build feed. */
export function runFeedPipeline(
  commits: ParsedCommit[],
  files: FileMap,
  sourceDescription: string,
): PipelineOutput {
  const redactedCommits = redactCommits(commits);
  const redactedFiles = redactKiroFiles(files);
  const artifacts = parseRedactedArtifacts(redactedFiles.files);
  return {
    manifest: buildReelFeed(redactedCommits.commits, artifacts, sourceDescription),
    exclusions: [...redactedCommits.exclusions, ...redactedFiles.exclusions],
  };
}
