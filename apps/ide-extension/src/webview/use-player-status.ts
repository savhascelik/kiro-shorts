// The frame and play state of a Player, followed through its events.
import { useEffect, useState, type RefObject } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
export interface PlayerStatus {
  frame: number;
  playing: boolean;
}
/** Follows the player behind `player`; `key` changes when another player mounts there. */
export function usePlayerStatus(player: RefObject<PlayerRef | null>, key: unknown): PlayerStatus {
  const [status, setStatus] = useState<PlayerStatus>({ frame: 0, playing: false });
  useEffect(() => {
    const ref = player.current;
    if (ref === null) {
      setStatus({ frame: 0, playing: false });
      return;
    }
    setStatus({ frame: ref.getCurrentFrame(), playing: ref.isPlaying() });
    const onFrame = ({ frame }: { frame: number }): void => setStatus((previous) => ({ ...previous, frame }));
    const onPlay = (): void => setStatus((previous) => ({ ...previous, playing: true }));
    const onStop = (): void => setStatus((previous) => ({ ...previous, playing: false }));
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
  }, [player, key]);
  return status;
}
