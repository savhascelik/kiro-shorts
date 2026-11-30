/**
 * Feed_View navigation (Requirements 4.5–4.7, 4.10): Previous and Next buttons
 * around the `<position> / <count>` indicator. Previous is disabled on the
 * first Visible_Reel and Next on the last; both are disabled with no reels.
 */

export interface FeedNavProps {
  /** Index of the Active_Reel in the Visible_Reels. */
  activeIndex: number;
  /** Number of Visible_Reels. */
  count: number;
  onPrevious(): void;
  onNext(): void;
}

/** `<position> / <count>`, with position 0 when no reel is visible (Requirement 4.10). */
export function positionText(activeIndex: number, count: number): string {
  const position = count < 1 ? 0 : activeIndex + 1;
  return `${position} / ${count}`;
}

export function FeedNav({ activeIndex, count, onPrevious, onNext }: FeedNavProps) {
  return (
    <nav className="feed-nav" aria-label="Reel navigation">
      <button
        type="button"
        className="button"
        disabled={count < 1 || activeIndex <= 0}
        onClick={onPrevious}
      >
        Previous
      </button>
      <span className="feed-position">{positionText(activeIndex, count)}</span>
      <button
        type="button"
        className="button"
        disabled={count < 1 || activeIndex >= count - 1}
        onClick={onNext}
      >
        Next
      </button>
    </nav>
  );
}
