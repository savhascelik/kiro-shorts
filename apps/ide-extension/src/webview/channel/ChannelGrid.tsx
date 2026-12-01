// The channel's thumbnail grid, or a line that says why it is empty.
import type { ChannelEntry } from "../../shared/channel";
import { mutedStyle } from "../styles";
import { ChannelCard } from "./ChannelCard";
import { gridStyle } from "./channel-styles";
export interface ChannelGridProps {
  entries: readonly ChannelEntry[];
  showFolder: boolean;
  starred: ReadonlySet<string>;
  /** Plays the grid from entry `index`. */
  onPick: (index: number) => void;
  onStar: (id: string, on: boolean) => void;
  onDelete: (id: string) => void;
  empty: string;
}
export function ChannelGrid({ entries, showFolder, starred, onPick, onStar, onDelete, empty }: ChannelGridProps) {
  if (entries.length === 0) return <p style={mutedStyle}>{empty}</p>;
  return (
    <ul style={gridStyle} aria-label="Shorts">
      {entries.map((entry, index) => {
        const id = entry.card.id;
        const on = starred.has(id);
        return (
          <li key={id}>
            <ChannelCard
              entry={entry}
              showFolder={showFolder}
              starred={on}
              onPlay={() => onPick(index)}
              onStar={() => onStar(id, !on)}
              onDelete={() => onDelete(id)}
            />
          </li>
        );
      })}
    </ul>
  );
}
