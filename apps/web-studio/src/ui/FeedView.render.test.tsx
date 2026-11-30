// Component tests for Feed_View rendering (Requirements 4.1, 4.8, 5.8, 6.1,
// 13.3): one Reel_Card per Visible_Reel, the empty-filter message, exactly one
// Player in the Active_Reel's card, and scroll snap selecting the Active_Reel.
// Navigation keys and buttons are in FeedView.test.tsx.
// ReelPlayer is mocked, so no Remotion Player mounts. Uses only react,
// react-dom/client, and vitest (no Testing Library).
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentFeed } from "../feed/types";
import type { HighlighterState } from "../reels/use-highlighter";
import { reelCardLabel } from "./ReelCard";
import type { ReelPlayerProps } from "./ReelPlayer";
import { DEMO_FEED, READY, createFeedViewHarness } from "./FeedViewHarness";
import type { FeedViewHarness } from "./FeedViewHarness";
import { initialStudioState, studioReducer, visibleReels } from "./studio-reducer";

vi.mock("./ReelPlayer", async () => {
  const React = await import("react");
  function ReelPlayer({ reel, ref }: ReelPlayerProps) {
    React.useImperativeHandle(ref, () => ({ toggle: () => undefined }), []);
    return React.createElement("div", {
      className: "reel-player",
      "data-testid": "mock-player",
      "data-reel-id": reel.id,
    });
  }
  return { ReelPlayer };
});

describe("FeedView rendering", () => {
  const reels = visibleReels(DEMO_FEED, "all");
  let h: FeedViewHarness;

  beforeEach(() => {
    h = createFeedViewHarness();
  });

  afterEach(() => {
    h.unmount();
    vi.useRealTimers();
  });

  const labels = () => h.cards().map((card) => card.getAttribute("aria-label"));

  it("renders one Reel_Card per Visible_Reel in order, for all and a filtered tab", () => {
    h.render();
    expect(labels()).toEqual(reels.map(reelCardLabel));

    const bugfix = visibleReels(DEMO_FEED, "bugfix-story");
    expect(bugfix.length).toBeGreaterThan(0);
    h.render(
      studioReducer(initialStudioState(DEMO_FEED), {
        type: "filter-changed",
        filter: "bugfix-story",
      }),
    );
    expect(labels()).toEqual(bugfix.map(reelCardLabel));
  });

  it("shows the empty-filter message and zero cards when the filter selects no reels", () => {
    const withoutHooks: CurrentFeed = {
      ...DEMO_FEED,
      manifest: {
        ...DEMO_FEED.manifest,
        reels: reels.filter((reel) => reel.kind !== "hook-xray"),
      },
    };
    h.render(
      studioReducer(initialStudioState(withoutHooks), {
        type: "filter-changed",
        filter: "hook-xray",
      }),
    );
    expect(h.cards()).toHaveLength(0);
    expect(h.container.querySelector(".feed-empty")?.textContent).toBe(
      "No Hooks reels in this feed",
    );
    expect(h.position()).toBe("0 / 0");
    expect(h.button("Previous").disabled).toBe(true);
    expect(h.button("Next").disabled).toBe(true);
  });

  it.each<HighlighterState>([READY, { status: "failed" }])(
    "mounts exactly one Player, in the Active_Reel's card (highlighter $status)",
    (highlighter) => {
      h.render(initialStudioState(DEMO_FEED), highlighter);
      const expectOnePlayerAt = (index: number) => {
        const players = h.container.querySelectorAll<HTMLElement>('[data-testid="mock-player"]');
        expect(players).toHaveLength(1);
        expect(players[0]?.closest("article")?.dataset["reelIndex"]).toBe(String(index));
        expect(players[0]?.dataset["reelId"]).toBe(reels[index]?.id);
      };
      expectOnePlayerAt(0);
      h.press(h.feed(), "ArrowDown");
      expectOnePlayerAt(1);
    },
  );

  it("makes the snapped card the Active_Reel 120 ms after scrolling stops", () => {
    vi.useFakeTimers();
    h.render();
    const first = h.cards()[0];
    if (first === undefined) throw new Error("missing first card");
    // jsdom has no layout: stub the stride (card height; no row gap) and scrollTop.
    Object.defineProperty(first, "offsetHeight", { configurable: true, value: 500 });
    const section = h.feed();
    const scrollTo = (top: number) => {
      Object.defineProperty(section, "scrollTop", { configurable: true, value: top });
      act(() => {
        section.dispatchEvent(new Event("scroll"));
      });
    };
    const wait = (ms: number) => {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    };

    scrollTo(900);
    wait(60);
    scrollTo(1000); // restarts the debounce
    wait(119);
    expect(h.activeIndex()).toBe(0);
    wait(1);
    expect(h.activeIndex()).toBe(2);
    expect(h.position()).toBe(`3 / ${reels.length}`);

    // A scroll that settles on the active card changes nothing.
    scrollTo(1100);
    wait(120);
    expect(h.activeIndex()).toBe(2);
  });
});
