// The graveyard: a night sky with twinkling stars, a drifting moon behind
// passing clouds, rolling hills, a dead tree, crooked tombstones and fog
// rolling over the ground. Tinted by the narrator's palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const STONES = [
  { x: 110, h: 150, tilt: -6 },
  { x: 300, h: 120, tilt: 4 },
  { x: 760, h: 140, tilt: -3 },
  { x: 960, h: 170, tilt: 7 },
] as const;
const TREE =
  "M 150 1300 C 160 1150 140 1000 170 860 C 120 800 70 780 30 700 M 170 860 C 210 790 260 760 300 690 M 165 980 C 220 950 260 900 280 860 M 160 1060 C 110 1030 80 990 60 940";
export function GraveyardSet({ frame, palette, seed }: SetProps) {
  const id = svgId("graveyard", palette.persona);
  const next = seeded(`${seed}#graveyard`);
  const stars = range(46).map(() => ({ x: between(next, 0, REEL_WIDTH), y: between(next, 0, 900), r: between(next, 1.5, 4), phase: next() }));
  const moonX = 760 + bob(frame, 600, 40);
  const moonY = 360 + bob(frame, 900, 14);
  const moon = mix("#fff6e0", palette.accent, 0.18);
  return (
    <svg data-set="graveyard" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="0.6" stopColor={palette.backdrop} />
          <stop offset="1" stopColor={palette.light} />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={alpha(moon, 0.5)} />
          <stop offset="1" stopColor={alpha(moon, 0)} />
        </radialGradient>
        <GlowFilter id={`${id}-glow`} blur={12} />
        <filter id={`${id}-fog`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation={22} />
        </filter>
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-sky)`} />
      {stars.map((star, i) => (
        <circle
          key={i}
          cx={num(star.x)}
          cy={num(star.y)}
          r={num(star.r)}
          fill="#ffffff"
          opacity={num(0.25 + 0.75 * Math.abs(Math.sin(frame / 22 + star.phase * 6)))}
        />
      ))}
      <circle cx={num(moonX)} cy={num(moonY)} r={260} fill={`url(#${id}-halo)`} />
      <circle cx={num(moonX)} cy={num(moonY)} r={110} fill={moon} filter={`url(#${id}-glow)`} />
      <circle cx={num(moonX - 34)} cy={num(moonY - 20)} r={18} fill={alpha(palette.ink, 0.12)} />
      <circle cx={num(moonX + 30)} cy={num(moonY + 34)} r={12} fill={alpha(palette.ink, 0.1)} />
      {range(3).map((i) => {
        const x = wrap(frame * (0.8 + i * 0.3) + i * 520, 1700) - 320;
        return <ellipse key={i} cx={num(x)} cy={300 + i * 120} rx={220} ry={46} fill={alpha(palette.deep, 0.7)} />;
      })}
      <path d={`M 0 1180 Q 270 1020 560 1150 T 1080 1100 L 1080 ${HORIZON_Y} L 0 ${HORIZON_Y} Z`} fill={mix(palette.deep, palette.mid, 0.5)} />
      <path d={TREE} stroke={palette.ink} strokeWidth={22} strokeLinecap="round" fill="none" />
      {STONES.map((stone) => (
        <g key={stone.x} transform={`rotate(${stone.tilt} ${stone.x} ${HORIZON_Y})`}>
          <path
            d={`M ${stone.x - 50} ${HORIZON_Y} L ${stone.x - 50} ${HORIZON_Y - stone.h + 50} A 50 50 0 0 1 ${stone.x + 50} ${HORIZON_Y - stone.h + 50} L ${stone.x + 50} ${HORIZON_Y} Z`}
            fill={mix(palette.deep, "#5a5a66", 0.4)}
            stroke={palette.ink}
            strokeWidth={4}
          />
          <line x1={stone.x - 20} y1={HORIZON_Y - stone.h + 60} x2={stone.x + 20} y2={HORIZON_Y - stone.h + 60} stroke={palette.ink} strokeWidth={5} />
        </g>
      ))}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={palette.deep} />
      {range(4).map((i) => {
        const x = wrap(frame * (1.1 + i * 0.35) + i * 400, 1600) - 260;
        return (
          <ellipse
            key={`fog${i}`}
            cx={num(x)}
            cy={HORIZON_Y + 30 + i * 60}
            rx={360}
            ry={60}
            fill={alpha("#dfe6ff", 0.16)}
            filter={`url(#${id}-fog)`}
          />
        );
      })}
    </svg>
  );
}
