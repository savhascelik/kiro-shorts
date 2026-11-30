// Test-only harness for the Feed_View component tests (FeedView*.test.tsx).
// It mounts FeedView under the real studioReducer, so dispatches flow back
// into the view, and offers DOM queries and event helpers. Only Vitest imports
// this module; the production bundle never does. The test files mock
// ReelPlayer themselves with vi.mock before importing this harness.
import { act, useReducer } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildDemoFeed } from "../feed/load-demo";
import type { CurrentFeed } from "../feed/types";
import type { HighlighterState } from "../reels/use-highlighter";
import { FeedView } from "./FeedView";
import { initialStudioState, studioReducer } from "./studio-reducer";
import type { StudioState } from "./studio-reducer";

declare global {
  // Tells React 19 this environment supports act(), silencing act warnings.
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** A ready highlighter with no Shiki instance: the Player gets plain code. */
export const READY: HighlighterState = { status: "ready", highlighter: undefined };

/** The Demo_Feed, built once for every Feed_View test. */
export const DEMO_FEED: CurrentFeed = buildDemoFeed();

function Harness({ init, highlighter }: { init: StudioState; highlighter: HighlighterState }) {
  const [state, dispatch] = useReducer(studioReducer, init);
  return <FeedView state={state} dispatch={dispatch} highlighter={highlighter} />;
}

export interface FeedViewHarness {
  container: HTMLDivElement;
  /** Mounts a fresh Feed_View; every call starts from `init`. */
  render(init?: StudioState, highlighter?: HighlighterState): void;
  unmount(): void;
  cards(): HTMLElement[];
  feed(): HTMLElement;
  button(name: "Previous" | "Next"): HTMLButtonElement;
  /** Index of the single card with `aria-current="true"`. */
  activeIndex(): number;
  position(): string | null | undefined;
  /** Dispatches a keydown on `target`; returns true when it was prevented. */
  press(target: Element, key: string): boolean;
  click(target: HTMLButtonElement): void;
}

export function createFeedViewHarness(): FeedViewHarness {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let mounts = 0;

  const harness: FeedViewHarness = {
    container,
    render(init = initialStudioState(DEMO_FEED), highlighter = READY) {
      mounts += 1;
      act(() => {
        // A new key remounts the Harness, so useReducer starts from `init`.
        root.render(<Harness key={mounts} init={init} highlighter={highlighter} />);
      });
    },
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
    cards: () => Array.from(container.querySelectorAll<HTMLElement>("article.reel-card")),
    feed() {
      const element = container.querySelector<HTMLElement>('section[aria-label="Reel feed"]');
      if (element === null) throw new Error("missing feed section");
      return element;
    },
    button(name) {
      const found = Array.from(container.querySelectorAll("button")).find(
        (element) => element.textContent === name,
      );
      if (found === undefined) throw new Error(`missing ${name} button`);
      return found;
    },
    activeIndex() {
      const active = container.querySelectorAll<HTMLElement>('[aria-current="true"]');
      if (active.length !== 1) throw new Error(`expected one active card, found ${active.length}`);
      return Number(active[0]?.dataset["reelIndex"]);
    },
    position: () => container.querySelector(".feed-position")?.textContent,
    press(target, key) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      act(() => {
        target.dispatchEvent(event);
      });
      return event.defaultPrevented;
    },
    click(target) {
      act(() => {
        target.click();
      });
    },
  };
  return harness;
}
