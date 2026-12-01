// A jack-o'-lantern: a ribbed pumpkin with a carved face glowing from a
// flickering candle inside, bouncing gently on its base.
import { svgId } from "../layout";
import { num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { GlowFilter } from "../sets/GlowFilter";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const RIBS = [-78, -40, 0, 40, 78] as const;
const SKIN = "#e8741c";
export function PumpkinProp({ frame, palette, label }: PropProps) {
  const id = svgId("prop-pumpkin", palette.persona);
  const flicker = 0.75 + 0.15 * Math.sin(frame * 0.8) + 0.1 * Math.sin(frame * 2.1);
  const hop = wrap(frame, 48) < 10 ? Math.sin((wrap(frame, 48) / 10) * Math.PI) : 0;
  const squash = 1 - 0.06 * hop;
  const flame = mix("#ffd85a", palette.accent, 0.25);
  return (
    <g data-prop="pumpkin">
      <defs>
        <GlowFilter id={id} blur={10} />
      </defs>
      <ellipse cx={0} cy={-4} rx={130} ry={16} fill="#000000" opacity={0.3} />
      <g transform={`translate(0 ${num(-hop * 26)}) scale(${num(1 / squash, 4)} ${num(squash, 4)})`}>
        <circle cx={0} cy={-120} r={num(170 * flicker)} fill={alpha(flame, 0.12)} />
        {RIBS.map((x) => (
          <ellipse key={x} cx={x} cy={-110} rx={x === 0 ? 70 : 62} ry={106} fill={mix(SKIN, "#000000", Math.abs(x) / 400)} stroke="#7a3208" strokeWidth={4} />
        ))}
        <path d="M -8 -214 Q -4 -250 18 -262" stroke="#3e5a1e" strokeWidth={16} strokeLinecap="round" fill="none" />
        <path d="M 14 -230 Q 54 -250 60 -220" stroke="#4e7a26" strokeWidth={6} fill="none" />
        <g fill={alpha(flame, flicker)} filter={`url(#${id})`}>
          <path d="M -70 -150 L -30 -150 L -50 -112 Z" />
          <path d="M 30 -150 L 70 -150 L 50 -112 Z" />
          <path d="M -10 -110 L 10 -110 L 0 -88 Z" />
          <path d="M -80 -70 Q 0 -10 80 -70 L 60 -66 L 48 -48 L 30 -62 L 10 -40 L -10 -62 L -30 -42 L -48 -62 L -62 -48 Z" />
        </g>
      </g>
      <PropLabel text={label} y={34} accent={palette.accent} />
    </g>
  );
}
