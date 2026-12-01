// The effect layer of an animated shot: every effect cue over the stage,
// faded in and out over 8 frames, active from `cue.from` for its duration
// clamped to the beat. Particles are seeded from the script seed.
import type { EffectCue, EffectKind } from "@kiro-shorts/scene-script";
import { cueLength } from "../camera";
import { LAYER_STYLE, VIEW_BOX } from "../layout";
import { clamp, num } from "../motion";
import type { Palette } from "../palette";
import { Bubbles } from "./Bubbles";
import { Confetti } from "./Confetti";
import type { EffectProps } from "./effect-props";
import { Fog } from "./Fog";
import { Glow } from "./Glow";
import { Lightning } from "./Lightning";
import { Sparks } from "./Sparks";
/** Frames of the fade at each end of an effect. */
export const EFFECT_FADE_FRAMES = 8;
export interface EffectLayerProps {
  effects: readonly EffectCue[];
  /** Frame local to the beat. */
  frame: number;
  durationInFrames: number;
  seed: string;
  palette: Palette;
}
function Effect({ kind, ...props }: EffectProps & { kind: EffectKind }) {
  switch (kind) {
    case "glow":
      return <Glow {...props} />;
    case "sparks":
      return <Sparks {...props} />;
    case "fog":
      return <Fog {...props} />;
    case "lightning":
      return <Lightning {...props} />;
    case "bubbles":
      return <Bubbles {...props} />;
    case "confetti":
      return <Confetti {...props} />;
  }
}
export function EffectLayer({ effects, frame, durationInFrames, seed, palette }: EffectLayerProps) {
  return (
    <svg data-layer="effects" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      {effects.map((cue, index) => {
        if (cue.from >= durationInFrames) return null;
        const length = cueLength(cue.from, cue.durationInFrames, durationInFrames);
        const local = frame - cue.from;
        if (local < 0 || local >= length) return null;
        const fade = Math.min(clamp(local / EFFECT_FADE_FRAMES), clamp((length - local) / EFFECT_FADE_FRAMES));
        return (
          <g key={index} data-effect={cue.kind} opacity={num(fade, 3)}>
            <Effect kind={cue.kind} frame={local} length={length} palette={palette} seed={`${seed}#fx${index}`} />
          </g>
        );
      })}
    </svg>
  );
}
