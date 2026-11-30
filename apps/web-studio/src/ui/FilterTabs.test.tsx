// Component tests for Filter_Tabs (Requirements 5.1–5.6, 13.3): tab order and
// labels with counts, WAI-ARIA roles, roving focus with arrow wrap, Home/End,
// and manual activation by click, Enter, and Space.
// Uses only react, react-dom/client, and vitest (no Testing Library).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { KindCounts } from "../feed/kind-labels";
import { FEED_PANEL_ID, FilterTabs, TAB_ORDER, tabId } from "./FilterTabs";
import type { KindFilter } from "./studio-reducer";

declare global {
  // Tells React 19 this environment supports act(), silencing act warnings.
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const COUNTS: KindCounts = {
  all: 15,
  "commit-magic-move": 5,
  "bugfix-story": 4,
  "spec-to-code": 3,
  "steering-brain": 2,
  "hook-xray": 1,
};

describe("FilterTabs", () => {
  let container: HTMLDivElement;
  let root: Root;
  let calls: KindFilter[];

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    calls = [];
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function render(active: KindFilter = "all"): void {
    act(() => {
      root.render(
        <FilterTabs active={active} counts={COUNTS} onChange={(filter) => calls.push(filter)} />,
      );
    });
  }

  function tabs(): HTMLButtonElement[] {
    return Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  }

  function tab(filter: KindFilter): HTMLButtonElement {
    const element = document.getElementById(tabId(filter));
    if (!(element instanceof HTMLButtonElement)) {
      throw new Error(`missing tab ${filter}`);
    }
    return element;
  }

  function press(target: HTMLElement, key: string): void {
    act(() => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  }

  function focusTab(filter: KindFilter): HTMLButtonElement {
    const element = tab(filter);
    act(() => {
      element.focus();
    });
    expect(document.activeElement).toBe(element);
    return element;
  }

  it("renders All then each Reel_Kind tab in order, with label and count", () => {
    render();
    expect(tabs().map((element) => element.textContent)).toEqual([
      "All 15",
      "Magic Move 5",
      "Bugfix 4",
      "Spec → Code 3",
      "Steering 2",
      "Hooks 1",
    ]);
    expect(tabs().map((element) => element.id)).toEqual(TAB_ORDER.map(tabId));
  });

  it("uses the WAI-ARIA tabs pattern with aria-selected and a roving tabIndex", () => {
    render("bugfix-story");
    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();
    expect(tablist?.getAttribute("aria-label")).toBe("Reel kinds");

    for (const element of tabs()) {
      const selected = element.id === tabId("bugfix-story");
      expect(element.getAttribute("aria-selected")).toBe(String(selected));
      expect(element.getAttribute("aria-controls")).toBe(FEED_PANEL_ID);
      expect(element.tabIndex).toBe(selected ? 0 : -1);
    }
  });

  it("moves focus with ArrowRight and ArrowLeft, wrapping at both ends, without activating", () => {
    render();
    press(focusTab("all"), "ArrowRight");
    expect(document.activeElement).toBe(tab("commit-magic-move"));

    press(focusTab("hook-xray"), "ArrowRight");
    expect(document.activeElement).toBe(tab("all"));

    press(focusTab("all"), "ArrowLeft");
    expect(document.activeElement).toBe(tab("hook-xray"));

    press(focusTab("spec-to-code"), "ArrowLeft");
    expect(document.activeElement).toBe(tab("bugfix-story"));

    expect(calls).toEqual([]);
    // Focus moves but the selection stays on the active tab.
    expect(tab("all").getAttribute("aria-selected")).toBe("true");
  });

  it("moves focus to the first and last tab with Home and End, without activating", () => {
    render();
    press(focusTab("spec-to-code"), "End");
    expect(document.activeElement).toBe(tab("hook-xray"));

    press(focusTab("spec-to-code"), "Home");
    expect(document.activeElement).toBe(tab("all"));

    expect(calls).toEqual([]);
  });

  it("calls onChange with the tab's filter on click, Enter, and Space", () => {
    render();
    act(() => {
      tab("steering-brain").click();
    });
    press(focusTab("bugfix-story"), "Enter");
    press(focusTab("hook-xray"), " ");

    expect(calls).toEqual(["steering-brain", "bugfix-story", "hook-xray"]);
  });

  it("ignores keys that neither move focus nor activate", () => {
    render();
    const start = focusTab("bugfix-story");
    press(start, "a");
    press(start, "ArrowDown");
    expect(document.activeElement).toBe(start);
    expect(calls).toEqual([]);
  });
});
