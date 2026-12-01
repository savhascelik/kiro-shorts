// The crypt: stone brick walls, two dark arches, cobwebs and flickering
// candles on stone ledges. Tinted by the narrator's palette; the flames
// flicker with the frame, each with its own seeded phase.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { num } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const BRICK_W = 120;
const BRICK_H = 60;
const LEDGES = [
  { x: 90, y: 1060 },
  { x: 250, y: 820 },
  { x: 830, y: 820 },
  { x: 990, y: 1060 },
  { x: 540, y: 520 },
] as const;
function Candle({ x, y, frame, phase, flame, id }: { x: number; y: number; frame: number; phase: number; flame: string; id: string }) {
  const flicker = 1 + 0.16 * Math.sin(frame * 0.7 + phase * 6) + 0.08 * Math.sin(frame * 1.9 + phase * 11);
  const sway = Math.sin(frame * 0.33 + phase * 4) * 4;
  const height = 70 + phase * 40;
  return (
    <g>
      <circle cx={x} cy={y - height - 20} r={num(90 * flicker)} fill={`url(#${id}-halo)`} />
      <rect x={x - 70} y={y} width={140} height={22} rx={4} fill={mix("#3a3440", flame, 0.08)} />
      <rect x={x - 16} y={y - height} width={32} height={height} rx={6} fill="#efe6d2" />
      <path d={`M ${x - 16} ${y - height + 8} q 6 18 0 30`} stroke="#d6c9ad" strokeWidth={5} fill="none" />
      <path
        d={`M ${x} ${y - height - 4} q -14 -18 ${num(sway)} ${num(-44 * flicker)} q 14 26 0 ${num(44 * flicker)} Z`}
        fill={flame}
        filter={`url(#${id}-glow)`}
      />
      <ellipse cx={x} cy={y - height - 14} rx={5} ry={9} fill="#fff6d8" />
    </g>
  );
}
function Arch({ x, top, width }: { x: number; top: number; width: number }) {
  const half = width / 2;
  return (
    <path
      d={`M ${x - half} ${HORIZON_Y} L ${x - half} ${top + half} A ${half} ${half} 0 0 1 ${x + half} ${top + half} L ${x + half} ${HORIZON_Y} Z`}
      fill="#050306"
      opacity={0.75}
    />
  );
}
export function CryptSet({ frame, palette, seed }: SetProps) {
  const id = svgId("crypt", palette.persona);
  const next = seeded(`${seed}#crypt`);
  const candles = LEDGES.map((ledge, i) => ({ ...ledge, key: i, phase: next() }));
  const rows = Math.ceil(HORIZON_Y / BRICK_H);
  const shades = range(rows * 10).map(() => between(next, 0, 0.12));
  return (
    <svg data-set="crypt" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="1" stopColor={palette.mid} />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={alpha(palette.accent, 0.45)} />
          <stop offset="1" stopColor={alpha(palette.accent, 0)} />
        </radialGradient>
        <GlowFilter id={`${id}-glow`} blur={8} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-wall)`} />
      {range(rows).map((row) =>
        range(10).map((col) => {
          const offset = row % 2 === 0 ? 0 : -BRICK_W / 2;
          return (
            <rect
              key={`${row}-${col}`}
              x={col * BRICK_W + offset}
              y={row * BRICK_H}
              width={BRICK_W - 6}
              height={BRICK_H - 6}
              rx={6}
              fill={alpha(palette.light, shades[row * 10 + col] ?? 0)}
              stroke={alpha(palette.ink, 0.5)}
              strokeWidth={3}
            />
          );
        }),
      )}
      <Arch x={250} top={420} width={300} />
      <Arch x={830} top={420} width={300} />
      <path d="M 0 0 L 220 0 M 0 0 L 0 220 M 0 0 L 180 150 M 0 90 Q 50 70 70 0 M 0 170 Q 110 130 140 0" stroke={alpha("#e8e8f0", 0.35)} strokeWidth={3} fill="none" />
      <path d="M 1080 0 L 860 0 M 1080 0 L 1080 220 M 1080 0 L 900 150 M 1080 90 Q 1030 70 1010 0 M 1080 170 Q 970 130 940 0" stroke={alpha("#e8e8f0", 0.35)} strokeWidth={3} fill="none" />
      {candles.map((candle) => (
        <Candle key={candle.key} x={candle.x} y={candle.y} frame={frame} phase={candle.phase} flame={palette.accent} id={id} />
      ))}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={palette.deep} />
      {range(6).map((i) => (
        <line key={i} x1={0} y1={HORIZON_Y + i * i * 22} x2={REEL_WIDTH} y2={HORIZON_Y + i * i * 22} stroke={alpha(palette.light, 0.2)} strokeWidth={3} />
      ))}
      <rect y={HORIZON_Y - 8} width={REEL_WIDTH} height={16} fill={palette.light} opacity={0.6} />
    </svg>
  );
}
