// A red beetle scurrying back and forth on wiggling legs, turning to face
// the way it runs.
import { REEL_TOKENS } from "../../tokens";
import { bob, num } from "../motion";
import { mix } from "../palette";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const PERIOD = 60;
export function BugProp({ frame, palette, label }: PropProps) {
  const x = bob(frame, PERIOD, 46);
  const heading = Math.cos((frame / PERIOD) * 2 * Math.PI) >= 0 ? 1 : -1;
  const shell = mix(REEL_TOKENS.danger, "#ff2a2a", 0.4);
  return (
    <g data-prop="bug">
      <g transform={`translate(${num(x)} 0) scale(${heading} 1)`}>
        <ellipse cx={0} cy={-6} rx={74} ry={12} fill="#000000" opacity={0.3} />
        {[-36, 0, 36].map((legX, i) => {
          const wiggle = Math.sin(frame * 0.9 + i * 2) * 10;
          return (
            <g key={legX} stroke="#1a1a1a" strokeWidth={7} strokeLinecap="round">
              <line x1={legX} y1={-60} x2={num(legX - 20 + wiggle)} y2={-6} />
              <line x1={legX} y1={-60} x2={num(legX + 20 - wiggle)} y2={-6} />
            </g>
          );
        })}
        <ellipse cx={0} cy={-66} rx={66} ry={46} fill={shell} stroke="#1a1a1a" strokeWidth={6} />
        <line x1={-4} y1={-112} x2={-4} y2={-22} stroke="#1a1a1a" strokeWidth={5} />
        <circle cx={-30} cy={-80} r={10} fill="#1a1a1a" />
        <circle cx={22} cy={-58} r={12} fill="#1a1a1a" />
        <circle cx={-26} cy={-44} r={8} fill="#1a1a1a" />
        <circle cx={70} cy={-70} r={28} fill="#1a1a1a" />
        <circle cx={78} cy={-78} r={8} fill="#ffffff" />
        <path d={`M 84 -92 Q 104 ${num(-130 + bob(frame, 20, 6))} 120 -124 M 72 -96 Q 84 ${num(-138 + bob(frame, 24, 6))} 96 -140`} stroke="#1a1a1a" strokeWidth={5} fill="none" />
      </g>
      <PropLabel text={label} y={30} accent={mix(REEL_TOKENS.danger, palette.accent, 0.2)} />
    </g>
  );
}
