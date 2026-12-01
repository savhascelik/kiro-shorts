// A small terminal window: window dots, prompt chevrons in the accent and
// output bars typed out line by line behind a blinking cursor. No text: the
// shot never invents commands or output.
import { WINDOW_DOTS } from "../../WindowChrome";
import { range } from "../layout";
import { clamp, num, wrap } from "../motion";
import { alpha } from "../palette";
import { seeded } from "../rng";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const LINES = 6;
const LINE_FRAMES = 8;
export function TerminalProp({ frame, palette, label, seed }: PropProps) {
  const next = seeded(`${seed}#terminal`);
  const widths = range(LINES).map(() => 80 + next() * 160);
  const typing = Math.min(LINES - 1, Math.floor(frame / LINE_FRAMES));
  const cursorOn = wrap(frame, 16) < 9;
  return (
    <g data-prop="terminal">
      <rect x={-170} y={-300} width={340} height={260} rx={18} fill="none" stroke={palette.glow} strokeWidth={18} opacity={0.6} />
      <rect x={-170} y={-300} width={340} height={260} rx={18} fill="#0b0f14" stroke={alpha(palette.accent, 0.8)} strokeWidth={4} />
      <rect x={-170} y={-300} width={340} height={44} rx={18} fill="#161b22" />
      {WINDOW_DOTS.map((color, i) => (
        <circle key={color} cx={-140 + i * 28} cy={-278} r={8} fill={color} />
      ))}
      {widths.map((width, i) => {
        if (i > typing) return null;
        const shown = i < typing ? width : width * clamp((frame - i * LINE_FRAMES) / LINE_FRAMES);
        const y = -228 + i * 30;
        return (
          <g key={i}>
            <path d={`M -146 ${y - 7} L -136 ${y} L -146 ${y + 7}`} stroke={palette.accent} strokeWidth={4} fill="none" />
            <rect x={-124} y={y - 6} width={num(shown)} height={12} rx={6} fill={alpha(i % 2 === 0 ? palette.text : palette.accent, 0.7)} />
            {i === typing && cursorOn ? <rect x={num(-118 + shown)} y={y - 10} width={14} height={20} fill={palette.accent} /> : null}
          </g>
        );
      })}
      <PropLabel text={label} y={10} accent={palette.accent} />
    </g>
  );
}
