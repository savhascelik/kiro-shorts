// Low banks of blurred fog rolling across the floor at seeded speeds.
import { range, svgId } from "../layout";
import { num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import type { EffectProps } from "./effect-props";
export function Fog({ frame, palette, seed }: EffectProps) {
  const id = svgId("fx-fog", palette.persona);
  const next = seeded(`${seed}#fog`);
  const color = mix("#dfe6ff", palette.accent, 0.2);
  const banks = range(5).map(() => ({
    y: between(next, 1180, 1520),
    speed: between(next, 0.6, 1.6) * (next() < 0.5 ? -1 : 1),
    rx: between(next, 380, 520),
    opacity: between(next, 0.18, 0.32),
    offset: next() * 1900,
  }));
  return (
    <g>
      <defs>
        <filter id={id} x="-30%" y="-80%" width="160%" height="260%">
          <feGaussianBlur stdDeviation={28} />
        </filter>
      </defs>
      {banks.map((bank, i) => (
        <ellipse
          key={i}
          cx={num(wrap(frame * bank.speed + bank.offset, 1900) - 400)}
          cy={num(bank.y)}
          rx={num(bank.rx)}
          ry={90}
          fill={alpha(color, bank.opacity)}
          filter={`url(#${id})`}
        />
      ))}
    </g>
  );
}
