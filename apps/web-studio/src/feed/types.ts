/**
 * Feed loading types shared by every Feed_Source module, the feed loader
 * hook, and the studio reducer. Type-only imports from the core-parser
 * Public_API; no parsing logic lives here.
 */
import type {
  ExclusionRecord,
  ReelFeedManifest,
  RepoUrlErrorCode,
  ValidationError,
} from "@kiro-shorts/core-parser";

/** Where the Current_Feed came from. */
export type FeedSource =
  | "showcase"
  | "self"
  | "demo"
  | "github"
  | "git-log-file"
  | "storyboard-file";

/** The feed the studio is showing. */
export interface CurrentFeed {
  /** From `buildReelFeed` or `parseReelFeedJson` with `ok: true` only. */
  manifest: ReelFeedManifest;
  source: FeedSource;
  /** Counted, never displayed verbatim. */
  exclusions: ExclusionRecord[];
  /** Parse_Issues (git log) or mapping issues (github). */
  issueCount: number;
  /** Skipped commits and Kiro_Files (github). */
  skippedCount: number;
}

/** A typed load failure. The previous Current_Feed is kept on every kind. */
export type LoadError =
  | { kind: "invalid-url"; code: RepoUrlErrorCode }
  /** HTTP 404 on the commit list. */
  | { kind: "repo-not-found" }
  /** HTTP 403 or 429 with `X-RateLimit-Remaining: 0`. */
  | { kind: "rate-limited" }
  /** Commit list request failed without an HTTP response. */
  | { kind: "network" }
  /** Any other non-2xx status on the commit list. */
  | { kind: "http"; status: number }
  | { kind: "file-too-large" }
  | { kind: "file-read-failed" }
  | { kind: "no-commits" }
  | { kind: "invalid-storyboard"; errors: ValidationError[] };

/** Result of a synchronous Feed_Source load. */
export type LoadResult =
  | { ok: true; feed: CurrentFeed }
  | { ok: false; error: LoadError };
