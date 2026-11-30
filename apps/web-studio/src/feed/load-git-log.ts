/**
 * Loads a local `git log -p` text file as a Current_Feed
 * (Requirements 10.7, 10.8, 10.9).
 *
 * The text runs through `parseGitLog`, then the shared `runFeedPipeline`
 * (redact commits, redact an empty File_Map, parse artifacts, build the
 * feed) with the source description `git-log:<file name>`. Synchronous and
 * network-free.
 */
import { parseGitLog } from "@kiro-shorts/core-parser";
import { runFeedPipeline } from "./pipeline";
import type { LoadResult } from "./types";

/** `git log -p` text → `git-log-file` feed, or `no-commits` when nothing parsed. */
export function loadGitLogText(fileName: string, text: string): LoadResult {
  const parsed = parseGitLog(text);
  if (parsed.commits.length === 0) {
    return { ok: false, error: { kind: "no-commits" } };
  }
  const { manifest, exclusions } = runFeedPipeline(parsed.commits, [], `git-log:${fileName}`);
  return {
    ok: true,
    feed: {
      manifest,
      source: "git-log-file",
      exclusions,
      issueCount: parsed.issues.length,
      skippedCount: 0,
    },
  };
}
