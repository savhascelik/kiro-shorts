import { describe, expect, it } from "vitest";
import { buildDemoFeed } from "../feed/load-demo";
import type { CurrentFeed } from "../feed/types";
import {
  activeAnnouncement,
  initialStudioState,
  stepIndex,
  studioReducer,
  visibleReels,
} from "./studio-reducer";

const demo = buildDemoFeed();

describe("studioReducer", () => {
  it("feed-loaded resets filter, active index, and alerts", () => {
    const failed = studioReducer(
      { ...initialStudioState(demo), kindFilter: "hook-xray", activeIndex: 3 },
      { type: "load-failed", error: { kind: "network" } },
    );
    const loaded = studioReducer(failed, { type: "feed-loaded", feed: demo });
    expect(loaded.kindFilter).toBe("all");
    expect(loaded.activeIndex).toBe(0);
    expect(loaded.alertLines).toEqual([]);
    const first = demo.manifest.reels[0];
    expect(first).toBeDefined();
    expect(loaded.statusMessage).toContain(
      activeAnnouncement(1, demo.manifest.reels.length, first?.title ?? ""),
    );
  });

  it("feed-loaded reports skipped, issue counts, and an empty github feed", () => {
    const empty: CurrentFeed = {
      ...demo,
      source: "github",
      manifest: { ...demo.manifest, reels: [] },
      skippedCount: 2,
      issueCount: 3,
    };
    const state = studioReducer(initialStudioState(demo), { type: "feed-loaded", feed: empty });
    expect(state.statusMessage).toBe(
      "2 items skipped. 3 parse issues. No reels could be built from this repository",
    );
  });

  it("load-failed and load-cancelled keep the Current_Feed", () => {
    const start = studioReducer(initialStudioState(demo), { type: "load-started" });
    const failed = studioReducer(start, { type: "load-failed", error: { kind: "repo-not-found" } });
    expect(failed.feed).toBe(demo);
    expect(failed.loadStatus).toBe("idle");
    expect(failed.alertLines).toEqual(["Repository not found or not public"]);
    const cancelled = studioReducer(start, { type: "load-cancelled" });
    expect(cancelled.feed).toBe(demo);
    expect(cancelled.loadStatus).toBe("idle");
  });

  it("filter-changed resets the index and active-changed clamps and announces", () => {
    const count = demo.manifest.reels.length;
    const moved = studioReducer(initialStudioState(demo), { type: "active-changed", index: 99 });
    expect(moved.activeIndex).toBe(count - 1);
    const last = demo.manifest.reels[count - 1];
    expect(moved.statusMessage).toBe(activeAnnouncement(count, count, last?.title ?? ""));
    const filtered = studioReducer(moved, { type: "filter-changed", filter: "commit-magic-move" });
    expect(filtered.activeIndex).toBe(0);
    expect(visibleReels(filtered.feed, filtered.kindFilter).every((r) => r.kind === "commit-magic-move")).toBe(true);
  });
});

describe("stepIndex", () => {
  it("clamps with no wrap", () => {
    expect(stepIndex(0, 3, -1)).toBe(0);
    expect(stepIndex(2, 3, 1)).toBe(2);
    expect(stepIndex(1, 3, 1)).toBe(2);
    expect(stepIndex(0, 0, 1)).toBe(0);
  });
});
