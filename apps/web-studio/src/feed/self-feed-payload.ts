/**
 * Shape of the `virtual:self-feed` module: this repository's history as a
 * redacted, serialized Reel feed, built at dev/build time by
 * `build/self-feed.ts`. `null` when it could not be built.
 */
import type { ExclusionRecord } from "@kiro-shorts/core-parser";

export interface SelfFeedPayload {
  /** `serializeReelFeed` output; already redacted by core-parser. */
  feedJson: string;
  /** Counted, never displayed verbatim. */
  exclusions: ExclusionRecord[];
  /** Parse_Issues from the git log. */
  issueCount: number;
}
