// A crooked tombstone with "RIP" and the story number named by `cue.stat`
// carved into it, its unit under the number, wobbling slightly on a tuft of
// grass, with the cue's label below.
import { REEL_TOKENS } from "../../tokens";
import { bob, num } from "../motion";
import { mix } from "../palette";
import { numberSize, shownCount, type PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
import { StatUnit } from "./StatUnit";
export function TombstoneProp({ frame, palette, value, unit, label, language }: PropProps) {
  const stone = mix("#6b6f7a", palette.accent, 0.08);
  const carve = mix(stone, "#000000", 0.5);
  const shown = shownCount(frame, value, language);
  return (
    <g data-prop="tombstone">
      <g transform={`rotate(${num(-4 + bob(frame, 50, 1.5))} 0 0)`}>
        <path d="M -116 0 L -116 -176 A 116 116 0 0 1 116 -176 L 116 0 Z" fill={stone} stroke="#2a2c32" strokeWidth={6} />
        <path d="M -116 -176 A 116 116 0 0 1 -60 -276 L -60 0 L -116 0 Z" fill="#ffffff" opacity={0.08} />
        <path d="M 60 -250 L 40 -210 L 62 -186 L 44 -150" stroke={carve} strokeWidth={4} fill="none" />
        <text x={0} y={-206} textAnchor="middle" fontFamily={`Georgia, "Times New Roman", serif`} fontSize={48} fontWeight={700} fill={carve}>
          RIP
        </text>
        <text
          data-testid="stat-value"
          x={0}
          y={-98}
          textAnchor="middle"
          fontFamily={REEL_TOKENS.fontUi}
          fontSize={numberSize(shown, 84, 190)}
          fontWeight={900}
          fill={REEL_TOKENS.danger}
        >
          {shown}
        </text>
        <StatUnit unit={unit} y={-50} color={REEL_TOKENS.text} />
      </g>
      <path d="M -140 6 Q -120 -30 -110 4 Q -96 -36 -80 6 Q 90 -10 100 4 Q 112 -34 124 6 Q 136 -26 146 6 Z" fill={mix(palette.deep, "#2e5a2a", 0.7)} />
      <PropLabel text={label} y={44} accent={REEL_TOKENS.danger} />
    </g>
  );
}
