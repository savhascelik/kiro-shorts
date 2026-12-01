// A glowing counter panel: the story number named by `cue.stat`, counted up
// from 0 over 20 frames, with its label under it.
import { REEL_TOKENS } from "../../tokens";
import { countUp, num } from "../motion";
import { alpha } from "../palette";
import { numberSize, type PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
/** Frames the counter takes to reach its value. */
export const COUNT_UP_FRAMES = 20;
export function StatCounterProp({ frame, palette, value, label }: PropProps) {
  const shown = String(countUp(frame, value ?? 0, COUNT_UP_FRAMES));
  const done = frame >= COUNT_UP_FRAMES;
  const pulse = done ? 1 + 0.03 * Math.sin((frame - COUNT_UP_FRAMES) / 5) : 1;
  return (
    <g data-prop="stat-counter">
      <rect x={-160} y={-260} width={320} height={210} rx={30} fill="none" stroke={palette.glow} strokeWidth={22} opacity={0.7} />
      <rect x={-160} y={-260} width={320} height={210} rx={30} fill={alpha("#0b0f14", 0.86)} stroke={palette.accent} strokeWidth={5} />
      <g transform={`translate(0 -150) scale(${num(pulse, 4)})`}>
        <text
          data-testid="stat-value"
          x={0}
          y={38}
          textAnchor="middle"
          fontFamily={REEL_TOKENS.fontUi}
          fontSize={numberSize(shown, 116, 280)}
          fontWeight={900}
          fill={palette.accent}
        >
          {shown}
        </text>
      </g>
      <PropLabel text={label} y={-8} accent={palette.accent} />
    </g>
  );
}
