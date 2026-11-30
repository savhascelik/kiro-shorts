// `<Player>`: mounts a composition at a fixed size, scales it to fit, and
// plays it with the FrameClock. Audio tracks play through hidden `<audio>`
// elements, and the clock follows the active one's `currentTime`.
// No keyboard handlers, no volume UI, no storage: the host page owns those.
import { createElement, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { ComponentType, CSSProperties, ReactNode, Ref } from "react";
import type { AudioTrack } from "./audio-tracks";
import type { ClockAudio } from "./frame-clock";
import { FrameContext, VideoConfigContext } from "./frame-context";
import type { VideoConfig } from "./frame-context";
import { PlayerControls } from "./PlayerControls";
import { RenderBoundary } from "./RenderBoundary";
import { ScaledCanvas } from "./ScaledCanvas";
import { useFrameClock } from "./use-frame-clock";
/** Events a PlayerRef listener can subscribe to. */
export type PlayerEventType = "frameupdate" | "play" | "pause" | "ended";
/** A PlayerRef event: its type and the frame at that moment. */
export interface PlayerEvent {
  type: PlayerEventType;
  frame: number;
}
export type PlayerEventListener = (event: PlayerEvent) => void;
/** Imperative handle of a `<Player>`. */
export interface PlayerRef {
  play(): void;
  pause(): void;
  toggle(): void;
  seekTo(frame: number): void;
  getCurrentFrame(): number;
  isPlaying(): boolean;
  mute(): void;
  unmute(): void;
  isMuted(): boolean;
  addEventListener(type: PlayerEventType, listener: PlayerEventListener): void;
  removeEventListener(type: PlayerEventType, listener: PlayerEventListener): void;
}
export interface PlayerProps<P extends object> {
  component: ComponentType<P>;
  inputProps: P;
  compositionWidth: number;
  compositionHeight: number;
  fps: number;
  durationInFrames: number;
  controls?: boolean;
  autoPlay?: boolean;
  initialFrame?: number;
  loop?: boolean;
  /** Defaults to true, which keeps autoplay allowed by browsers. */
  initiallyMuted?: boolean;
  /** A click on the canvas toggles playback. */
  clickToPlay?: boolean;
  audioTracks?: readonly AudioTrack[];
  /** Shown instead of the canvas when the composition throws. */
  errorFallback?: () => ReactNode;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<PlayerRef>;
}
const NO_TRACKS: readonly AudioTrack[] = Object.freeze([]);
type Listeners = Map<PlayerEventType, Set<PlayerEventListener>>;
export function Player<P extends object>(props: PlayerProps<P>) {
  const { fps, durationInFrames, compositionWidth, compositionHeight } = props;
  const tracks = props.audioTracks ?? NO_TRACKS;
  const listeners = useRef<Listeners>(new Map());
  const emit = (type: PlayerEventType, frame: number): void => {
    for (const listener of [...(listeners.current.get(type) ?? [])]) listener({ type, frame });
  };
  const clock = useFrameClock({
    fps,
    durationInFrames,
    loop: props.loop ?? false,
    initialFrame: props.initialFrame ?? 0,
    initiallyMuted: props.initiallyMuted ?? true,
    events: {
      onFrame: (frame) => emit("frameupdate", frame),
      onPlayingChange: (playing) => emit(playing ? "play" : "pause", clock.frame),
      onEnded: () => emit("ended", clock.frame),
    },
  });
  const audioElements = useRef<(HTMLAudioElement | null)[]>([]);
  useEffect(() => {
    const audio: ClockAudio[] = [];
    tracks.forEach((track, i) => {
      const element = audioElements.current[i];
      if (element !== null && element !== undefined) audio.push({ track, element });
    });
    clock.setAudio(audio);
  }, [clock, tracks]);
  const autoPlayAtMount = useRef(props.autoPlay ?? false);
  useEffect(() => {
    if (autoPlayAtMount.current) clock.play();
  }, [clock]);
  useImperativeHandle(
    props.ref,
    (): PlayerRef => ({
      play: () => clock.play(),
      pause: () => clock.pause(),
      toggle: () => clock.toggle(),
      seekTo: (frame) => clock.seekTo(frame),
      getCurrentFrame: () => clock.frame,
      isPlaying: () => clock.playing,
      mute: () => clock.setMuted(true),
      unmute: () => clock.setMuted(false),
      isMuted: () => clock.muted,
      addEventListener: (type, listener) => {
        const set = listeners.current.get(type) ?? new Set();
        set.add(listener);
        listeners.current.set(type, set);
      },
      removeEventListener: (type, listener) => {
        listeners.current.get(type)?.delete(listener);
      },
    }),
    [clock],
  );
  const config = useMemo<VideoConfig>(
    () => ({ width: compositionWidth, height: compositionHeight, fps, durationInFrames }),
    [compositionWidth, compositionHeight, fps, durationInFrames],
  );
  const toggle = props.clickToPlay === true ? () => clock.toggle() : undefined;
  return (
    <div className={props.className} style={{ position: "relative", overflow: "hidden", ...props.style }}>
      <RenderBoundary fallback={props.errorFallback}>
        <ScaledCanvas width={compositionWidth} height={compositionHeight} onClick={toggle}>
          <VideoConfigContext.Provider value={config}>
            <FrameContext.Provider value={clock.frame}>
              {createElement(props.component, props.inputProps)}
            </FrameContext.Provider>
          </VideoConfigContext.Provider>
        </ScaledCanvas>
      </RenderBoundary>
      {props.controls === true ? (
        <PlayerControls
          playing={clock.playing}
          frame={clock.frame}
          fps={fps}
          durationInFrames={durationInFrames}
          onToggle={() => clock.toggle()}
          onSeek={(frame) => clock.seekTo(frame)}
        />
      ) : null}
      {tracks.map((track, i) => (
        <audio
          key={`${i}-${track.src}`}
          ref={(element) => {
            audioElements.current[i] = element;
          }}
          src={track.src}
          preload="auto"
          hidden
        />
      ))}
    </div>
  );
}
