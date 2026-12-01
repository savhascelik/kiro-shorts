// The vertical button rail on the short: play, mute, persona, star, go to the code
// moment's file and line, make or rewrite the short, and narrate it in Kiro
// chat. The last three act on a story of this window only, so a short of
// another window shows just play, mute, persona and star. On a short stage the
// buttons are compact. Codicons only; each button names its action in
// `aria-label` and `title`.
import type { RefObject } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import { Codicon } from "./Codicon";
import {
  COMPACT_RAIL_ICON_SIZE,
  compactRailButtonStyle,
  compactRailStyle,
  disabledStyle,
  RAIL_ICON_SIZE,
  railButtonStyle,
  railStyle,
} from "./styles";
import { usePlayerStatus } from "./use-player-status";
export interface ActionRailProps {
  player: RefObject<PlayerRef | null>;
  /** Changes when a player mounts or unmounts. */
  playerKey: unknown;
  hasShort: boolean;
  /** Smaller buttons for a short stage. */
  compact: boolean;
  /** The story is one of this window's: false hides Go to file, Make short and Narrate in Kiro chat. */
  local: boolean;
  muted: boolean;
  onMute: () => void;
  personaLabel: string | null;
  onPersona: () => void;
  /** The short is starred (the channel's Starred filter lists it). */
  starred: boolean;
  onStar: () => void;
  /** Label of the code moment's file; null disables Go to file. */
  fileLabel: string | null;
  onOpenFile: () => void;
  /** "Make short" or "Rewrite short". */
  makeLabel: string;
  writing: boolean;
  onMake: () => void;
  /** The window is in Restricted Mode: no Kiro chat prompt. */
  restricted: boolean;
  /** Copies a narrator prompt for Kiro chat. */
  onNarrateInChat: () => void;
}
interface RailButtonProps {
  icon: string;
  label: string;
  compact: boolean;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}
function RailButton({ icon, label, compact, disabled = false, pressed, onClick }: RailButtonProps) {
  const base = compact ? compactRailButtonStyle : railButtonStyle;
  return (
    <button
      type="button"
      style={disabled ? { ...base, ...disabledStyle } : base}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Codicon name={icon} size={compact ? COMPACT_RAIL_ICON_SIZE : RAIL_ICON_SIZE} />
    </button>
  );
}
export function ActionRail(props: ActionRailProps) {
  const { playing } = usePlayerStatus(props.player, props.playerKey);
  const { compact } = props;
  return (
    <div style={compact ? compactRailStyle : railStyle} role="toolbar" aria-label="Short actions" aria-orientation="vertical">
      <RailButton
        icon={playing ? "debug-pause" : "play"}
        label={playing ? "Pause" : "Play"}
        compact={compact}
        disabled={!props.hasShort}
        onClick={() => props.player.current?.toggle()}
      />
      <RailButton
        icon={props.muted ? "mute" : "unmute"}
        label={props.muted ? "Unmute" : "Mute"}
        compact={compact}
        pressed={props.muted}
        onClick={props.onMute}
      />
      <RailButton
        icon="person"
        label={props.personaLabel === null ? "Change narrator" : `Narrator: ${props.personaLabel}. Change narrator`}
        compact={compact}
        disabled={!props.hasShort}
        onClick={props.onPersona}
      />
      <RailButton
        icon={props.starred ? "star-full" : "star-empty"}
        label={props.starred ? "Unstar short" : "Star short"}
        compact={compact}
        disabled={!props.hasShort}
        pressed={props.starred}
        onClick={props.onStar}
      />
      {props.local ? (
        <>
          <RailButton
            icon="go-to-file"
            label={props.fileLabel === null ? "No code moment to open" : `Go to ${props.fileLabel}`}
            compact={compact}
            disabled={props.fileLabel === null}
            onClick={props.onOpenFile}
          />
          <RailButton
            icon="sparkle"
            label={props.writing ? "Writing the short" : props.makeLabel}
            compact={compact}
            disabled={props.writing}
            onClick={props.onMake}
          />
          <RailButton
            icon="comment-discussion"
            label="Narrate in Kiro chat"
            compact={compact}
            disabled={props.writing || props.restricted}
            onClick={props.onNarrateInChat}
          />
        </>
      ) : null}
    </div>
  );
}
