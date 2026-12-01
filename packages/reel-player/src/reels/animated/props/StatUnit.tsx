// The unit under a stat prop's number ("lines added", "satır eklendi"), on
// a small dark band so it stays readable over any set.
import { REEL_TOKENS } from "../../tokens";
import { alpha } from "../palette";
/** Width of one character of the unit, in composition px. */
const CHAR_WIDTH = 16;
export interface StatUnitProps {
  unit: string | null;
  /** Centre of the band. */
  x?: number;
  y: number;
  color: string;
}
export function StatUnit({ unit, x = 0, y, color }: StatUnitProps) {
  if (unit === null) return null;
  const width = unit.length * CHAR_WIDTH + 32;
  return (
    <g data-testid="stat-unit" transform={`translate(${x} ${y})`}>
      <rect x={-width / 2} y={-22} width={width} height={44} rx={14} fill={alpha("#0b0f14", 0.78)} />
      <text x={0} y={10} textAnchor="middle" fontFamily={REEL_TOKENS.fontUi} fontSize={28} fontWeight={700} fill={color}>
        {unit}
      </text>
    </g>
  );
}
