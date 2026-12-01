// The channel's thumbnail grid, or a line that says why it is empty.
import type { ChannelEntry } from "../../shared/channel";
import { mutedStyle } from "../styles";
import { ChannelCard } from "./ChannelCard";
import { gridStyle } from "./channel-styles";
export interface ChannelGridProps {
  entries: readonly ChannelEntry[];
  showFolder: boolean;
  /** Plays the grid from entry `index`. */
  onPick: (index: number) => void;
  empty: string;
}
export function ChannelGrid({ entries, showFolder, onPick, empty }: ChannelGridProps) {
  if (entries.length === 0) return <p style={mutedStyle}>{empty}</p>;
  return (
    <ul style={gridStyle} aria-label="Shorts">
      {entries.map((entry, index) => (
        <li key={entry.card.id}>
          <ChannelCard entry={entry} showFolder={showFolder} onPlay={() => onPick(index)} />
        </li>
      ))}
    </ul>
  );
}
