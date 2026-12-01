// Composition of one pack short: the persona backdrop, one Sequence per
// timeline entry drawing the beat's animated shot from the scene script, the
// breathing persona glow and the word-synced caption. Same structure as the
// extension's StoryComposition (apps/ide-extension/src/webview/reel), written
// again here because an app never imports another app; unifying the two in
// a package is a follow-up. A pure function of the frame and its props.
import type { Scene } from "@kiro-shorts/core-parser";
import {
  AbsoluteFill,
  AnimatedShot,
  interpolate,
  PERSONA_STYLES,
  Sequence,
  useCurrentFrame,
  type PreparedCodeScene,
} from "@kiro-shorts/reel-player";
import type { SceneFacts, SceneScript } from "@kiro-shorts/scene-script";
import type { PackCard, PackStoryboard } from "./pack-types";
import type { ShowcaseEntry, ShowcaseTimeline } from "./short-timeline";
import { SyncedCaption } from "./SyncedCaption";

export interface ShowcaseInputProps {
  timeline: ShowcaseTimeline;
  storyboard: PackStoryboard;
  card: PackCard;
  script: SceneScript;
  scene: Scene | null;
  /** Prepared code of `scene`; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
}

const GLOW_PERIOD_FRAMES = 150;

/** The story numbers stat props show, from the card. */
export function cardFacts(card: PackCard): SceneFacts {
  const added = card.totals?.added ?? card.files.reduce((sum, file) => sum + file.added, 0);
  const removed = card.totals?.removed ?? card.files.reduce((sum, file) => sum + file.removed, 0);
  return {
    files: card.totals?.files ?? card.files.length,
    added,
    removed,
    steps: card.steps,
    turns: card.turns,
    testsPassed: card.testRuns.passed,
    testsFailed: card.testRuns.failed,
  };
}

function BeatSlot({ entry, props, breath }: { entry: ShowcaseEntry; props: ShowcaseInputProps; breath: number }) {
  const frame = useCurrentFrame();
  const { storyboard, card, script, scene, code } = props;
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
          facts={cardFacts(card)}
          title={entry.kind === "hook" ? storyboard.title : null}
          scene={scene}
          code={code}
          language={storyboard.language}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          mixBlendMode: "screen",
          backgroundImage: `radial-gradient(circle at 50% 38%, ${PERSONA_STYLES[storyboard.persona].glow} 0%, transparent ${breath}%)`,
        }}
      />
      <SyncedCaption spans={entry.spans} frame={frame} persona={storyboard.persona} />
    </div>
  );
}

export function ShowcaseComposition(props: ShowcaseInputProps) {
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
