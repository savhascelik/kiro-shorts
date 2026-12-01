// The pumpkin patch: a harvest moon over a dusky field, a scarecrow on its
// post, curling vines and rows of seeded jack-o'-lanterns whose faces
// flicker, with fireflies drifting over the field. Tinted by the narrator's
// palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const SKIN = "#e8741c";
const ROWS = [
  { y: 1180, count: 5, size: 34 },
  { y: 1260, count: 4, size: 48 },
] as const;
function Lantern({ x, y, size, glow, flicker, id }: { x: number; y: number; size: number; glow: string; flicker: number; id: string }) {
  return (
    <g transform={`translate(${num(x)} ${num(y)})`}>
      <ellipse cx={0} cy={0} rx={num(size * 1.25)} ry={num(size)} fill={mix(SKIN, "#000000", 0.25)} stroke="#5a2406" strokeWidth={3} />
      <ellipse cx={0} cy={0} rx={num(size * 0.5)} ry={num(size)} fill={SKIN} opacity={0.5} />
      <rect x={num(-size * 0.12)} y={num(-size * 1.25)} width={num(size * 0.24)} height={num(size * 0.4)} rx={3} fill="#3e5a1e" />
      <g fill={alpha(glow, flicker)} filter={`url(#${id}-glow)`}>
        <path d={`M ${num(-size * 0.6)} ${num(-size * 0.2)} L ${num(-size * 0.2)} ${num(-size * 0.2)} L ${num(-size * 0.4)} ${num(size * 0.1)} Z`} />
        <path d={`M ${num(size * 0.2)} ${num(-size * 0.2)} L ${num(size * 0.6)} ${num(-size * 0.2)} L ${num(size * 0.4)} ${num(size * 0.1)} Z`} />
        <path d={`M ${num(-size * 0.6)} ${num(size * 0.3)} Q 0 ${num(size * 0.8)} ${num(size * 0.6)} ${num(size * 0.3)} Z`} />
      </g>
    </g>
  );
}
export function PumpkinPatchSet({ frame, palette, seed }: SetProps) {
  const id = svgId("pumpkin-patch", palette.persona);
  const next = seeded(`${seed}#pumpkin-patch`);
  const glow = mix("#ffd85a", palette.accent, 0.3);
  const lanterns = ROWS.flatMap((row, r) =>
    range(row.count).map((i) => ({
      key: `${r}-${i}`,
      x: ((i + 0.5) * REEL_WIDTH) / row.count + between(next, -40, 40),
      y: row.y + between(next, -12, 12),
      size: row.size * between(next, 0.85, 1.15),
      phase: next() * 10,
    })),
  );
  const flies = range(16).map(() => ({ x: between(next, 0, REEL_WIDTH), y: between(next, 700, 1250), phase: next() * 10 }));
  const moon = mix("#ffcf7a", palette.accent, 0.2);
  const sway = bob(frame, 120, 3);
  return (
    <svg data-set="pumpkin-patch" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="0.7" stopColor={mix(palette.backdrop, "#5a2a14", 0.4)} />
          <stop offset="1" stopColor={mix(palette.light, "#ff8a2a", 0.3)} />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={alpha(moon, 0.55)} />
          <stop offset="1" stopColor={alpha(moon, 0)} />
        </radialGradient>
        <GlowFilter id={`${id}-glow`} blur={8} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-sky)`} />
      <circle cx={300} cy={num(520 + bob(frame, 600, 10))} r={300} fill={`url(#${id}-halo)`} />
      <circle cx={300} cy={num(520 + bob(frame, 600, 10))} r={150} fill={moon} />
      <path d={`M 0 1100 Q 300 1020 620 1080 T 1080 1060 L 1080 ${HORIZON_Y} L 0 ${HORIZON_Y} Z`} fill={mix(palette.deep, "#2a1a0c", 0.5)} />
      <g transform={`rotate(${num(sway)} 820 1150)`}>
        <line x1={820} y1={1150} x2={820} y2={760} stroke="#3a2414" strokeWidth={16} />
        <line x1={700} y1={860} x2={940} y2={860} stroke="#3a2414" strokeWidth={12} />
        <path d="M 760 880 L 880 880 L 900 1020 L 740 1020 Z" fill={mix("#6a4a2a", palette.accent, 0.15)} stroke={palette.ink} strokeWidth={4} />
        <circle cx={820} cy={800} r={44} fill="#d8b878" stroke={palette.ink} strokeWidth={4} />
        <path d="M 760 780 L 880 780 L 850 730 L 790 730 Z" fill={palette.ink} />
        <path d={`M 700 860 L ${num(680 + bob(frame, 40, 6))} 900 M 940 860 L ${num(960 - bob(frame, 40, 6))} 900`} stroke="#d8b878" strokeWidth={6} />
      </g>
      <rect y={HORIZON_Y - 160} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y + 160} fill={mix(palette.deep, "#1e2a0e", 0.5)} opacity={0.75} />
      {range(5).map((i) => (
        <path
          key={i}
          d={`M ${i * 240 - 40} 1300 C ${i * 240 + 40} 1220 ${i * 240 + 100} 1320 ${i * 240 + 180} 1240`}
          stroke={mix("#3e5a1e", palette.accent, 0.1)}
          strokeWidth={8}
          fill="none"
        />
      ))}
      {lanterns.map((lantern) => (
        <Lantern
          key={lantern.key}
          x={lantern.x}
          y={lantern.y}
          size={lantern.size}
          glow={glow}
          flicker={0.6 + 0.4 * Math.abs(Math.sin(frame / 5 + lantern.phase))}
          id={id}
        />
      ))}
      {flies.map((fly, i) => {
        const x = fly.x + Math.sin(frame / 25 + fly.phase) * 30;
        const y = fly.y + Math.cos(frame / 31 + fly.phase) * 24;
        const on = 0.2 + 0.8 * Math.abs(Math.sin(frame / 9 + fly.phase));
        return <circle key={i} cx={num(x)} cy={num(y)} r={4} fill={glow} opacity={num(on, 3)} filter={`url(#${id}-glow)`} />;
      })}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={mix(palette.deep, "#1a1208", 0.5)} />
      {range(9).map((i) => (
        <ellipse key={`clod${i}`} cx={num(wrap(i * 137, REEL_WIDTH))} cy={HORIZON_Y + 40 + (i % 3) * 60} rx={60} ry={8} fill={alpha(palette.ink, 0.35)} />
      ))}
    </svg>
  );
}
