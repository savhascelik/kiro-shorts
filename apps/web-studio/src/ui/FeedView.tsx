/**
 * Feed_View (Requirements 4.1–4.8, 4.10, 4.11, 5.3, 5.8, 6.1, 6.6, 6.7, 12.3,
 * 12.6): the vertically scrollable, snap-aligned list of Reel_Cards for the
 * Visible_Reels.
 *
 * - A `tabpanel` labelled by the selected tab wraps a focusable `section`
 *   named `Reel feed` and the Previous / Next navigation (Requirements 5.3, 12.3).
 * - One Reel_Card per Visible_Reel, keyed by `reel.id`, so a change of
 *   Active_Reel unmounts the previous Player (Requirements 4.1, 6.1, 6.7).
 * - Keys are handled on the tabpanel, so they work anywhere inside the
 *   Feed_View, including on the nav buttons. `feed-keys.ts` maps them to
 *   intents and applies the text-field, button, and Player guards
 *   (Requirements 4.3, 4.4, 4.11, 6.6). Handled keys call `preventDefault()`.
 * - Scrolling into view and scroll snapping live in `useFeedScroll`
 *   (Requirements 4.2–4.4, 4.8, 12.6).
 * - Zero Visible_Reels render the empty-filter message and no cards
 *   (Requirement 5.8).
 */
import { useCallback, useMemo, useRef, useState } from "react";
import type { Dispatch, KeyboardEvent } from "react";
import { KIND_LABELS } from "../feed/kind-labels";
import { emptyFilterMessage } from "../feed/messages";
import type { HighlighterState } from "../reels/use-highlighter";
import { feedKeyIntent } from "./feed-keys";
import { FeedNav } from "./FeedNav";
import { FEED_PANEL_ID, tabId } from "./FilterTabs";
import { ReelCard } from "./ReelCard";
import type { ReelPlayerHandle } from "./ReelPlayer";
import { stepIndex, visibleReels } from "./studio-reducer";
import type { KindFilter, StudioAction, StudioState } from "./studio-reducer";
import { useFeedScroll } from "./use-feed-scroll";
import { useReducedMotion } from "./use-reduced-motion";

export interface FeedViewProps {
  state: StudioState;
  dispatch: Dispatch<StudioAction>;
  /** Highlighter load state from App's single `useHighlighter()` call (DD4). */
  highlighter: HighlighterState;
  /** Overrides the system reduced-motion preference when set. */
  reducedMotion?: boolean;
}

/** The empty-filter message, or `undefined` for the `all` filter. */
function emptyMessage(filter: KindFilter): string | undefined {
  return filter === "all" ? undefined : emptyFilterMessage(KIND_LABELS[filter]);
}

export function FeedView({ state, dispatch, highlighter, reducedMotion }: FeedViewProps) {
  const { feed, kindFilter, activeIndex } = state;
  const reels = useMemo(() => visibleReels(feed, kindFilter), [feed, kindFilter]);
  const count = reels.length;
  const systemReducedMotion = useReducedMotion();
  const reduced = reducedMotion ?? systemReducedMotion;

  const scrollerRef = useRef<HTMLElement>(null);
  const playerRef = useRef<ReelPlayerHandle>(null);
  // Narration sound: starts muted (autoplay rules), in memory only, and
  // carries over to the next Active_Reel (narrator-voice Requirement 9).
  const [muted, setMuted] = useState(true);
  const toggleMute = useCallback(() => setMuted((value) => !value), []);

  const goTo = useCallback(
    (index: number) => {
      if (index !== activeIndex) {
        dispatch({ type: "active-changed", index });
      }
    },
    [activeIndex, dispatch],
  );
  const step = (delta: -1 | 1) => goTo(stepIndex(activeIndex, count, delta));

  const onScroll = useFeedScroll({
    scrollerRef,
    activeIndex,
    count,
    listKey: reels,
    reducedMotion: reduced,
    onSnap: goTo,
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const intent = feedKeyIntent(event);
    if (intent === undefined) {
      return;
    }
    event.preventDefault();
    if (intent === "toggle") {
      playerRef.current?.toggle();
    } else {
      step(intent === "next" ? 1 : -1);
    }
  };

  const message = count === 0 ? emptyMessage(kindFilter) : undefined;

  return (
    <div
      className="feed-panel"
      role="tabpanel"
      id={FEED_PANEL_ID}
      aria-labelledby={tabId(kindFilter)}
      onKeyDown={onKeyDown}
    >
      <section
        className="feed"
        aria-label="Reel feed"
        tabIndex={0}
        ref={scrollerRef}
        onScroll={onScroll}
      >
        {reels.map((reel, index) => {
          const active = index === activeIndex;
          return (
            <ReelCard
              key={reel.id}
              reel={reel}
              active={active}
              highlighter={highlighter}
              index={index}
              reducedMotion={reduced}
              muted={muted}
              onToggleMute={toggleMute}
              {...(active ? { playerRef } : {})}
            />
          );
        })}
        {message === undefined ? null : <p className="feed-empty">{message}</p>}
      </section>
      <FeedNav
        activeIndex={activeIndex}
        count={count}
        onPrevious={() => step(-1)}
        onNext={() => step(1)}
      />
    </div>
  );
}
