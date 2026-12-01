// Panel controls under the reel: play/pause, a scrubber, the time, and the
// narration voice toggle. Codicons and theme variables only. The voice button
// is disabled when this machine has no local English voice.
import { useEffect, useState, type RefObject } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import { Codicon } from "./Codicon";
import { controlsRowStyle, disabledStyle, iconButtonStyle, rangeStyle, timeStyle } from "./styles";
export const NO_VOICE_TITLE = "No local English voice on this machine";
/** "m:ss" for a frame count. */
export function formatTime(frames: number, fps: number): string {
  const seconds = Math.max(0, Math.floor(frames / fps));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export interface ReelControlsProps {
  player: RefObject<PlayerRef | null>;
  fps: number;
  durationInFrames: number;
  voiceAvailable: boolean;
  voiceOn: boolean;
  onVoiceToggle: () => void;
  onSeek: (frame: number) => void;
}
/** Follows the player's frame and play state through its events. */
function usePlayerStatus(player: RefObject<PlayerRef | null>, durationInFrames: number) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const ref = player.current;
    if (ref === null) return;
    setFrame(ref.getCurrentFrame());
    setPlaying(ref.isPlaying());
    const onFrame = ({ frame: next }: { frame: number }): void => setFrame(next);
    const onPlay = (): void => setPlaying(true);
    const onStop = (): void => setPlaying(false);
    ref.addEventListener("frameupdate", onFrame);
    ref.addEventListener("play", onPlay);
    ref.addEventListener("pause", onStop);
    ref.addEventListener("ended", onStop);
    return () => {
      ref.removeEventListener("frameupdate", onFrame);
      ref.removeEventListener("play", onPlay);
      ref.removeEventListener("pause", onStop);
      ref.removeEventListener("ended", onStop);
    };
  }, [player, durationInFrames]);
  return { frame, playing };
}
export function ReelControls(props: ReelControlsProps) {
  const { player, fps, durationInFrames, voiceAvailable, voiceOn } = props;
  const { frame, playing } = usePlayerStatus(player, durationInFrames);
  const voiceLabel = voiceOn && voiceAvailable ? "Turn narration off" : "Turn narration on";
  return (
    <div style={controlsRowStyle}>
      <button
        type="button"
        style={iconButtonStyle}
        aria-label={playing ? "Pause" : "Play"}
        title={playing ? "Pause" : "Play"}
        onClick={() => player.current?.toggle()}
      >
        <Codicon name={playing ? "debug-pause" : "play"} />
      </button>
      <input
        type="range"
        aria-label="Seek"
        style={rangeStyle}
        min={0}
        max={Math.max(durationInFrames - 1, 0)}
        step={1}
        value={frame}
        onChange={(event) => props.onSeek(Number(event.currentTarget.value))}
      />
      <span style={timeStyle}>
        {formatTime(frame, fps)} / {formatTime(durationInFrames, fps)}
      </span>
      <button
        type="button"
        style={voiceAvailable ? iconButtonStyle : { ...iconButtonStyle, ...disabledStyle }}
        aria-label={voiceLabel}
        aria-pressed={voiceAvailable && voiceOn}
        title={voiceAvailable ? voiceLabel : NO_VOICE_TITLE}
        disabled={!voiceAvailable}
        onClick={props.onVoiceToggle}
      >
        <Codicon name={voiceOn && voiceAvailable ? "unmute" : "mute"} />
      </button>
    </div>
  );
}
