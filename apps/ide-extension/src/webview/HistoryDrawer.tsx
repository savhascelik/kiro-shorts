// The small history list over the feed: each story's title, how long ago it
// ended and its line counts. A click jumps to that story; Escape closes.
import { useEffect } from "react";
import type { StoryCard } from "../shared/story";
import { drawerStyle, ellipsisStyle, listStyle, mutedStyle, rowButtonStyle } from "./styles";
import { timeAgo } from "./time-ago";
export interface HistoryDrawerProps {
  cards: readonly StoryCard[];
  activeId: string | null;
  onPick: (index: number) => void;
  onClose: () => void;
}
function counts(card: StoryCard): string {
  if (card.totals !== null) return `+${card.totals.added} -${card.totals.removed}`;
  return `${card.files.length} files`;
}
export function HistoryDrawer({ cards, activeId, onPick, onClose }: HistoryDrawerProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const now = Date.now();
  return (
    <div role="dialog" aria-label="History" style={drawerStyle}>
      <ul style={listStyle}>
        {cards.map((card, index) => (
          <li key={card.id}>
            <button
              type="button"
              style={rowButtonStyle(card.id === activeId)}
              aria-current={card.id === activeId ? "true" : undefined}
              onClick={() => onPick(index)}
            >
              <span style={ellipsisStyle}>{card.title}</span>
              <span style={mutedStyle}>{timeAgo(card.endedAt, now)}</span>
              <span style={mutedStyle}>{counts(card)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
