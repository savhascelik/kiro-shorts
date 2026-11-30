// Reel_Composition: one Sequence per Scene, in order, at the running-sum slot
// from `sceneSlots` (Requirement 7.1). Each slot reads the local frame with
// `useCurrentFrame()` and passes it to the plain `SceneView` (DD5). A pure
// function of (frame, inputProps): no fetching, time, or randomness (Requirement 7.2).
//
// Narrated Reels (narrator-voice Requirements 8.4–8.6): the Reel's `persona`
// styles the captions, and a Scene with `audioSrc` plays that clip inside its
// own Sequence, so the voice starts and stops with the Scene's frames. Audio
// plays only when `audioBase` is passed in, which the Player does and the
// playlist Thumbnail does not.
import { AbsoluteFill, Html5Audio, Sequence, useCurrentFrame } from "remotion";
import type { Persona, Reel, Scene } from "@kiro-shorts/core-parser";
import { THEME } from "../theme/tokens";
import type { PreparedCode, PreparedCodeScene } from "./prepare-code";
import { sceneSlots } from "./scene-timing";
import { SceneView } from "./SceneView";

/**
 * Player `inputProps` of a Reel: the redacted Reel, its prepared code by
 * Scene index, and the same-origin folder URL its `audioSrc` files live in.
 * A type alias (not an interface) so it satisfies the
 * `Record<string, unknown>` constraint of `<Player>`.
 */
export type ReelInputProps = {
  reel: Reel;
  code: PreparedCode;
  /** Folder URL ending in `/`; no audio plays without it. */
  audioBase?: string;
};

interface SceneSlotProps {
  scene: Scene;
  code: PreparedCodeScene | undefined;
  persona: Persona | undefined;
  audioUrl: string | undefined;
}

/** Renders one Scene at the local frame of its enclosing Sequence. */
function SceneSlot({ scene, code, persona, audioUrl }: SceneSlotProps) {
  const frame = useCurrentFrame();
  return (
    <>
      <SceneView scene={scene} frame={frame} code={code} persona={persona} />
      {audioUrl === undefined ? null : <Html5Audio src={audioUrl} />}
    </>
  );
}

/** The Reel composition mounted by `<Player>` and `<Thumbnail>`. */
export function ReelComposition({ reel, code, audioBase }: ReelInputProps) {
  const slots = sceneSlots(reel.scenes);
  return (
    <AbsoluteFill style={{ backgroundColor: THEME.bg }}>
      {reel.scenes.map((scene, i) => {
        const slot = slots[i];
        if (slot === undefined) return null;
        const audioUrl =
          audioBase !== undefined && scene.audioSrc !== undefined
            ? `${audioBase}${scene.audioSrc}`
            : undefined;
        return (
          <Sequence
            key={i}
            from={slot.from}
            durationInFrames={slot.durationInFrames}
            name={`${i + 1}. ${scene.kind}`}
          >
            <SceneSlot scene={scene} code={code[i]} persona={reel.persona} audioUrl={audioUrl} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
