// A colony of bats flapping across the sky on seeded paths, each with its
// own speed, size, wing beat and glowing eyes in the accent.
import { range } from "../layout";
import { num, wrap } from "../motion";
import { between, seeded } from "../rng";
import type { EffectProps } from "./effect-props";
const COUNT = 9;
/** Width of the loop a bat flies, wider than the canvas so it leaves and comes back. */
const LOOP = 1500;
/** Both wings of a bat; `flap` 0 is wings up, 1 is wings down. */
function wingPath(flap: number): string {
  const tip = -30 + flap * 46;
  const mid = num(-10 + flap * 20);
  const [t, t1, t2] = [num(tip), num(tip + 18), num(tip + 30)];
  return `M 0 0 Q -30 ${mid} -62 ${t} Q -50 ${t1} -40 ${t2} Q -24 10 0 8 Q 24 10 40 ${t2} Q 50 ${t1} 62 ${t} Q 30 ${mid} 0 0 Z`;
}
export function Bats({ frame, palette, seed }: EffectProps) {
  const next = seeded(`${seed}#bats`);
  const bats = range(COUNT).map(() => ({
    start: between(next, 0, LOOP),
    y: between(next, 160, 900),
    speed: between(next, 5, 11) * (next() < 0.5 ? -1 : 1),
    size: between(next, 0.6, 1.3),
    beat: between(next, 0.5, 0.9),
    phase: next() * Math.PI * 2,
  }));
  return (
    <g>
      {bats.map((bat, i) => {
        const x = wrap(bat.start + frame * bat.speed, LOOP) - 210;
        const y = bat.y + Math.sin(frame / 18 + bat.phase) * 40;
        const flap = (Math.sin(frame * bat.beat + bat.phase) + 1) / 2;
        const facing = bat.speed < 0 ? -1 : 1;
        return (
          <g key={i} transform={`translate(${num(x)} ${num(y)}) scale(${num(facing * bat.size, 3)} ${num(bat.size, 3)})`}>
            <path d={wingPath(flap)} fill={palette.ink} />
            <ellipse cx={0} cy={4} rx={12} ry={16} fill={palette.ink} />
            <path d="M -8 -8 L -6 -20 L -2 -10 M 8 -8 L 6 -20 L 2 -10" fill={palette.ink} stroke={palette.ink} strokeWidth={3} />
            <circle cx={-4} cy={0} r={2.5} fill={palette.accent} />
            <circle cx={4} cy={0} r={2.5} fill={palette.accent} />
          </g>
        );
      })}
    </g>
  );
}
