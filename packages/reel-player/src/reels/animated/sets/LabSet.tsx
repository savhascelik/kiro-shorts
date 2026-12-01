// The lab: tiled walls, a swinging lamp, shelves of bubbling flasks and a
// humming coil. Tinted by the narrator's palette; bubbles, the lamp and the
// coil's arcs move with the frame.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const SHELVES = [560, 860] as const;
const FLASK_HUES = ["#8cff66", "#5ad1ff", "#ff6bd6", "#ffd85a"] as const;
function Flask({ x, y, size, liquid, frame, phase }: { x: number; y: number; size: number; liquid: string; frame: number; phase: number }) {
  const r = size;
  const neck = size * 0.32;
  const top = y - r * 2.8;
  const chord = y - r * 1.95;
  return (
    <g>
      <path
        d={`M ${num(x - neck)} ${num(top)} L ${num(x - neck)} ${num(chord)} A ${num(r)} ${num(r)} 0 1 0 ${num(x + neck)} ${num(chord)} L ${num(x + neck)} ${num(top)} Z`}
        fill={alpha("#dff6ff", 0.12)}
        stroke={alpha("#dff6ff", 0.55)}
        strokeWidth={4}
      />
      <circle cx={num(x)} cy={num(y - r)} r={num(r * 0.8)} fill={alpha(liquid, 0.75)} />
      {range(3).map((i) => {
        const rise = wrap(frame * (1.2 + i * 0.4) + phase * 40 + i * 17, r * 2);
        return (
          <circle
            key={i}
            cx={num(x + Math.sin(frame / 9 + i + phase) * neck * 0.5)}
            cy={num(y - r * 0.8 - rise)}
            r={3 + i}
            fill={alpha("#ffffff", Math.max(0, 0.7 - rise / (r * 3)))}
          />
        );
      })}
    </g>
  );
}
export function LabSet({ frame, palette, seed }: SetProps) {
  const id = svgId("lab", palette.persona);
  const next = seeded(`${seed}#lab`);
  const flasks = SHELVES.flatMap((shelfY, row) =>
    range(6).map((i) => ({
      key: `${row}-${i}`,
      x: (i < 3 ? 80 : 760) + (i % 3) * 100 + between(next, -10, 10),
      y: shelfY,
      size: between(next, 26, 40),
      liquid: FLASK_HUES[Math.floor(next() * FLASK_HUES.length)] ?? palette.accent,
      phase: next(),
    })),
  );
  const swing = bob(frame, 140, 4);
  const arc = wrap(frame, 24) < 3;
  return (
    <svg data-set="lab" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="0.7" stopColor={palette.mid} />
          <stop offset="1" stopColor={palette.backdrop} />
        </linearGradient>
        <radialGradient id={`${id}-lamp`} cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor={alpha(palette.accent, 0.35)} />
          <stop offset="1" stopColor={alpha(palette.accent, 0)} />
        </radialGradient>
        <GlowFilter id={`${id}-glow`} blur={10} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-wall)`} />
      {range(9).map((i) => (
        <line key={`v${i}`} x1={i * 135} y1={0} x2={i * 135} y2={HORIZON_Y} stroke={alpha(palette.light, 0.12)} strokeWidth={2} />
      ))}
      {range(10).map((i) => (
        <line key={`h${i}`} x1={0} y1={i * 135} x2={REEL_WIDTH} y2={i * 135} stroke={alpha(palette.light, 0.1)} strokeWidth={2} />
      ))}
      <g transform={`rotate(${num(swing)} 540 0)`}>
        <polygon points="540,120 140,1300 940,1300" fill={`url(#${id}-lamp)`} />
        <line x1={540} y1={0} x2={540} y2={100} stroke={palette.ink} strokeWidth={6} />
        <path d="M 490 140 Q 540 80 590 140 Z" fill={palette.light} stroke={palette.ink} strokeWidth={4} />
        <circle cx={540} cy={142} r={16} fill={palette.accent} filter={`url(#${id}-glow)`} />
      </g>
      {SHELVES.map((y) => (
        <g key={y}>
          <rect x={50} y={y} width={330} height={16} rx={4} fill={palette.light} />
          <rect x={700} y={y} width={330} height={16} rx={4} fill={palette.light} />
        </g>
      ))}
      {flasks.map((flask) => (
        <Flask key={flask.key} x={flask.x} y={flask.y} size={flask.size} liquid={flask.liquid} frame={frame} phase={flask.phase} />
      ))}
      <g>
        <rect x={960} y={980} width={40} height={320} fill={palette.light} />
        {range(8).map((i) => (
          <ellipse key={i} cx={980} cy={1000 + i * 36} rx={38} ry={10} fill="none" stroke={palette.accent} strokeWidth={5} />
        ))}
        <circle cx={980} cy={960} r={34} fill={palette.mid} stroke={palette.accent} strokeWidth={5} filter={`url(#${id}-glow)`} />
        {arc ? (
          <polyline
            points={`980,960 ${num(930 - wrap(frame, 7) * 6)},900 ${num(950 + wrap(frame, 5) * 5)},850 900,800`}
            fill="none"
            stroke={palette.text}
            strokeWidth={5}
            filter={`url(#${id}-glow)`}
          />
        ) : null}
      </g>
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={palette.deep} />
      {range(12).map((i) => (
        <line
          key={`f${i}`}
          x1={540 + (i - 5.5) * 120}
          y1={HORIZON_Y}
          x2={540 + (i - 5.5) * 360}
          y2={REEL_HEIGHT}
          stroke={alpha(palette.light, 0.18)}
          strokeWidth={3}
        />
      ))}
      <rect y={HORIZON_Y - 6} width={REEL_WIDTH} height={12} fill={mix(palette.light, palette.accent, 0.2)} />
    </svg>
  );
}
