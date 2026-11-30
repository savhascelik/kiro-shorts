/**
 * Mute_Button (narrator-voice Requirement 9): a visible toggle for narration
 * sound over the active Reel_Card. Browsers only allow muted autoplay, so the
 * Studio starts muted and this button turns the voice on with a user click.
 * The state lives in the Feed_View's memory only, never in browser storage.
 */
export const UNMUTE_LABEL = "Unmute narration";
export const MUTE_LABEL = "Mute narration";

export interface MuteButtonProps {
  muted: boolean;
  onToggle(): void;
}

export function MuteButton({ muted, onToggle }: MuteButtonProps) {
  return (
    <button
      type="button"
      className="mute-button"
      aria-pressed={!muted}
      aria-label={muted ? UNMUTE_LABEL : MUTE_LABEL}
      title={muted ? UNMUTE_LABEL : MUTE_LABEL}
      onClick={onToggle}
    >
      <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>
      <span className="mute-button__text">{muted ? "Sound off" : "Sound on"}</span>
    </button>
  );
}
