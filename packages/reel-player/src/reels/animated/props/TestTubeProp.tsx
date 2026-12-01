// A test tube in a rack, filling with glowing liquid and fizzing, with the
// story number named by `cue.stat` on its tag and its unit under the tag.
import { REEL_TOKENS } from "../../tokens";
import { range } from "../layout";
import { clamp, easeOutCubic, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { numberSize, shownCount, type PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
import { StatUnit } from "./StatUnit";
const TUBE_TOP = -300;
const TUBE_BOTTOM = -40;
export function TestTubeProp({ frame, palette, value, unit, label, language }: PropProps) {
  const level = (0.35 + 0.55 * clamp((value ?? 0) / 5)) * easeOutCubic(frame / 20);
  const liquidTop = TUBE_BOTTOM - 40 - (TUBE_BOTTOM - 40 - TUBE_TOP - 30) * level;
  const shown = shownCount(frame, value, language);
  const liquid = mix(palette.accent, "#ffffff", 0.1);
  return (
    <g data-prop="test-tube">
      <rect x={-110} y={-120} width={220} height={20} rx={6} fill={mix(palette.deep, "#6a4a2a", 0.6)} />
      <line x1={-96} y1={-100} x2={-96} y2={0} stroke={mix(palette.deep, "#6a4a2a", 0.6)} strokeWidth={12} />
      <line x1={96} y1={-100} x2={96} y2={0} stroke={mix(palette.deep, "#6a4a2a", 0.6)} strokeWidth={12} />
      <path
        d={`M -40 ${num(liquidTop)} L 40 ${num(liquidTop)} L 40 ${TUBE_BOTTOM - 40} A 40 40 0 0 1 -40 ${TUBE_BOTTOM - 40} Z`}
        fill={liquid}
        opacity={0.9}
      />
      <ellipse cx={0} cy={num(liquidTop)} rx={40} ry={8} fill={mix(liquid, "#ffffff", 0.4)} />
      {range(4).map((i) => {
        const rise = wrap(frame * (2 + i * 0.6) + i * 23, Math.max(1, TUBE_BOTTOM - liquidTop));
        return <circle key={i} cx={num(Math.sin(frame / 6 + i * 2) * 18)} cy={num(TUBE_BOTTOM - 20 - rise)} r={4 + i} fill={alpha("#ffffff", 0.75)} />;
      })}
      <path
        d={`M -40 ${TUBE_TOP} L -40 ${TUBE_BOTTOM - 40} A 40 40 0 0 0 40 ${TUBE_BOTTOM - 40} L 40 ${TUBE_TOP}`}
        fill={alpha("#dff6ff", 0.12)}
        stroke={alpha("#dff6ff", 0.85)}
        strokeWidth={6}
      />
      <rect x={-50} y={TUBE_TOP - 34} width={100} height={36} rx={8} fill="#a0703a" />
      <g transform="translate(110 -230)">
        <rect x={-70} y={-40} width={140} height={80} rx={16} fill={alpha("#0b0f14", 0.86)} stroke={palette.accent} strokeWidth={4} />
        <text data-testid="stat-value" x={0} y={18} textAnchor="middle" fontFamily={REEL_TOKENS.fontUi} fontSize={numberSize(shown, 54, 120)} fontWeight={900} fill={palette.accent}>
          {shown}
        </text>
        <StatUnit unit={unit} y={66} color={REEL_TOKENS.text} />
      </g>
      <PropLabel text={label} y={30} accent={palette.accent} />
    </g>
  );
}
