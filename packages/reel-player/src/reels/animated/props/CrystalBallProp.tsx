// A crystal ball on a carved stand: mist swirling inside the glass, a
// pulsing inner glow in the accent and seeded sparkles orbiting it.
import { range, svgId } from "../layout";
import { num } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "../sets/GlowFilter";
import type { PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
const CENTRE_Y = -190;
const RADIUS = 120;
export function CrystalBallProp({ frame, palette, label, seed }: PropProps) {
  const id = svgId("prop-crystal", palette.persona);
  const next = seeded(`${seed}#sparkles`);
  const sparkles = range(7).map(() => ({ angle: next() * Math.PI * 2, distance: between(next, 140, 190), speed: between(next, 0.02, 0.05), size: between(next, 4, 9) }));
  const pulse = 0.6 + 0.25 * Math.sin(frame / 12);
  const glass = mix(palette.accent, "#c8e8ff", 0.5);
  return (
    <g data-prop="crystal-ball">
      <defs>
        <GlowFilter id={id} blur={16} />
        <radialGradient id={`${id}-glass`} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor={alpha("#ffffff", 0.55)} />
          <stop offset="0.5" stopColor={alpha(glass, 0.35)} />
          <stop offset="1" stopColor={alpha(palette.deep, 0.8)} />
        </radialGradient>
      </defs>
      <path d="M -110 0 L -80 -60 L 80 -60 L 110 0 Z" fill={mix("#3a2414", palette.accent, 0.1)} stroke="#05070a" strokeWidth={5} />
      <rect x={-90} y={-82} width={180} height={26} rx={10} fill={mix("#5a3a20", palette.accent, 0.15)} stroke="#05070a" strokeWidth={4} />
      <circle cx={0} cy={CENTRE_Y} r={num(RADIUS * (0.5 + 0.2 * pulse))} fill={alpha(palette.accent, 0.45 * pulse)} filter={`url(#${id})`} />
      {range(3).map((i) => (
        <ellipse
          key={i}
          cx={0}
          cy={CENTRE_Y}
          rx={num(80 - i * 18)}
          ry={num(26 + i * 8)}
          fill="none"
          stroke={alpha("#ffffff", 0.35 - i * 0.08)}
          strokeWidth={8}
          transform={`rotate(${num(frame * (1.5 + i * 0.8) + i * 60)} 0 ${CENTRE_Y})`}
        />
      ))}
      <circle cx={0} cy={CENTRE_Y} r={RADIUS} fill={`url(#${id}-glass)`} stroke={alpha(glass, 0.9)} strokeWidth={5} />
      <ellipse cx={-40} cy={CENTRE_Y - 50} rx={30} ry={16} fill={alpha("#ffffff", 0.5)} transform={`rotate(-30 -40 ${CENTRE_Y - 50})`} />
      {sparkles.map((sparkle, i) => {
        const angle = sparkle.angle + frame * sparkle.speed;
        const x = Math.cos(angle) * sparkle.distance;
        const y = CENTRE_Y + Math.sin(angle) * sparkle.distance * 0.45;
        const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(frame / 8 + i));
        return <circle key={i} cx={num(x)} cy={num(y)} r={num(sparkle.size * twinkle)} fill={mix(palette.accent, "#ffffff", 0.5)} opacity={num(twinkle, 3)} />;
      })}
      <PropLabel text={label} y={34} accent={palette.accent} />
    </g>
  );
}
