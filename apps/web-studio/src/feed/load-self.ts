/**
 * Self_Feed: this repository's own history as the default Current_Feed.
 *
 * The payload is built at dev/build time (build/self-feed.ts) and is already
 * redacted and serialized by core-parser. Here it is only validated with
 * `parseReelFeedJson`, like an uploaded Storyboard_JSON file. It is `undefined`
 * when the payload is missing, invalid, or has no Reels; the studio then
 * starts with the Demo_Feed. Zero network requests.
 */
import { parseReelFeedJson } from "@kiro-shorts/core-parser";
import selfFeedPayload from "virtual:self-feed";
import type { SelfFeedPayload } from "./self-feed-payload";
import type { CurrentFeed } from "./types";

/** The Self_Feed for `payload`, or `undefined` when it cannot be used. */
export function buildSelfFeed(payload: SelfFeedPayload | null): CurrentFeed | undefined {
  if (payload === null) {
    return undefined;
  }
  const parsed = parseReelFeedJson(payload.feedJson);
  if (!parsed.ok || parsed.manifest.reels.length === 0) {
    return undefined;
  }
  return {
    manifest: parsed.manifest,
    source: "self",
    exclusions: payload.exclusions,
    issueCount: payload.issueCount,
    skippedCount: 0,
  };
}

/** The bundled Self_Feed, built once at module load. */
export const SELF_FEED: CurrentFeed | undefined = buildSelfFeed(selfFeedPayload);
