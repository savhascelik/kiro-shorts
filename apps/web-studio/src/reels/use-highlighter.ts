// React hook exposing the Highlighter load state (Requirements 8.4, 8.6, 8.7).
// The Studio calls it once at mount (DD4). No timers: the state changes only
// when the highlighter promise settles.
import { useEffect, useState } from "react";
import type { HighlighterCore } from "shiki/core";
import { getReelHighlighter } from "./highlighter";

/** Load state of the Highlighter. `highlighter` is set only when `ready`. */
export interface HighlighterState {
  status: "loading" | "ready" | "failed";
  highlighter?: HighlighterCore;
}

const LOADING: HighlighterState = { status: "loading" };
const FAILED: HighlighterState = { status: "failed" };

/**
 * Starts loading the Highlighter on mount and reports its state.
 * Any rejection, or a synchronous throw from `load`, maps to `failed`.
 *
 * @param load highlighter factory; defaults to the memoized `getReelHighlighter`.
 */
export function useHighlighter(
  load: () => Promise<HighlighterCore> = getReelHighlighter,
): HighlighterState {
  const [state, setState] = useState<HighlighterState>(LOADING);

  useEffect(() => {
    let active = true;
    // `Promise.resolve().then(load)` turns a synchronous throw into a rejection.
    Promise.resolve()
      .then(load)
      .then(
        (highlighter) => {
          if (active) setState({ status: "ready", highlighter });
        },
        () => {
          if (active) setState(FAILED);
        },
      );
    return () => {
      active = false;
    };
  }, [load]);

  return state;
}
