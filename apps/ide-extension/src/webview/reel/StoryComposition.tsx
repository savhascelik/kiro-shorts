// Story short composition: the persona backdrop, one Sequence per timeline
// entry drawing the entry's animated shot from the scene script (set, cast,
// props, effects, camera), the breathing persona glow over it and a karaoke
// caption per beat. A pure function of (frame, inputProps), like every reel
// composition (reel-rendering.md).
import { useMemo } from "react";
import type { Scene } from "@kiro-shorts/core-parser";
import {
  AbsoluteFill,
  AnimatedShot,
  interpolate,
  KaraokeCaption,
  PERSONA_STYLES,
  Sequence,
  useCurrentFrame,
  type PreparedCodeScene,
} from "@kiro-shorts/reel-player";
import type { SceneScript } from "@kiro-shorts/scene-script";
import type { StoryCard } from "../../shared/story";
import type { Storyboard } from "../../shared/storyboard";
import { storyFacts } from "./story-facts";
import type { StoryEntry, StoryTimeline } from "./story-timeline";
export interface StoryInputProps {
  timeline: StoryTimeline;
  storyboard: Storyboard;
  card: StoryCard;
  /** One shot per storyboard beat; `entry.beat` picks the shot. */
  script: SceneScript;
  /** The short's code scene; null when the story has none. */
  scene: Scene | null;
  /** Prepared code of `scene`; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
}
/** Frames of one glow breath. */
export const GLOW_PERIOD_FRAMES = 150;
function PersonaGlow({ glow, breath }: { glow: string; breath: number }) {
  return (
    <div
      data-testid="persona-glow"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        mixBlendMode: "screen",
        backgroundImage: `radial-gradient(circle at 50% 38%, ${glow} 0%, transparent ${breath}%)`,
      }}
    />
  );
}
function BeatSlot({ entry, props, breath }: { entry: StoryEntry; props: StoryInputProps; breath: number }) {
  const frame = useCurrentFrame();
  const { storyboard, card, script, scene, code } = props;
  const facts = useMemo(() => storyFacts(card), [card]);
  const shot = script.shots[entry.beat];
  return (
    <div data-beat={entry.kind} style={{ position: "absolute", inset: 0 }}>
      {shot === undefined ? null : (
        <AnimatedShot
          shot={shot}
          frame={frame}
          durationInFrames={entry.durationInFrames}
          seed={script.seed}
          narrator={storyboard.persona}
          facts={facts}
          title={entry.kind === "hook" ? storyboard.title : null}
          scene={scene}
          code={code}
          language={storyboard.language}
        />
      )}
      <PersonaGlow glow={PERSONA_STYLES[storyboard.persona].glow} breath={breath} />
      <KaraokeCaption
        text={entry.narration}
        frame={frame}
        durationInFrames={entry.durationInFrames}
        persona={storyboard.persona}
      />
    </div>
  );
}
export function StoryComposition(props: StoryInputProps) {
  const frame = useCurrentFrame();
  const persona = PERSONA_STYLES[props.storyboard.persona];
  const breath = interpolate(frame % GLOW_PERIOD_FRAMES, [0, GLOW_PERIOD_FRAMES / 2, GLOW_PERIOD_FRAMES], [48, 68, 48]);
  return (
    <AbsoluteFill style={{ backgroundColor: persona.backdrop }}>
      {props.timeline.entries.map((entry, i) => (
        <Sequence key={i} from={entry.from} durationInFrames={entry.durationInFrames} name={`${i + 1}. ${entry.kind}`}>
          <BeatSlot entry={entry} props={props} breath={breath} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
