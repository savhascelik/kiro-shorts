/**
 * Builds the Demo_Feed from the bundled Demo_Fixtures (Requirements 3.1, 3.2).
 *
 * The fixtures run through the same core-parser pipeline as every other
 * Feed_Source: `parseGitLog`, then `runFeedPipeline` (redact commits, redact
 * Kiro_Files, parse artifacts, build the feed). It is synchronous, makes zero
 * network requests, and returns the same manifest on every call.
 */
import { parseGitLog } from "@kiro-shorts/core-parser";
import { DEMO_GIT_LOG } from "./demo/demo-git-log";
import { DEMO_KIRO_FILES } from "./demo/demo-kiro-files";
import { runFeedPipeline } from "./pipeline";
import type { CurrentFeed } from "./types";

/** The Demo_Feed as a Current_Feed with the `demo` Feed_Source. */
export function buildDemoFeed(): CurrentFeed {
  const parsed = parseGitLog(DEMO_GIT_LOG);
  const { manifest, exclusions } = runFeedPipeline(parsed.commits, DEMO_KIRO_FILES, "demo");
  return {
    manifest,
    source: "demo",
    exclusions,
    issueCount: parsed.issues.length,
    skippedCount: 0,
  };
}
