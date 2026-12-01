// The short's progress as a range scrubber under the player.
import type { RefObject } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import { progressStyle, rangeStyle } from "./styles";
import { usePlayerStatus } from "./use-player-status";
export interface ProgressBarProps {
  player: RefObject<PlayerRef | null>;
  durationInFrames: number;
}
export function ProgressBar({ player, durationInFrames }: ProgressBarProps) {
  const { frame } = usePlayerStatus(player, durationInFrames);
  return (
    <div style={progressStyle}>
      <input
        type="range"
        aria-label="Seek"
        style={rangeStyle}
        min={0}
        max={Math.max(durationInFrames - 1, 0)}
        step={1}
        value={Math.min(frame, Math.max(durationInFrames - 1, 0))}
        onChange={(event) => player.current?.seekTo(Number(event.currentTarget.value))}
      />
    </div>
  );
}
