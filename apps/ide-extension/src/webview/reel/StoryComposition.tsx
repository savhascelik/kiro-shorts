// Story short composition: the persona backdrop with a breathing glow, one
// Sequence per storyboard beat (hook, work, code, result) and a karaoke
// caption per beat. A pure function of (frame, inputProps), like every reel
// composition (reel-rendering.md).
import type { Scene } from "@kiro-shorts/core-parser";
import {
  AbsoluteFill,
  interpolate,
  KaraokeCaption,
  PERSONA_STYLES,
  Sequence,
  useCurrentFrame,
  type PreparedCodeScene,
} from "@kiro-shorts/reel-player";
import type { StoryCard } from "../../shared/story";
import type { Storyboard } from "../../shared/storyboard";
import { CodeBeat } from "./CodeBeat";
import { HookBeat } from "./HookBeat";
import { ResultBeat } from "./ResultBeat";
import type { StoryEntry, StoryTimeline } from "./story-timeline";
import { WorkBeat } from "./WorkBeat";
export interface StoryInputProps {
  timeline: StoryTimeline;
  storyboard: Storyboard;
  card: StoryCard;
  /** The short's code scene; null when the story has none. */
  scene: Scene | null;
  /** Prepared code of `scene`; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
}
/** Frames of one glow breath. */
export const GLOW_PERIOD_FRAMES = 150;
function BeatSlot({ entry, props }: { entry: StoryEntry; props: StoryInputProps }) {
  const frame = useCurrentFrame();
  const { storyboard, card, scene, code } = props;
  const beat = (() => {
    switch (entry.kind) {
      case "hook":
        return <HookBeat frame={frame} storyboard={storyboard} card={card} />;
      case "work":
        return <WorkBeat frame={frame} storyboard={storyboard} card={card} />;
      case "code":
        return scene === null ? null : (
          <CodeBeat
            frame={frame}
            scene={scene}
            code={code}
            durationInFrames={entry.durationInFrames}
            persona={storyboard.persona}
          />
        );
      case "result":
        return <ResultBeat frame={frame} storyboard={storyboard} card={card} />;
    }
  })();
  return (
    <>
      {beat}
      <KaraokeCaption
        text={entry.narration}
        frame={frame}
        durationInFrames={entry.durationInFrames}
        persona={storyboard.persona}
      />
    </>
  );
}
export function StoryComposition(props: StoryInputProps) {
  const frame = useCurrentFrame();
  const persona = PERSONA_STYLES[props.storyboard.persona];
  const breath = interpolate(frame % GLOW_PERIOD_FRAMES, [0, GLOW_PERIOD_FRAMES / 2, GLOW_PERIOD_FRAMES], [48, 68, 48]);
  return (
    <AbsoluteFill
      style={{
        backgroundColor: persona.backdrop,
        backgroundImage: `radial-gradient(circle at 50% 38%, ${persona.glow} 0%, transparent ${breath}%)`,
      }}
    >
      {props.timeline.entries.map((entry, i) => (
        <Sequence key={i} from={entry.from} durationInFrames={entry.durationInFrames} name={`${i + 1}. ${entry.kind}`}>
          <BeatSlot entry={entry} props={props} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
