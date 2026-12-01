// The vertical button rail on the short: play, mute, persona, go to the code
// moment's file and line, make or rewrite the short, narrate it in Kiro chat,
// open the channel page and the settings. Codicons only; each button names its action in
// `aria-label` and `title`.
import type { RefObject } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import { Codicon } from "./Codicon";
import { disabledStyle, RAIL_ICON_SIZE, railButtonStyle, railStyle } from "./styles";
import { usePlayerStatus } from "./use-player-status";
export interface ActionRailProps {
  player: RefObject<PlayerRef | null>;
  /** Changes when a player mounts or unmounts. */
  playerKey: unknown;
  hasShort: boolean;
  muted: boolean;
  onMute: () => void;
  personaLabel: string | null;
  onPersona: () => void;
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
  /** Opens the channel page; null hides the button (inside the channel page). */
  onChannel: (() => void) | null;
  onSettings: () => void;
}
interface RailButtonProps {
  icon: string;
  label: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}
function RailButton({ icon, label, disabled = false, pressed, onClick }: RailButtonProps) {
  return (
    <button
      type="button"
      style={disabled ? { ...railButtonStyle, ...disabledStyle } : railButtonStyle}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Codicon name={icon} size={RAIL_ICON_SIZE} />
    </button>
  );
}
export function ActionRail(props: ActionRailProps) {
  const { playing } = usePlayerStatus(props.player, props.playerKey);
  return (
    <div style={railStyle} role="toolbar" aria-label="Short actions" aria-orientation="vertical">
      <RailButton
        icon={playing ? "debug-pause" : "play"}
        label={playing ? "Pause" : "Play"}
        disabled={!props.hasShort}
        onClick={() => props.player.current?.toggle()}
      />
      <RailButton
        icon={props.muted ? "mute" : "unmute"}
        label={props.muted ? "Unmute" : "Mute"}
        pressed={props.muted}
        onClick={props.onMute}
      />
      <RailButton
        icon="person"
        label={props.personaLabel === null ? "Change narrator" : `Narrator: ${props.personaLabel}. Change narrator`}
        disabled={!props.hasShort}
        onClick={props.onPersona}
      />
      <RailButton
        icon="go-to-file"
        label={props.fileLabel === null ? "No code moment to open" : `Go to ${props.fileLabel}`}
        disabled={props.fileLabel === null}
        onClick={props.onOpenFile}
      />
      <RailButton
        icon="sparkle"
        label={props.writing ? "Writing the short" : props.makeLabel}
        disabled={props.writing}
        onClick={props.onMake}
      />
      <RailButton
        icon="comment-discussion"
        label="Narrate in Kiro chat"
        disabled={props.writing || props.restricted}
        onClick={props.onNarrateInChat}
      />
      {props.onChannel === null ? null : <RailButton icon="play-circle" label="Open channel" onClick={props.onChannel} />}
      <RailButton icon="gear" label="Settings" onClick={props.onSettings} />
    </div>
  );
}
