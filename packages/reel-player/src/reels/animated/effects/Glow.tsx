// A breathing pool of accent light behind the middle of the stage.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { svgId } from "../layout";
import { num } from "../motion";
import { alpha } from "../palette";
import type { EffectProps } from "./effect-props";
export function Glow({ frame, palette }: EffectProps) {
  const id = svgId("fx-glow", palette.persona);
  const pulse = 0.55 + 0.3 * Math.sin(frame / 12);
  return (
    <g>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={alpha(palette.accent, 0.5)} />
          <stop offset="0.6" stopColor={alpha(palette.accent, 0.12)} />
          <stop offset="1" stopColor={alpha(palette.accent, 0)} />
        </radialGradient>
      </defs>
      <ellipse cx={REEL_WIDTH / 2} cy={REEL_HEIGHT * 0.45} rx={620} ry={820} fill={`url(#${id})`} opacity={num(pulse, 3)} />
    </g>
  );
}
