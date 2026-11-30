// Reel_Composition: one Sequence per Scene, in order, at the running-sum slot
// from `sceneSlots` (Requirement 7.1). Each slot reads the local frame with
// `useCurrentFrame()` and passes it to the plain `SceneView` (DD5). A pure
// function of (frame, inputProps): no fetching, time, or randomness (Requirement 7.2).
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import type { Reel, Scene } from "@kiro-shorts/core-parser";
import { THEME } from "../theme/tokens";
import type { PreparedCode, PreparedCodeScene } from "./prepare-code";
import { sceneSlots } from "./scene-timing";
import { SceneView } from "./SceneView";

/**
 * Player `inputProps` of a Reel: the redacted Reel and its prepared code by
 * Scene index. A type alias (not an interface) so it satisfies the
 * `Record<string, unknown>` constraint of `<Player>`.
 */
export type ReelInputProps = {
  reel: Reel;
  code: PreparedCode;
};

interface SceneSlotProps {
  scene: Scene;
  code: PreparedCodeScene | undefined;
}

/** Renders one Scene at the local frame of its enclosing Sequence. */
function SceneSlot({ scene, code }: SceneSlotProps) {
  const frame = useCurrentFrame();
  return <SceneView scene={scene} frame={frame} code={code} />;
}

/** The Reel composition mounted by `<Player>`. */
export function ReelComposition({ reel, code }: ReelInputProps) {
  const slots = sceneSlots(reel.scenes);
  return (
    <AbsoluteFill style={{ backgroundColor: THEME.bg }}>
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
            <SceneSlot scene={scene} code={code[i]} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
