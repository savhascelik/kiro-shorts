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
      { type: "load-failed", error: { kind: "file-read-failed" } },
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

  it("feed-loaded reports skipped and issue counts", () => {
    const empty: CurrentFeed = {
      ...demo,
      source: "git-log-file",
      manifest: { ...demo.manifest, reels: [] },
      skippedCount: 2,
      issueCount: 3,
    };
    const state = studioReducer(initialStudioState(demo), { type: "feed-loaded", feed: empty });
    expect(state.statusMessage).toBe("2 items skipped. 3 parse issues");
  });

  it("load-failed keeps the Current_Feed", () => {
    const start = studioReducer(initialStudioState(demo), { type: "load-started" });
    const failed = studioReducer(start, { type: "load-failed", error: { kind: "file-too-large" } });
    expect(failed.feed).toBe(demo);
    expect(failed.loadStatus).toBe("idle");
    expect(failed.alertLines).toEqual(["File is larger than 5 MB"]);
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
