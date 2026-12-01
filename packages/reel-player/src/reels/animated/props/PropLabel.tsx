// The caption under a prop: a dark pill with the label in the reel font.
import { REEL_TOKENS } from "../../tokens";
import { alpha } from "../palette";
export interface PropLabelProps {
  text: string | null;
  /** Vertical centre of the pill. */
  y: number;
  accent: string;
}
export function PropLabel({ text, y, accent }: PropLabelProps) {
  if (text === null) return null;
  const width = Math.max(120, text.length * 19 + 48);
  return (
    <g data-testid="prop-label">
      <rect x={-width / 2} y={y - 26} width={width} height={52} rx={26} fill={alpha("#0b0f14", 0.82)} stroke={alpha(accent, 0.6)} strokeWidth={3} />
      <text x={0} y={y + 11} textAnchor="middle" fontFamily={REEL_TOKENS.fontUi} fontSize={32} fontWeight={700} fill={REEL_TOKENS.text}>
        {text}
      </text>
    </g>
  );
}
