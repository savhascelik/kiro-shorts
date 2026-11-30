// Playback controls of `<Player>`: a play/pause button, a seek range, and the
// `m:ss / m:ss` time. The bar sets no colour or background: everything
// follows `currentColor`, so the host page themes it through the Player root.
import type { CSSProperties } from "react";
export interface PlayerControlsProps {
  playing: boolean;
  frame: number;
  fps: number;
  durationInFrames: number;
  onToggle: () => void;
  onSeek: (frame: number) => void;
}
/** Seconds as `m:ss`. */
export function formatTime(seconds: number): string {
  const whole = Math.max(Math.floor(seconds), 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
const BAR_STYLE: CSSProperties = Object.freeze({
  position: "absolute",
  left: 0,
  right: 0,
  bottom: 0,
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 10px",
  fontSize: 12,
  fontVariantNumeric: "tabular-nums",
});
const BUTTON_STYLE: CSSProperties = Object.freeze({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 28,
  height: 28,
  padding: 0,
  border: "none",
  background: "transparent",
  color: "currentColor",
  cursor: "pointer",
});
function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M3 1.5v11l9-5.5z" fill="currentColor" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="2.5" y="1.5" width="3" height="11" fill="currentColor" />
      <rect x="8.5" y="1.5" width="3" height="11" fill="currentColor" />
    </svg>
  );
}
export function PlayerControls({ playing, frame, fps, durationInFrames, onToggle, onSeek }: PlayerControlsProps) {
  const last = Math.max(durationInFrames - 1, 0);
  return (
    <div data-testid="player-controls" style={BAR_STYLE}>
      <button type="button" aria-label={playing ? "Pause" : "Play"} style={BUTTON_STYLE} onClick={onToggle}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <input
        type="range"
        aria-label="Seek"
        min={0}
        max={last}
        step={1}
        value={frame}
        onChange={(event) => onSeek(Number(event.currentTarget.value))}
        style={{ flex: "1 1 auto", minWidth: 0, accentColor: "currentColor" }}
      />
      <span>{`${formatTime(frame / fps)} / ${formatTime(durationInFrames / fps)}`}</span>
    </div>
  );
}
