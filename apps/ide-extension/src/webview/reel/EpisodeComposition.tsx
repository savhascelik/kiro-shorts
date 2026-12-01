// Episode reel composition: one Sequence per timeline entry on the flat reel
// background. Prompt and Activity entries use the panel's own scenes; code
// entries use the shared SceneView with the prepared code. A pure function of
// (frame, inputProps), like every reel composition (reel-rendering.md).
import {
  AbsoluteFill,
  REEL_TOKENS,
  SceneView,
  Sequence,
  useCurrentFrame,
  type PreparedCode,
} from "@kiro-shorts/reel-player";
import { ActivityScene } from "./ActivityScene";
import type { EpisodeTimeline, TimelineEntry } from "./episode-timeline";
import { PromptScene } from "./PromptScene";
export interface EpisodeInputProps {
  timeline: EpisodeTimeline;
  /** Prepared code by reel scene index; null until ready (plain code is shown). */
  code: PreparedCode | null;
}
function EntrySlot({ entry, code }: { entry: TimelineEntry; code: PreparedCode | null }) {
  const frame = useCurrentFrame();
  switch (entry.kind) {
    case "prompt":
      return <PromptScene entry={entry} frame={frame} />;
    case "activity":
      return <ActivityScene entry={entry} frame={frame} />;
    case "code":
      return <SceneView scene={entry.scene} frame={frame} code={code?.[entry.sceneIndex]} />;
  }
}
export function EpisodeComposition({ timeline, code }: EpisodeInputProps) {
  return (
    <AbsoluteFill style={{ backgroundColor: REEL_TOKENS.bg }}>
      {timeline.entries.map((entry, i) => (
        <Sequence key={i} from={entry.from} durationInFrames={entry.durationInFrames} name={`${i + 1}. ${entry.kind}`}>
          <EntrySlot entry={entry} code={code} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
