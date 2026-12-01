// Confetti falling over the whole canvas: seeded pieces in the accent and
// festive colours, swaying, spinning and flipping as they fall.
import { range } from "../layout";
import { num, wrap } from "../motion";
import { between, seeded } from "../rng";
import { FESTIVE, type EffectProps } from "./effect-props";
const COUNT = 48;
const TRAVEL = 2100;
export function Confetti({ frame, palette, seed }: EffectProps) {
  const next = seeded(`${seed}#confetti`);
  const colors = [palette.accent, ...FESTIVE];
  const pieces = range(COUNT).map(() => ({
    x: between(next, 0, 1080),
    speed: between(next, 4, 9),
    sway: between(next, 10, 40),
    spin: between(next, -8, 8),
    phase: next(),
    color: colors[Math.floor(next() * colors.length)] ?? palette.accent,
  }));
  return (
    <g>
      {pieces.map((piece, i) => {
        const y = wrap(frame * piece.speed + piece.phase * TRAVEL, TRAVEL) - 120;
        const x = piece.x + Math.sin(frame / 16 + piece.phase * 6) * piece.sway;
        const flip = Math.cos(frame * 0.2 + piece.phase * 6);
        return (
          <rect
            key={i}
            x={-9}
            y={-15}
            width={18}
            height={30}
            rx={3}
            fill={piece.color}
            transform={`translate(${num(x)} ${num(y)}) rotate(${num(frame * piece.spin + piece.phase * 360)}) scale(${num(flip, 3)} 1)`}
          />
        );
      })}
    </g>
  );
}
