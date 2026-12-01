// A parchment scroll unrolling downward, its ink lines appearing as it
// opens, sealed with wax in the accent colour.
import { range } from "../layout";
import { easeOutCubic, num } from "../motion";
import { alpha, mix } from "../palette";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const TOP = -320;
const FULL = 250;
const LINES = 6;
export function ScrollProp({ frame, palette, label }: PropProps) {
  const open = easeOutCubic(frame / 18);
  const height = 30 + FULL * open;
  const ink = mix("#3a2a1a", palette.accent, 0.25);
  return (
    <g data-prop="scroll">
      <rect x={-110} y={TOP} width={220} height={num(height)} fill="#efe2bf" stroke="#9a8250" strokeWidth={4} />
      {range(LINES).map((i) => {
        const y = TOP + 34 + i * 36;
        if (y > TOP + height - 20) return null;
        return <line key={i} x1={-80} y1={y} x2={i % 2 === 0 ? 80 : 40} y2={y} stroke={alpha(ink, 0.8)} strokeWidth={6} strokeLinecap="round" />;
      })}
      <rect x={-130} y={TOP - 22} width={260} height={34} rx={17} fill="#d8c48e" stroke="#9a8250" strokeWidth={4} />
      <rect x={-130} y={num(TOP + height - 12)} width={260} height={34} rx={17} fill="#d8c48e" stroke="#9a8250" strokeWidth={4} />
      {open > 0.9 ? <circle cx={70} cy={num(TOP + height - 50)} r={24} fill={palette.accent} stroke={mix(palette.accent, "#000000", 0.4)} strokeWidth={4} /> : null}
      <PropLabel text={label} y={10} accent={palette.accent} />
    </g>
  );
}
