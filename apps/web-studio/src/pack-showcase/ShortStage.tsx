// Plays one pack short: loads its neural audio (the beat WAVs and word times),
// builds the timeline from it and mounts the Player with the composition.
// If the audio cannot be loaded the short plays silently on a text-timed
// timeline, so the showcase never shows a blank stage.
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { Player, REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type PlayerRef } from "@kiro-shorts/reel-player";
import { loadShortAudio, type Fetcher } from "./load-pack";
import type { BeatAudio, LoadedShort } from "./pack-types";
import { ShowcaseComposition, type ShowcaseInputProps } from "./ShowcaseComposition";
import { buildShowcaseTimeline } from "./short-timeline";
import { useShortCode } from "./use-short-code";

/** What the page can do with the playing short. */
export interface StageHandle {
  toggle(): void;
  setMuted(muted: boolean): void;
  isPlaying(): boolean;
}

export interface ShortStageProps {
  short: LoadedShort;
  /** Starts playing as soon as the audio is ready. */
  autoPlay: boolean;
  muted: boolean;
  /** Show the Player's own play bar and scrubber. */
  controls: boolean;
  onEnded: () => void;
  fetcher?: Fetcher;
  ref?: Ref<StageHandle>;
}

type AudioState = { storyId: string; audio: readonly BeatAudio[] | null } | null;

export function ShortStage({ short, autoPlay, muted, controls, onEnded, fetcher, ref }: ShortStageProps) {
  const { storyId, record } = short;
  const [state, setState] = useState<AudioState>(null);
  useEffect(() => {
    let active = true;
    loadShortAudio(short, fetcher)
      .then((audio) => active && setState({ storyId, audio }))
      .catch(() => active && setState({ storyId, audio: null }));
    return () => {
      active = false;
    };
  }, [short, storyId, fetcher]);
  const ready = state !== null && state.storyId === storyId;
  const audio = ready ? state.audio : null;
  const timeline = useMemo(() => buildShowcaseTimeline(record, audio), [record, audio]);
  const code = useShortCode(record.scene);
  const inputProps = useMemo<ShowcaseInputProps | null>(
    () =>
      record.script === null
        ? null
        : { timeline, storyboard: record.storyboard, card: record.card, script: record.script, scene: record.scene, code },
    [timeline, record, code],
  );
  const playerRef = useRef<PlayerRef>(null);
  const mutedAtMount = useRef(muted);
  useImperativeHandle(
    ref,
    (): StageHandle => ({
      toggle: () => playerRef.current?.toggle(),
      setMuted: (value) => (value ? playerRef.current?.mute() : playerRef.current?.unmute()),
      isPlaying: () => playerRef.current?.isPlaying() ?? false,
    }),
    [],
  );
  useEffect(() => {
    const player = playerRef.current;
    if (player === null || player.isMuted() === muted) return;
    if (muted) player.mute();
    else player.unmute();
  }, [muted, ready]);
  useEffect(() => {
    const player = playerRef.current;
    if (player === null) return;
    player.addEventListener("ended", onEnded);
    return () => player.removeEventListener("ended", onEnded);
  }, [ready, onEnded]);
  if (!ready || inputProps === null) {
    return (
      <div data-testid="stage-loading" className="pack-stage-loading">
        Loading the voice of this short
      </div>
    );
  }
  return (
    <Player
      key={`${storyId}-${audio === null ? "silent" : "voiced"}`}
      ref={playerRef}
      component={ShowcaseComposition}
      inputProps={inputProps}
      compositionWidth={REEL_WIDTH}
      compositionHeight={REEL_HEIGHT}
      fps={REEL_FPS}
      durationInFrames={Math.max(1, timeline.durationInFrames)}
      controls={controls}
      autoPlay={autoPlay}
      initiallyMuted={mutedAtMount.current}
      audioTracks={timeline.tracks}
      clickToPlay
      style={{ width: "100%", height: "100%" }}
    />
  );
}
