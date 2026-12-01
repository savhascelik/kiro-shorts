// The bell tower: the belfry of an old stone tower at night, a great bell
// swinging on its beam with its rope, arched openings onto a starry sky
// with a full moon, distant rooftops and drifting clouds. Tinted by the
// narrator's palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
/** Arched openings: left, right. */
const ARCHES = [
  { x: 60, width: 300 },
  { x: 720, width: 300 },
] as const;
const ARCH_TOP = 420;
const ARCH_BOTTOM = 1120;
const PIVOT = { x: 540, y: 300 } as const;
function archPath(x: number, width: number): string {
  const r = width / 2;
  return `M ${x} ${ARCH_BOTTOM} L ${x} ${ARCH_TOP + r} A ${r} ${r} 0 0 1 ${x + width} ${ARCH_TOP + r} L ${x + width} ${ARCH_BOTTOM} Z`;
}
export function BellTowerSet({ frame, palette, seed }: SetProps) {
  const id = svgId("bell-tower", palette.persona);
  const next = seeded(`${seed}#bell-tower`);
  const stars = range(30).map(() => ({ x: between(next, 0, REEL_WIDTH), y: between(next, ARCH_TOP, 900), r: between(next, 1.5, 3.5), phase: next() * 6 }));
  const roofs = range(7).map((i) => ({ x: i * 160 - 20, h: between(next, 60, 160) }));
  const stone = mix(palette.mid, "#4a4650", 0.4);
  const bronze = mix("#b8862e", palette.accent, 0.2);
  const swing = Math.sin((frame / 70) * 2 * Math.PI) * 14;
  const moon = mix("#fff6e0", palette.accent, 0.15);
  const ring = wrap(frame, 70);
  return (
    <svg data-set="bell-tower" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="1" stopColor={palette.light} />
        </linearGradient>
        <clipPath id={`${id}-arches`}>
          {ARCHES.map((arch) => (
            <path key={arch.x} d={archPath(arch.x, arch.width)} />
          ))}
        </clipPath>
        <GlowFilter id={`${id}-glow`} blur={12} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={stone} />
      <g clipPath={`url(#${id}-arches)`}>
        <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-sky)`} />
        {stars.map((star, i) => (
          <circle key={i} cx={num(star.x)} cy={num(star.y)} r={num(star.r)} fill="#ffffff" opacity={num(0.3 + 0.7 * Math.abs(Math.sin(frame / 20 + star.phase)), 3)} />
        ))}
        <circle cx={870} cy={num(640 + bob(frame, 500, 8))} r={90} fill={moon} filter={`url(#${id}-glow)`} />
        {range(2).map((i) => (
          <ellipse key={`cloud${i}`} cx={num(wrap(frame * (0.9 + i * 0.4) + i * 600, 1400) - 160)} cy={560 + i * 220} rx={170} ry={36} fill={alpha(palette.deep, 0.75)} />
        ))}
        {roofs.map((roof) => (
          <path key={roof.x} d={`M ${roof.x} ${ARCH_BOTTOM} L ${roof.x} ${num(ARCH_BOTTOM - roof.h)} L ${roof.x + 80} ${num(ARCH_BOTTOM - roof.h - 60)} L ${roof.x + 160} ${num(ARCH_BOTTOM - roof.h)} L ${roof.x + 160} ${ARCH_BOTTOM} Z`} fill={palette.ink} />
        ))}
      </g>
      {ARCHES.map((arch) => (
        <path key={arch.x} d={archPath(arch.x, arch.width)} fill="none" stroke={mix(stone, "#000000", 0.4)} strokeWidth={18} />
      ))}
      {range(9).map((row) => (
        <line key={row} x1={0} y1={160 + row * 130} x2={REEL_WIDTH} y2={160 + row * 130} stroke={alpha(palette.ink, 0.25)} strokeWidth={4} />
      ))}
      <rect x={0} y={PIVOT.y - 40} width={REEL_WIDTH} height={50} fill={mix("#3a2414", palette.accent, 0.1)} stroke={palette.ink} strokeWidth={4} />
      <circle cx={PIVOT.x} cy={PIVOT.y} r={num(120 + ring * 4)} fill="none" stroke={alpha(palette.accent, 0.5)} strokeWidth={6} opacity={num(Math.max(0, 1 - ring / 30), 3)} />
      <g transform={`rotate(${num(swing)} ${PIVOT.x} ${PIVOT.y})`}>
        <rect x={PIVOT.x - 30} y={PIVOT.y} width={60} height={40} fill={palette.ink} />
        <path d={`M ${PIVOT.x - 70} ${PIVOT.y + 40} Q ${PIVOT.x - 90} ${PIVOT.y + 220} ${PIVOT.x - 170} ${PIVOT.y + 330} L ${PIVOT.x + 170} ${PIVOT.y + 330} Q ${PIVOT.x + 90} ${PIVOT.y + 220} ${PIVOT.x + 70} ${PIVOT.y + 40} Z`} fill={bronze} stroke={mix(bronze, "#000000", 0.5)} strokeWidth={6} />
        <path d={`M ${PIVOT.x - 40} ${PIVOT.y + 60} Q ${PIVOT.x - 60} ${PIVOT.y + 220} ${PIVOT.x - 120} ${PIVOT.y + 310}`} stroke={alpha("#ffffff", 0.3)} strokeWidth={12} fill="none" />
        <rect x={PIVOT.x - 176} y={PIVOT.y + 320} width={352} height={22} rx={10} fill={mix(bronze, "#000000", 0.25)} />
        <circle cx={num(PIVOT.x - swing * 3)} cy={PIVOT.y + 340} r={26} fill={mix(bronze, "#000000", 0.45)} />
        <path d={`M ${PIVOT.x + 120} ${PIVOT.y + 330} Q ${PIVOT.x + 150} ${PIVOT.y + 600} ${PIVOT.x + 130} ${HORIZON_Y - 60}`} stroke="#c8a870" strokeWidth={10} fill="none" />
      </g>
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={mix(palette.deep, "#2a1a10", 0.4)} />
      {range(10).map((i) => (
        <line key={`plank${i}`} x1={i * 120} y1={HORIZON_Y} x2={i * 120 - 40} y2={REEL_HEIGHT} stroke={alpha(palette.ink, 0.5)} strokeWidth={3} />
      ))}
    </svg>
  );
}
