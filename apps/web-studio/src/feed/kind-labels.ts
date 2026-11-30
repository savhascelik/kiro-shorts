/**
 * Reel_Kind order and Kind_Labels for the Filter_Tabs (Requirement 5.1).
 * core-parser does not export `REEL_KINDS`, so the studio keeps its own
 * order, matching the core-parser feed order.
 */
import type { Reel, ReelKind } from "@kiro-shorts/core-parser";

/** Reel_Kinds in Filter_Tabs order, after All. */
export const KIND_ORDER: readonly ReelKind[] = Object.freeze([
  "commit-magic-move",
  "bugfix-story",
  "spec-to-code",
  "steering-brain",
  "hook-xray",
]);

/** User-facing Kind_Label for each Reel_Kind. */
export const KIND_LABELS: Readonly<Record<ReelKind, string>> = Object.freeze({
  "commit-magic-move": "Magic Move",
  "bugfix-story": "Bugfix",
  "spec-to-code": "Spec → Code",
  "steering-brain": "Steering",
  "hook-xray": "Hooks",
});

/** Reel counts per tab: `all` plus one entry per Reel_Kind. */
export type KindCounts = Record<"all" | ReelKind, number>;

/** Counts the Reels each Filter_Tab selects (Requirement 5.2). */
export function kindCounts(reels: readonly Reel[]): KindCounts {
  const counts: KindCounts = {
    all: reels.length,
    "commit-magic-move": 0,
    "bugfix-story": 0,
    "spec-to-code": 0,
    "steering-brain": 0,
    "hook-xray": 0,
  };
  for (const reel of reels) {
    counts[reel.kind] += 1;
  }
  return counts;
}
