// Sparks bursting up from the stage and falling back under gravity, each a
// short streak on its own seeded path and life cycle.
import { range } from "../layout";
import { num, wrap } from "../motion";
import { mix } from "../palette";
import { between, seeded } from "../rng";
import { FESTIVE, type EffectProps } from "./effect-props";
const COUNT = 28;
const GRAVITY = 0.28;
export function Sparks({ frame, palette, seed }: EffectProps) {
  const next = seeded(`${seed}#sparks`);
  const sparks = range(COUNT).map(() => ({
    x: between(next, 300, 780),
    y: between(next, 1180, 1320),
    angle: between(next, -Math.PI * 0.88, -Math.PI * 0.12),
    speed: between(next, 7, 15),
    life: Math.round(between(next, 24, 40)),
    offset: Math.floor(next() * 40),
    color: next() < 0.6 ? palette.accent : mix(palette.accent, FESTIVE[0], 0.6),
  }));
  return (
    <g>
      {sparks.map((spark, i) => {
        const age = wrap(frame + spark.offset, spark.life);
        const vx = Math.cos(spark.angle) * spark.speed;
        const vy = Math.sin(spark.angle) * spark.speed + GRAVITY * age;
        const x = spark.x + vx * age;
        const y = spark.y + Math.sin(spark.angle) * spark.speed * age + 0.5 * GRAVITY * age * age;
        return (
          <line
            key={i}
            x1={num(x)}
            y1={num(y)}
            x2={num(x - vx * 2)}
            y2={num(y - vy * 2)}
            stroke={spark.color}
            strokeWidth={6}
            strokeLinecap="round"
            opacity={num(1 - age / spark.life, 3)}
          />
        );
      })}
    </g>
  );
}
