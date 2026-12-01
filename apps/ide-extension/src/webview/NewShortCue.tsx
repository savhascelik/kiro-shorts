// The New short cue at the top of the feed: the newest short that became
// ready while the view was open (or hidden), and how many more there are.
// Clicking it moves to that story; Dismiss clears the cue. Panel chrome:
// codicons and theme variables only.
import type { StoryCard } from "../shared/story";
import { Codicon } from "./Codicon";
import { cueButtonStyle, cueStyle, iconButtonStyle } from "./styles";
export interface NewShortCueProps {
  /** Cards of the fresh stories that are not on screen, newest first. */
  cards: readonly StoryCard[];
  onOpen: (card: StoryCard) => void;
  onDismiss: () => void;
}
export function NewShortCue({ cards, onOpen, onDismiss }: NewShortCueProps) {
  const first = cards[0];
  if (first === undefined) return null;
  const more = cards.length - 1;
  return (
    <div style={cueStyle} role="status" data-testid="new-short-cue">
      <Codicon name="sparkle" />
      <button
        type="button"
        style={cueButtonStyle}
        aria-label={`Open new short: ${first.title}`}
        title={first.title}
        onClick={() => onOpen(first)}
      >
        New short: {first.title}
        {more > 0 ? ` and ${more} more` : ""}
      </button>
      <button type="button" style={iconButtonStyle} aria-label="Dismiss new shorts" title="Dismiss" onClick={onDismiss}>
        <Codicon name="close" />
      </button>
    </div>
  );
}
