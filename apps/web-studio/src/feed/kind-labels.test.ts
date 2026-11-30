// apps/web-studio/src/feed/kind-labels.test.ts
// Kind_Label order and per-tab counts (Requirements 5.1, 5.2).
import { describe, expect, it } from "vitest";
import type { Reel, ReelKind } from "@kiro-shorts/core-parser";
import { KIND_LABELS, KIND_ORDER, kindCounts } from "./kind-labels";

function reel(id: string, kind: ReelKind): Reel {
  return { id, kind, title: id, durationInFrames: 30, scenes: [] };
}

describe("kind labels", () => {
  it("lists the Kind_Labels in Filter_Tabs order", () => {
    expect(KIND_ORDER.map((kind) => KIND_LABELS[kind])).toEqual([
      "Magic Move",
      "Bugfix",
      "Spec → Code",
      "Steering",
      "Hooks",
    ]);
  });

  it("counts reels per kind plus all", () => {
    const counts = kindCounts([
      reel("a", "bugfix-story"),
      reel("b", "bugfix-story"),
      reel("c", "hook-xray"),
    ]);
    expect(counts).toEqual({
      all: 3,
      "commit-magic-move": 0,
      "bugfix-story": 2,
      "spec-to-code": 0,
      "steering-brain": 0,
      "hook-xray": 1,
    });
  });
});
