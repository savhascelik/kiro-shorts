// A glowing badge whose check is drawn stroke by stroke, with a ring
// pulsing out from it.
import { easeOutCubic, num, wrap } from "../motion";
import { alpha } from "../palette";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const CHECK_LENGTH = 150;
export function CheckmarkProp({ frame, palette, label }: PropProps) {
  const drawn = easeOutCubic(frame / 16);
  const ring = wrap(frame, 40);
  return (
    <g data-prop="checkmark">
      <circle cx={0} cy={-140} r={num(96 + ring * 2.2)} fill="none" stroke={palette.accent} strokeWidth={6} opacity={num(Math.max(0, 0.6 - ring / 40), 3)} />
      <circle cx={0} cy={-140} r={96} fill={alpha(palette.accent, 0.22)} stroke={palette.accent} strokeWidth={8} />
      <circle cx={0} cy={-140} r={110} fill="none" stroke={palette.glow} strokeWidth={20} />
      <path
        d="M -46 -140 L -14 -106 L 50 -178"
        fill="none"
        stroke={palette.accent}
        strokeWidth={20}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LENGTH}
        strokeDashoffset={num(CHECK_LENGTH * (1 - drawn))}
      />
      <PropLabel text={label} y={10} accent={palette.accent} />
    </g>
  );
}
