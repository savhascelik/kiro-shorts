// Mounts the probe composition in <Player> from @remotion/player, configured
// like web-studio's ReelPlayer, and reports one ReelProbeResult: as soon as
// the Player has advanced 5 frames, or after 5 s with whatever it reached.
// `acknowledgeRemotionLicense` is deliberately unset, as in web-studio.
import { useEffect, useMemo, useRef, useState } from "react";
import { Player } from "@remotion/player";
import type { CallbackListener, PlayerRef } from "@remotion/player";
import type { ReelProbeResult } from "../shared/messages";
import { getProbeHighlighter } from "./probe-highlighter";
import { prepareProbeTokens, type ProbeTokens } from "./probe-tokens";
import {
  PROBE_DURATION,
  PROBE_FPS,
  PROBE_HEIGHT,
  PROBE_WIDTH,
  ProbeComposition,
  type ProbeCompositionProps,
} from "./ProbeComposition";
export const PROBE_FRAMES_TARGET = 5;
export const PROBE_TIMEOUT_MS = 5000;
export interface ReelStackProbeProps {
  onResult(result: ReelProbeResult): void;
}
function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
export function ReelStackProbe({ onResult }: ReelStackProbeProps) {
  const playerRef = useRef<PlayerRef>(null);
  const [tokens, setTokens] = useState<ProbeTokens | null>(null);
  const status = useRef({ highlighterReady: false, frames: 0, error: null as string | null, reported: false });
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const report = useRef(() => {
    const current = status.current;
    if (current.reported) return;
    current.reported = true;
    onResultRef.current({
      highlighterReady: current.highlighterReady,
      playerMounted: playerRef.current !== null,
      framesAdvanced: current.frames,
      error: current.error,
    });
  });
  useEffect(() => {
    let live = true;
    getProbeHighlighter()
      .then((highlighter) => {
        if (!live) return;
        setTokens(prepareProbeTokens(highlighter));
        status.current.highlighterReady = true;
      })
      .catch((error: unknown) => {
        if (live) status.current.error = message(error);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => report.current(), PROBE_TIMEOUT_MS);
    const player = playerRef.current;
    if (player === null) return () => clearTimeout(timer);
    const onFrame: CallbackListener<"frameupdate"> = () => {
      status.current.frames += 1;
      if (status.current.frames >= PROBE_FRAMES_TARGET) report.current();
    };
    const onError: CallbackListener<"error"> = (event) => {
      status.current.error = message(event.detail.error);
    };
    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("error", onError);
    return () => {
      clearTimeout(timer);
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("error", onError);
    };
  }, []);
  const inputProps = useMemo<ProbeCompositionProps>(() => ({ tokens }), [tokens]);
  return (
    <Player
      ref={playerRef}
      component={ProbeComposition}
      inputProps={inputProps}
      compositionWidth={PROBE_WIDTH}
      compositionHeight={PROBE_HEIGHT}
      fps={PROBE_FPS}
      durationInFrames={PROBE_DURATION}
      controls
      autoPlay
      loop
      initiallyMuted
      initialVolume={1}
      style={{ width: 270, height: 480 }}
    />
  );
}
