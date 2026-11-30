/**
 * Self_Feed builder: this repository's own history as a redacted Reel feed,
 * built at dev/build time in Node.
 *
 * The reader and the core-parser pipeline live in `@kiro-shorts/narrator-voice`
 * (`readGitLog`, `readKiroFiles`, `buildRepoFeed`), so the Self_Feed and the
 * narrated showcase start from exactly the same input. Only redacted,
 * serialized content reaches the browser bundle; raw diffs never do.
 * Returns `null` when git is unavailable or no Reel can be built.
 *
 * Loaded through Vite's `runnerImport` by `self-feed-plugin.ts`, so the
 * workspace `source` export condition resolves the packages to their
 * TypeScript source without a prior build.
 */
import { serializeReelFeed } from "@kiro-shorts/core-parser";
import { buildRepoFeed, readGitLog, readKiroFiles, repoRoot } from "@kiro-shorts/narrator-voice";
import type { SelfFeedPayload } from "../src/feed/self-feed-payload";

/** Reads the repository containing `fromDir` and builds its Self_Feed payload. */
export function createSelfFeedPayload(fromDir: string): SelfFeedPayload | null {
  const root = repoRoot(fromDir);
  const feed = buildRepoFeed(readGitLog(root), readKiroFiles(root));
  if (feed === null) {
    return null;
  }
  return {
    feedJson: serializeReelFeed(feed.manifest),
    exclusions: feed.exclusions,
    issueCount: feed.issueCount,
  };
}
