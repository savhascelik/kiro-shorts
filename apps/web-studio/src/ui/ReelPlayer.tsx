/**
 * Reel_Player (Requirements 6.2–6.6, 11.1, 11.7, DD10): mounts the Active_Reel's
 * Reel_Composition in `<Player>` from `@remotion/player`.
 *
 * - Composition size and fps come from the shared `REEL_*` constants, and
 *   `durationInFrames` from the Reel (Requirement 6.2).
 * - `controls` shows play, pause, and seeking (Requirement 6.3).
 * - Starts at frame 0 and plays, or stays paused under reduced motion
 *   (Requirements 6.4, 6.5). A mount effect repeats `seekTo(0)` and `play()`
 *   in case the browser ignores `autoPlay`.
 * - A numeric `initialVolume` keeps the Player away from `localStorage`
 *   (Requirement 11.7): Remotion only persists volume when it is undefined.
 *   Sound is controlled by the Studio's Mute_Button instead of Remotion's
 *   volume controls: `initiallyMuted` on mount, then `mute()` / `unmute()`.
 *   Starting muted keeps autoplay allowed by browsers.
 * - Narration clips resolve against `SHOWCASE_AUDIO_BASE` (same origin).
 * - `spaceKeyToPlayOrPause={false}` leaves Space and K to the Feed_View, which
 *   calls `toggle()` on the handle (Requirement 6.6). The root carries
 *   `REEL_PLAYER_CLASS` so the Feed_View can leave keys inside the Player alone.
 * - `acknowledgeRemotionLicense` is deliberately unset (DD10).
 *
 * The card is keyed by `reel.id`, so a new Active_Reel mounts a new Player
 * (Requirement 6.7). The Reel is already redacted by core-parser and its code
 * is already tokenized (Requirements 8.4, 11.1).
 */
import { useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { CSSProperties, Ref } from "react";
import { Player } from "@remotion/player";
import type { ErrorFallback, PlayerRef } from "@remotion/player";
import type { Reel } from "@kiro-shorts/core-parser";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH } from "../reels/constants";
import type { PreparedCode } from "../reels/prepare-code";
import { ReelComposition } from "../reels/ReelComposition";
import type { ReelInputProps } from "../reels/ReelComposition";
import { SHOWCASE_AUDIO_BASE } from "../feed/load-showcase";
import { REEL_PLAYER_CLASS } from "./feed-keys";
import { ReelRenderError } from "./ReelErrorBoundary";
import { useReducedMotion } from "./use-reduced-motion";

/** Imperative handle the Feed_View uses for the `toggle` intent. */
export interface ReelPlayerHandle {
  toggle(): void;
}

export interface ReelPlayerProps {
  /** The Active_Reel, redacted by core-parser. */
  reel: Reel;
  /** Prepared code of the Reel, by Scene index. */
  code: PreparedCode;
  /** Overrides the system reduced-motion preference when set. */
  reducedMotion?: boolean;
  /** Whether narration audio is muted; defaults to muted. */
  muted?: boolean;
  ref?: Ref<ReelPlayerHandle>;
}

/** The Player fills the 9:16 Reel_Card. */
const PLAYER_STYLE: CSSProperties = Object.freeze({ width: "100%", height: "100%" });

/** Player fallback when the composition throws; the error is never shown. */
const renderErrorFallback: ErrorFallback = () => <ReelRenderError />;

export function ReelPlayer({ reel, code, reducedMotion, muted = true, ref }: ReelPlayerProps) {
  const systemReducedMotion = useReducedMotion();
  const reduced = reducedMotion ?? systemReducedMotion;
  const playerRef = useRef<PlayerRef>(null);
  const inputProps = useMemo<ReelInputProps>(
    () => ({ reel, code, audioBase: SHOWCASE_AUDIO_BASE }),
    [reel, code],
  );
  const mutedAtMount = useRef(muted);

  // Later Mute_Button presses go through the Player ref, so playback continues.
  useEffect(() => {
    const player = playerRef.current;
    if (player === null || player.isMuted() === muted) return;
    if (muted) player.mute();
    else player.unmute();
  }, [muted]);

  useImperativeHandle(
    ref,
    () => ({
      toggle: () => playerRef.current?.toggle(),
    }),
    [],
  );

  // Mount only: start at frame 0, then play unless reduced motion is requested.
  // Later preference changes must not restart a reel that is already playing.
  const reducedAtMount = useRef(reduced);
  useEffect(() => {
    const player = playerRef.current;
    if (player === null) return;
    player.seekTo(0);
    if (!reducedAtMount.current) player.play();
  }, []);

  return (
    <Player
      ref={playerRef}
      component={ReelComposition}
      inputProps={inputProps}
      compositionWidth={REEL_WIDTH}
      compositionHeight={REEL_HEIGHT}
      fps={REEL_FPS}
      durationInFrames={reel.durationInFrames}
      controls
      initialFrame={0}
      autoPlay={!reduced}
      initialVolume={1}
      initiallyMuted={mutedAtMount.current}
      showVolumeControls={false}
      spaceKeyToPlayOrPause={false}
      clickToPlay
      errorFallback={renderErrorFallback}
      className={REEL_PLAYER_CLASS}
      style={PLAYER_STYLE}
    />
  );
}
