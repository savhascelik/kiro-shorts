// A stack of paper sheets, one dropping in every 3 frames (up to 7), with
// a badge counting the story number named by `cue.stat` and its unit under it.
import { REEL_TOKENS } from "../../tokens";
import { range } from "../layout";
import { clamp, easeOutCubic, num } from "../motion";
import { alpha } from "../palette";
import { seeded } from "../rng";
import { numberSize, shownCount, type PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
import { StatUnit } from "./StatUnit";
const MAX_SHEETS = 7;
export function FileStackProp({ frame, palette, value, unit, label, language, seed }: PropProps) {
  const sheets = clamp(value ?? 1, 1, MAX_SHEETS);
  const next = seeded(`${seed}#sheets`);
  const tilts = range(sheets).map(() => (next() * 2 - 1) * 6);
  const shown = shownCount(frame, value, language);
  const topY = -230 - (sheets - 1) * 14;
  return (
    <g data-prop="file-stack">
      {tilts.map((tilt, i) => {
        const start = i * 3;
        if (frame < start) return null;
        const drop = (1 - easeOutCubic((frame - start) / 10)) * -140;
        const y = -230 - i * 14 + drop;
        return (
          <g key={i} transform={`translate(0 ${num(y)}) rotate(${num(tilt)})`}>
            <rect x={-90} y={0} width={180} height={220} rx={10} fill={i % 2 === 0 ? "#f4f1e8" : "#e9e4d6"} stroke="#8a8270" strokeWidth={3} />
            {i === sheets - 1
              ? range(6).map((line) => (
                  <line key={line} x1={-64} y1={36 + line * 28} x2={line % 3 === 2 ? 20 : 64} y2={36 + line * 28} stroke={alpha(palette.accent, 0.8)} strokeWidth={6} strokeLinecap="round" />
                ))
              : null}
          </g>
        );
      })}
      <g transform={`translate(86 ${topY})`}>
        <circle r={50} fill={palette.accent} stroke="#0b0f14" strokeWidth={5} />
        <text data-testid="stat-value" x={0} y={16} textAnchor="middle" fontFamily={REEL_TOKENS.fontUi} fontSize={numberSize(shown, 48, 80)} fontWeight={900} fill="#0b0f14">
          {shown}
        </text>
        <StatUnit unit={unit} y={78} color={REEL_TOKENS.text} />
      </g>
      <PropLabel text={label} y={30} accent={palette.accent} />
    </g>
  );
}
