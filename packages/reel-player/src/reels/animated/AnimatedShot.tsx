// The interpreter of the scene language: one Shot drawn at one frame of its
// beat. Layers, back to front: the camera (moving everything under it), the
// set, the props, the cast, the effects; then the title and headline above
// the camera. Every cue is clamped to the beat, and a cue whose `from` is at
// or past the end of the beat draws nothing. A pure function of its props:
// the same shot at the same frame always gives the same markup.
import type { Persona, Scene } from "@kiro-shorts/core-parser";
import type { SceneFacts, Shot } from "@kiro-shorts/scene-script";
import type { PreparedCodeScene } from "../prepare-code";
import { cameraTransform } from "./camera";
import { CastMember } from "./cast/CastMember";
import { EffectLayer } from "./effects/EffectLayer";
import { LAYER_STYLE, VIEW_BOX } from "./layout";
import { paletteOf } from "./palette";
import { PropLayer } from "./props/PropLayer";
import { SetLayer } from "./sets/SetLayer";
import { ShotTitle } from "./ShotTitle";
/** Size of the cast beside a code window, so the code stays readable. */
export const CODE_CAST_SCALE = 0.55;
export interface AnimatedShotProps {
  shot: Shot;
  /** Frame local to the beat. */
  frame: number;
  /** Length of the beat. */
  durationInFrames: number;
  /** The script seed: drives the seeded variation. */
  seed: string;
  /** The narrator: tints the set, props and effects. */
  narrator: Persona;
  /** The story numbers stat props show. */
  facts: SceneFacts;
  /** The story title, drawn big on the hook shot; null elsewhere. */
  title: string | null;
  /** The short's code scene for the code-window prop; null when it has none. */
  scene: Scene | null;
  /** Prepared code of `scene`; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
  /** The short's language (`en`, `tr`, `es`): units and digit grouping of stat props. Default `en`. */
  language?: string;
}
export function AnimatedShot({ shot, frame, durationInFrames, seed, narrator, facts, title, scene, code, language = "en" }: AnimatedShotProps) {
  const palette = paletteOf(narrator);
  const hasCode = scene !== null && shot.props.some((cue) => cue.kind === "code-window" && cue.from < durationInFrames);
  const castScale = hasCode ? CODE_CAST_SCALE : 1;
  return (
    <div
      data-testid="animated-shot"
      data-shot-set={shot.set}
      data-camera={shot.camera.move}
      style={{ position: "absolute", inset: 0, overflow: "hidden", background: palette.backdrop }}
    >
      <div
        data-layer="camera"
        style={{
          position: "absolute",
          inset: 0,
          transform: cameraTransform(shot.camera, frame, durationInFrames, `${seed}#camera`),
          transformOrigin: "50% 50%",
        }}
      >
        <SetLayer set={shot.set} frame={frame} palette={palette} seed={seed} />
        <PropLayer
          props={shot.props}
          frame={frame}
          durationInFrames={durationInFrames}
          seed={seed}
          palette={palette}
          facts={facts}
          scene={scene}
          code={code}
          codeTop={shot.headline === null ? 80 : 190}
          language={language}
        />
        <svg data-layer="cast" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
          {shot.cast.map((cue, index) => (
            <CastMember key={index} cue={cue} frame={frame} durationInFrames={durationInFrames} seed={seed} scale={castScale} />
          ))}
        </svg>
        <EffectLayer effects={shot.effects} frame={frame} durationInFrames={durationInFrames} seed={seed} palette={palette} />
      </div>
      <ShotTitle title={title} headline={shot.headline} frame={frame} narrator={narrator} top={hasCode ? 60 : 140} />
    </div>
  );
}
