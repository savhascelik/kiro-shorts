// The haunted hall: a long corridor in perspective with a checkered floor,
// tall moonlit windows, portraits whose eyes follow the frame, a swinging
// chandelier, flickering candles and ghostly wisps drifting by. Tinted by
// the narrator's palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
/** The far end of the hall. */
const BACK = { x: 380, y: 560, width: 320, height: 740 } as const;
const PORTRAITS = [
  { x: 120, y: 620, w: 150, h: 200 },
  { x: 810, y: 620, w: 150, h: 200 },
] as const;
const CANDLES = [200, 320, 760, 880] as const;
function Portrait({ x, y, w, h, frame, frameColor, paint, phase }: { x: number; y: number; w: number; h: number; frame: number; frameColor: string; paint: string; phase: number }) {
  const look = Math.sin(frame / 40 + phase) * 6;
  const cx = x + w / 2;
  return (
    <g>
      <rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} rx={8} fill={frameColor} stroke="#05070a" strokeWidth={4} />
      <rect x={x} y={y} width={w} height={h} fill={paint} />
      <ellipse cx={cx} cy={y + h * 0.42} rx={w * 0.28} ry={h * 0.26} fill={alpha("#e8d8b8", 0.5)} />
      <path d={`M ${x + w * 0.15} ${y + h} Q ${cx} ${y + h * 0.6} ${x + w * 0.85} ${y + h} Z`} fill={alpha("#05070a", 0.6)} />
      <circle cx={num(cx - 16 + look)} cy={y + h * 0.4} r={5} fill="#05070a" />
      <circle cx={num(cx + 16 + look)} cy={y + h * 0.4} r={5} fill="#05070a" />
    </g>
  );
}
export function HauntedHallSet({ frame, palette, seed }: SetProps) {
  const id = svgId("haunted-hall", palette.persona);
  const next = seeded(`${seed}#haunted-hall`);
  const wisps = range(5).map(() => ({ y: between(next, 700, 1200), speed: between(next, 1.5, 3.5), phase: next() * 1600, size: between(next, 60, 120) }));
  const wall = mix(palette.mid, "#2a1a2e", 0.35);
  const flame = mix("#ffd85a", palette.accent, 0.3);
  const swing = bob(frame, 110, 6);
  const tiles = range(8).flatMap((row) => range(8).map((col) => ({ row, col })));
  const floorX = (t: number, side: number) => BACK.x + side * BACK.width + (side === 0 ? -1 : 1) * t * 380;
  return (
    <svg data-set="haunted-hall" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="1" stopColor={wall} />
        </linearGradient>
        <GlowFilter id={`${id}-glow`} blur={10} />
        <filter id={`${id}-wisp`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={18} />
        </filter>
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-wall)`} />
      <rect x={BACK.x} y={BACK.y} width={BACK.width} height={BACK.height} fill={mix(palette.deep, "#000000", 0.3)} />
      <path d={`M ${BACK.x + 60} ${BACK.y + 420} L ${BACK.x + 60} ${BACK.y + 180} A 100 100 0 0 1 ${BACK.x + 260} ${BACK.y + 180} L ${BACK.x + 260} ${BACK.y + 420} Z`} fill={mix(palette.light, "#ffffff", 0.2)} opacity={num(0.45 + 0.1 * Math.sin(frame / 30), 3)} />
      <path d={`M ${BACK.x + 160} ${BACK.y + 80} L ${BACK.x + 160} ${BACK.y + 420} M ${BACK.x + 60} ${BACK.y + 280} L ${BACK.x + 260} ${BACK.y + 280}`} stroke={palette.ink} strokeWidth={8} />
      <path d={`M 0 0 L ${BACK.x} ${BACK.y} L ${BACK.x} ${HORIZON_Y} L 0 ${REEL_HEIGHT} Z`} fill={alpha(palette.ink, 0.35)} />
      <path d={`M ${REEL_WIDTH} 0 L ${BACK.x + BACK.width} ${BACK.y} L ${BACK.x + BACK.width} ${HORIZON_Y} L ${REEL_WIDTH} ${REEL_HEIGHT} Z`} fill={alpha(palette.ink, 0.35)} />
      {PORTRAITS.map((portrait, i) => (
        <Portrait key={portrait.x} {...portrait} frame={frame} phase={i * 2} frameColor={mix("#8a6a2a", palette.accent, 0.2)} paint={mix(palette.deep, "#4a2a2a", 0.5)} />
      ))}
      <g transform={`rotate(${num(swing)} 540 0)`}>
        <line x1={540} y1={0} x2={540} y2={300} stroke={palette.ink} strokeWidth={6} />
        <path d="M 420 300 Q 540 380 660 300 L 640 330 Q 540 400 440 330 Z" fill={mix("#8a6a2a", palette.accent, 0.2)} stroke={palette.ink} strokeWidth={4} />
        {range(5).map((i) => {
          const x = 440 + i * 50;
          const lit = 0.7 + 0.3 * Math.abs(Math.sin(frame / 6 + i));
          return (
            <g key={i}>
              <rect x={x - 6} y={270} width={12} height={34} fill="#efe4c6" />
              <ellipse cx={x} cy={num(262 - lit * 4)} rx={7} ry={num(10 + lit * 4)} fill={flame} opacity={num(lit, 3)} filter={`url(#${id}-glow)`} />
            </g>
          );
        })}
      </g>
      {CANDLES.map((x, i) => {
        const lit = 0.65 + 0.35 * Math.abs(Math.sin(frame / 5 + i * 1.7));
        return (
          <g key={x}>
            <rect x={x - 26} y={1000} width={52} height={14} rx={4} fill={mix("#8a6a2a", palette.accent, 0.2)} />
            <rect x={x - 8} y={940} width={16} height={60} fill="#efe4c6" />
            <ellipse cx={x} cy={num(928 - lit * 4)} rx={9} ry={num(13 + lit * 5)} fill={flame} opacity={num(lit, 3)} filter={`url(#${id}-glow)`} />
            <circle cx={x} cy={930} r={num(50 * lit)} fill={alpha(flame, 0.12)} />
          </g>
        );
      })}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={mix(palette.deep, "#120a14", 0.4)} />
      {tiles.map(({ row, col }) => {
        if ((row + col) % 2 === 1) return null;
        const t0 = row / 8;
        const t1 = (row + 1) / 8;
        const y0 = HORIZON_Y + t0 * (REEL_HEIGHT - HORIZON_Y);
        const y1 = HORIZON_Y + t1 * (REEL_HEIGHT - HORIZON_Y);
        const xAt = (t: number, c: number) => floorX(t, 0) + ((floorX(t, 1) - floorX(t, 0)) * c) / 8;
        const points = [`${num(xAt(t0, col))},${num(y0)}`, `${num(xAt(t0, col + 1))},${num(y0)}`, `${num(xAt(t1, col + 1))},${num(y1)}`, `${num(xAt(t1, col))},${num(y1)}`];
        return <polygon key={`${row}-${col}`} points={points.join(" ")} fill={alpha(palette.light, 0.18)} />;
      })}
      {wisps.map((wisp, i) => {
        const x = wrap(wisp.phase + frame * wisp.speed, 1600) - 260;
        return <ellipse key={`wisp${i}`} cx={num(x)} cy={num(wisp.y + bob(frame, 90, 30, i * 0.2))} rx={num(wisp.size)} ry={num(wisp.size * 0.35)} fill={alpha("#e6f0ff", 0.14)} filter={`url(#${id}-wisp)`} />;
      })}
    </svg>
  );
}
