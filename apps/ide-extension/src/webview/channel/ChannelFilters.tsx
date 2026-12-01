// The channel's filter toggles ("This workspace" lists this window's
// folders, "All windows" every stored short) and Play all.
import { Codicon } from "../Codicon";
import { disabledStyle, primaryButtonStyle } from "../styles";
import { filterBarStyle, toggleStyle } from "./channel-styles";
export type ChannelFilter = "here" | "all";
export interface ChannelFiltersProps {
  filter: ChannelFilter;
  onFilter: (filter: ChannelFilter) => void;
  canPlay: boolean;
  onPlayAll: () => void;
}
const playAllStyle = { ...primaryButtonStyle, display: "inline-flex", alignItems: "center", gap: 4 } as const;
export function ChannelFilters({ filter, onFilter, canPlay, onPlayAll }: ChannelFiltersProps) {
  return (
    <div style={filterBarStyle} role="toolbar" aria-label="Channel filters">
      <button type="button" style={toggleStyle(filter === "here")} aria-pressed={filter === "here"} onClick={() => onFilter("here")}>
        This workspace
      </button>
      <button type="button" style={toggleStyle(filter === "all")} aria-pressed={filter === "all"} onClick={() => onFilter("all")}>
        All windows
      </button>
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
