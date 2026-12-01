// One story short in the 9:16 player: the story composition, its highlighted
// code scene, and the generated audio (voice, music bed, effects) in step
// with playback. Plays on open unless the user prefers reduced motion.
import { useEffect, useRef, useState, type RefObject } from "react";
import { Player, REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type PlayerRef } from "@kiro-shorts/reel-player";
import type { Settings } from "../shared/settings";
import type { StoryCard } from "../shared/story";
import type { Short, Storyboard } from "../shared/storyboard";
import { sharedAudioEngine } from "./audio/audio-engine";
import { useStoryAudio } from "./audio/use-story-audio";
import { StoryComposition } from "./reel/StoryComposition";
import type { StoryTimeline } from "./reel/story-timeline";
import { useStoryCode } from "./reel/use-story-code";
import { mutedStyle } from "./styles";
import type { PlayerSize } from "./use-player-size";
export interface ShortPlayerProps {
  player: RefObject<PlayerRef | null>;
  card: StoryCard;
  short: Short;
  /** The short's storyboard with the persona picked on the rail. */
  storyboard: Storyboard;
  timeline: StoryTimeline;
  settings: Settings;
  muted: boolean;
  size: PlayerSize;
  /** Called when the short plays to its last frame. */
  onEnded?: () => void;
}
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function ShortPlayer({ player, card, short, storyboard, timeline, settings, muted, size, onEnded }: ShortPlayerProps) {
  const code = useStoryCode(short.scene);
  const [autoPlay] = useState(() => !prefersReducedMotion());
  const ended = useRef(onEnded);
  useEffect(() => {
    ended.current = onEnded;
  }, [onEnded]);
  useEffect(() => {
    const ref = player.current;
    if (ref === null) return;
    const listener = (): void => ended.current?.();
    ref.addEventListener("ended", listener);
    return () => ref.removeEventListener("ended", listener);
  }, [player, timeline]);
  useStoryAudio(
    player,
    timeline,
    storyboard,
    { voice: settings.voice, music: settings.music, effects: settings.effects, muted },
    sharedAudioEngine(),
  );
  return (
    <Player
      ref={player}
      component={StoryComposition}
      inputProps={{ timeline, storyboard, card, script: short.script, scene: short.scene, code }}
      compositionWidth={REEL_WIDTH}
      compositionHeight={REEL_HEIGHT}
      fps={REEL_FPS}
      durationInFrames={Math.max(1, timeline.durationInFrames)}
      controls={false}
      clickToPlay
      autoPlay={autoPlay}
      errorFallback={() => <p style={mutedStyle}>This short could not be drawn.</p>}
      style={{ width: size.width, height: size.height }}
    />
  );
}
