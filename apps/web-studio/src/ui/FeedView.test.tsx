// Component tests for Feed_View navigation (Requirements 4.3–4.7, 4.10, 4.11,
// 6.6, 13.3): ArrowDown/PageDown/ArrowUp/PageUp, Previous and Next disabled at
// the ends, the position indicator, keys left to text fields, and the Space/K
// toggle call. Rendering, the empty filter, the single Player, and scroll snap
// are in FeedView.render.test.tsx.
// ReelPlayer is mocked, so no Remotion Player mounts. Uses only react,
// react-dom/client, and vitest (no Testing Library).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReelPlayerProps } from "./ReelPlayer";
import { DEMO_FEED, createFeedViewHarness } from "./FeedViewHarness";
import type { FeedViewHarness } from "./FeedViewHarness";
import { visibleReels } from "./studio-reducer";

const { toggleSpy } = vi.hoisted(() => ({ toggleSpy: vi.fn() }));

// Keeps the `reel-player` root class (the "inside the Player" guard) and
// exposes `toggle` through the ref, backed by `toggleSpy`.
vi.mock("./ReelPlayer", async () => {
  const React = await import("react");
  function ReelPlayer({ reel, ref }: ReelPlayerProps) {
    React.useImperativeHandle(ref, () => ({ toggle: toggleSpy }), []);
    return React.createElement(
      "div",
      { className: "reel-player", "data-testid": "mock-player", "data-reel-id": reel.id },
      React.createElement("button", { type: "button" }, "Play"),
    );
  }
  return { ReelPlayer };
});

describe("FeedView navigation", () => {
  const reels = visibleReels(DEMO_FEED, "all");
  let h: FeedViewHarness;

  beforeEach(() => {
    h = createFeedViewHarness();
    toggleSpy.mockClear();
  });

  afterEach(() => {
    h.unmount();
  });

  it("moves with ArrowDown/PageDown and ArrowUp/PageUp and updates the position indicator", () => {
    h.render();
    const count = reels.length;
    expect(h.activeIndex()).toBe(0);
    expect(h.position()).toBe(`1 / ${count}`);

    expect(h.press(h.feed(), "ArrowDown")).toBe(true);
    expect(h.activeIndex()).toBe(1);
    h.press(h.feed(), "PageDown");
    expect(h.activeIndex()).toBe(2);
    expect(h.position()).toBe(`3 / ${count}`);

    h.press(h.feed(), "ArrowUp");
    expect(h.activeIndex()).toBe(1);
    h.press(h.feed(), "PageUp");
    expect(h.activeIndex()).toBe(0);
    expect(h.position()).toBe(`1 / ${count}`);
  });

  it("navigates with Previous and Next, disabled at the ends with the Active_Reel unchanged", () => {
    h.render();
    const last = reels.length - 1;
    expect(h.button("Previous").disabled).toBe(true);
    h.press(h.feed(), "ArrowUp");
    h.press(h.feed(), "PageUp");
    h.click(h.button("Previous"));
    expect(h.activeIndex()).toBe(0);

    for (let step = 0; step < last; step += 1) {
      expect(h.button("Next").disabled).toBe(false);
      h.click(h.button("Next"));
    }
    expect(h.activeIndex()).toBe(last);
    expect(h.position()).toBe(`${last + 1} / ${reels.length}`);
    expect(h.button("Next").disabled).toBe(true);
    expect(h.button("Previous").disabled).toBe(false);
    h.press(h.feed(), "ArrowDown");
    h.press(h.feed(), "PageDown");
    h.click(h.button("Next"));
    expect(h.activeIndex()).toBe(last);

    h.click(h.button("Previous"));
    expect(h.activeIndex()).toBe(last - 1);
  });

  it("leaves navigation and toggle keys to a text field inside the Feed_View", () => {
    h.render();
    for (const tag of ["input", "textarea"] as const) {
      const field = document.createElement(tag);
      h.feed().appendChild(field);
      for (const key of ["ArrowDown", "PageDown", "ArrowUp", "PageUp", " ", "k"]) {
        expect(h.press(field, key)).toBe(false);
      }
      field.remove();
    }
    expect(h.activeIndex()).toBe(0);
    expect(toggleSpy).not.toHaveBeenCalled();
  });

  it("calls the Player toggle on Space, k, and K, but not from a button or the Player", () => {
    h.render();
    expect(h.press(h.feed(), " ")).toBe(true);
    h.press(h.feed(), "k");
    h.press(h.feed(), "K");
    expect(toggleSpy).toHaveBeenCalledTimes(3);

    expect(h.press(h.button("Next"), " ")).toBe(false);
    const playerButton = h.container.querySelector('[data-testid="mock-player"] button');
    if (playerButton === null) throw new Error("missing mock player button");
    expect(h.press(playerButton, "k")).toBe(false);
    expect(toggleSpy).toHaveBeenCalledTimes(3);

    // Arrow keys still navigate from a button.
    h.press(h.button("Next"), "ArrowDown");
    expect(h.activeIndex()).toBe(1);
  });
});
