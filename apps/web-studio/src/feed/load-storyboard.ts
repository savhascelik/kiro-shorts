/**
 * Loads a Narrator Storyboard_JSON file as a Current_Feed
 * (Requirements 10.4, 10.5, 10.6, 11.1).
 *
 * Only a manifest returned by `parseReelFeedJson` with `ok: true` becomes a
 * Current_Feed. Validation_Errors are passed through unchanged; the studio
 * formats them as `<code> at <path>` and never shows their `message`.
 */
import { parseReelFeedJson } from "@kiro-shorts/core-parser";
import type { LoadResult } from "./types";

/** Storyboard_JSON text → `storyboard-file` feed, or `invalid-storyboard`. */
export function loadStoryboardText(text: string): LoadResult {
  const result = parseReelFeedJson(text);
  if (!result.ok) {
    return { ok: false, error: { kind: "invalid-storyboard", errors: result.errors } };
  }
  return {
    ok: true,
    feed: {
      manifest: result.manifest,
      source: "storyboard-file",
      exclusions: [],
      issueCount: 0,
      skippedCount: 0,
    },
  };
}
