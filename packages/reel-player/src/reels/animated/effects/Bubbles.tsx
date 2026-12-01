// Bubbles rising from the floor to the top, wobbling as they go, each with
// a seeded size, speed and lane.
import { range } from "../layout";
import { num, wrap } from "../motion";
import { alpha } from "../palette";
import { between, seeded } from "../rng";
import type { EffectProps } from "./effect-props";
const COUNT = 26;
const TRAVEL = 1800;
export function Bubbles({ frame, palette, seed }: EffectProps) {
  const next = seeded(`${seed}#bubbles`);
  const bubbles = range(COUNT).map(() => ({
    x: between(next, 40, 1040),
    r: between(next, 10, 34),
    speed: between(next, 2, 5),
    phase: next(),
  }));
  return (
    <g>
      {bubbles.map((bubble, i) => {
        const y = 1700 - wrap(frame * bubble.speed + bubble.phase * TRAVEL, TRAVEL);
        const x = bubble.x + Math.sin(frame / 20 + i) * 20;
        return (
          <g key={i}>
            <circle cx={num(x)} cy={num(y)} r={num(bubble.r)} fill={alpha(palette.accent, 0.14)} stroke={alpha(palette.accent, 0.8)} strokeWidth={4} />
            <circle cx={num(x - bubble.r * 0.35)} cy={num(y - bubble.r * 0.35)} r={num(bubble.r * 0.22)} fill={alpha("#ffffff", 0.8)} />
          </g>
        );
      })}
    </g>
  );
}
