// Reel_Composition: one Sequence per Scene, in order, at the running-sum slot
// from `sceneSlots` (Requirement 7.1). Each slot reads the local frame with
// `useCurrentFrame()` and passes it to the plain `SceneView` (DD5). A pure
// function of (frame, inputProps): no fetching, time, or randomness (Requirement 7.2).
//
// Narrated Reels (narrator-voice Requirements 8.4–8.6): the Reel's `persona`
// styles the captions. Narration audio is not part of the composition: the
// `<Player>` plays the clips from `reelAudioTracks(reel, audioBase)` and
// keeps its frame clock on them.
import type { Persona, Reel, Scene } from "@kiro-shorts/core-parser";
import { AbsoluteFill } from "../player/AbsoluteFill";
import { useCurrentFrame } from "../player/frame-context";
import { Sequence } from "../player/Sequence";
import { REEL_TOKENS } from "./tokens";
import type { PreparedCode, PreparedCodeScene } from "./prepare-code";
import { sceneSlots } from "./scene-timing";
import { SceneView } from "./SceneView";

/**
 * Player `inputProps` of a Reel: the redacted Reel and its prepared code by
 * Scene index.
 */
export type ReelInputProps = {
  reel: Reel;
  code: PreparedCode;
};

interface SceneSlotProps {
  scene: Scene;
  code: PreparedCodeScene | undefined;
  persona: Persona | undefined;
}

/** Renders one Scene at the local frame of its enclosing Sequence. */
function SceneSlot({ scene, code, persona }: SceneSlotProps) {
  const frame = useCurrentFrame();
  return <SceneView scene={scene} frame={frame} code={code} persona={persona} />;
}

/** The Reel composition mounted by `<Player>` and `<Thumbnail>`. */
export function ReelComposition({ reel, code }: ReelInputProps) {
  const slots = sceneSlots(reel.scenes);
  return (
    <AbsoluteFill style={{ backgroundColor: REEL_TOKENS.bg }}>
      {reel.scenes.map((scene, i) => {
        const slot = slots[i];
        if (slot === undefined) return null;
        return (
          <Sequence
            key={i}
            from={slot.from}
            durationInFrames={slot.durationInFrames}
            name={`${i + 1}. ${scene.kind}`}
          >
            <SceneSlot scene={scene} code={code[i]} persona={reel.persona} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
