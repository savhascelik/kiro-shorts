// The channel's filter toggles ("This workspace" lists this window's
// folders, "All windows" every stored short, "Starred" the starred shorts of
// all windows) and Play all.
import { Codicon } from "../Codicon";
import { disabledStyle, primaryButtonStyle } from "../styles";
import { filterBarStyle, toggleStyle } from "./channel-styles";
export type ChannelFilter = "here" | "all" | "starred";
export interface ChannelFiltersProps {
  filter: ChannelFilter;
  onFilter: (filter: ChannelFilter) => void;
  canPlay: boolean;
  onPlayAll: () => void;
}
const FILTERS: readonly { value: ChannelFilter; label: string }[] = [
  { value: "here", label: "This workspace" },
  { value: "all", label: "All windows" },
  { value: "starred", label: "Starred" },
];
const playAllStyle = { ...primaryButtonStyle, display: "inline-flex", alignItems: "center", gap: 4 } as const;
export function ChannelFilters({ filter, onFilter, canPlay, onPlayAll }: ChannelFiltersProps) {
  return (
    <div style={filterBarStyle} role="toolbar" aria-label="Channel filters">
      {FILTERS.map(({ value, label }) => (
        <button key={value} type="button" style={toggleStyle(filter === value)} aria-pressed={filter === value} onClick={() => onFilter(value)}>
          {label}
        </button>
      ))}
      <button
        type="button"
        style={canPlay ? playAllStyle : { ...playAllStyle, ...disabledStyle }}
        disabled={!canPlay}
        onClick={onPlayAll}
      >
        <Codicon name="play" />
        Play all
      </button>
    </div>
  );
}
