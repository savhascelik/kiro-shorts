/**
 * Feed_View scrolling (Requirements 4.2–4.4, 4.8, 12.6).
 *
 * - When the active index (or the visible list) changes, the active card is
 *   scrolled into view, with `behavior: "auto"` under reduced motion and
 *   `"smooth"` otherwise. The first render is skipped: card 0 is already at
 *   the top, and scrolling on load could move the page.
 * - `onScroll` is debounced by `SCROLL_DEBOUNCE_MS`. It then computes the
 *   snapped index from `scrollTop` and the card stride (first card height plus
 *   the flex gap) and reports it when it differs from the active index. A
 *   programmatic scroll ends on the active card, so it reports nothing.
 *
 * The debounce timer is UI code outside the reels, which the determinism
 * rules allow.
 */
import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

/** Quiet time after the last scroll event before the snapped card is read. */
export const SCROLL_DEBOUNCE_MS = 120;

/** Selector of the card at `index`, from the Reel_Card's `data-reel-index`. */
export function cardSelector(index: number): string {
  return `[data-reel-index="${index}"]`;
}

/**
 * The card index nearest to `scrollTop` for cards `stride` pixels apart,
 * clamped into `[0, count - 1]`; `undefined` when it cannot be computed.
 */
export function snappedIndex(scrollTop: number, stride: number, count: number): number | undefined {
  if (count < 1 || !Number.isFinite(scrollTop) || !Number.isFinite(stride) || stride <= 0) {
    return undefined;
  }
  return Math.min(Math.max(Math.round(scrollTop / stride), 0), count - 1);
}

/** First card height plus the scroller's row gap, or 0 without cards. */
function cardStride(scroller: HTMLElement): number {
  const first = scroller.querySelector<HTMLElement>(cardSelector(0));
  if (first === null) {
    return 0;
  }
  const gap = Number.parseFloat(globalThis.getComputedStyle?.(scroller).rowGap ?? "");
  return first.offsetHeight + (Number.isFinite(gap) ? gap : 0);
}

export interface FeedScrollOptions {
  scrollerRef: RefObject<HTMLElement | null>;
  activeIndex: number;
  count: number;
  /** Changes whenever the visible list changes (new feed or Kind_Filter). */
  listKey: unknown;
  reducedMotion: boolean;
  /** Called with a snapped index that differs from `activeIndex`. */
  onSnap(index: number): void;
}

/** Wires the scroll-into-view effect and returns the debounced `onScroll`. */
export function useFeedScroll({
  scrollerRef,
  activeIndex,
  count,
  listKey,
  reducedMotion,
  onSnap,
}: FeedScrollOptions): () => void {
  const latest = useRef({ activeIndex, count, onSnap });
  latest.current = { activeIndex, count, onSnap };

  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const card = scrollerRef.current?.querySelector<HTMLElement>(cardSelector(activeIndex));
    if (card != null && typeof card.scrollIntoView === "function") {
      card.scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
    }
    // `reducedMotion` only picks the behavior; a preference change alone must not scroll.
  }, [activeIndex, listKey, scrollerRef]);

  const timer = useRef<ReturnType<typeof globalThis.setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      if (timer.current !== undefined) {
        globalThis.clearTimeout(timer.current);
      }
    },
    [],
  );

  return useCallback(() => {
    if (timer.current !== undefined) {
      globalThis.clearTimeout(timer.current);
    }
    timer.current = globalThis.setTimeout(() => {
      timer.current = undefined;
      const scroller = scrollerRef.current;
      if (scroller === null) {
        return;
      }
      const { activeIndex: current, count: total, onSnap: report } = latest.current;
      const index = snappedIndex(scroller.scrollTop, cardStride(scroller), total);
      if (index !== undefined && index !== current) {
        report(index);
      }
    }, SCROLL_DEBOUNCE_MS);
  }, [scrollerRef]);
}
