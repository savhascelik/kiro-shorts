// The server room: racks of humming units with seeded blinking LEDs,
// cable runs overhead, ceiling light strips and a glowing floor grid.
// Tinted by the narrator's palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const RACKS = [
  { x: 30, width: 210 },
  { x: 260, width: 170 },
  { x: 650, width: 170 },
  { x: 840, width: 210 },
] as const;
const RACK_TOP = 360;
const UNIT_H = 52;
const UNITS = Math.floor((HORIZON_Y - RACK_TOP - 20) / UNIT_H);
const LED_COLORS = ["#ffb347", "#ff5f57"] as const;
export function ServerRoomSet({ frame, palette, seed }: SetProps) {
  const id = svgId("server-room", palette.persona);
  const next = seeded(`${seed}#server-room`);
  const leds = RACKS.flatMap((rack, r) =>
    range(UNITS).flatMap((unit) =>
      range(3).map((i) => ({
        key: `${r}-${unit}-${i}`,
        x: rack.x + rack.width - 26 - i * 22,
        y: RACK_TOP + 20 + unit * UNIT_H + UNIT_H / 2,
        period: Math.round(between(next, 8, 44)),
        phase: Math.floor(next() * 44),
        color: next() < 0.8 ? palette.accent : (LED_COLORS[Math.floor(next() * 2)] ?? palette.accent),
      })),
    ),
  );
  const sweep = wrap(frame * 6, REEL_WIDTH + 400) - 200;
  return (
    <svg data-set="server-room" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="1" stopColor={palette.backdrop} />
        </linearGradient>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={alpha(palette.accent, 0.28)} />
          <stop offset="1" stopColor={alpha(palette.accent, 0)} />
        </linearGradient>
        <GlowFilter id={`${id}-glow`} blur={6} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-wall)`} />
      {range(3).map((i) => (
        <rect key={`l${i}`} x={120 + i * 320} y={60} width={200} height={14} rx={7} fill={mix(palette.accent, "#ffffff", 0.6)} filter={`url(#${id}-glow)`} />
      ))}
      {range(4).map((i) => (
        <path
          key={`c${i}`}
          d={`M 0 ${200 + i * 26} C 300 ${300 + i * 30} 780 ${120 + i * 20} 1080 ${240 + i * 24}`}
          stroke={mix(palette.deep, palette.accent, 0.1 + i * 0.08)}
          strokeWidth={14}
          fill="none"
        />
      ))}
      {RACKS.map((rack) => (
        <g key={rack.x}>
          <rect x={rack.x} y={RACK_TOP} width={rack.width} height={HORIZON_Y - RACK_TOP} rx={8} fill={mix(palette.deep, "#1a1e24", 0.6)} stroke={palette.light} strokeWidth={4} />
          {range(UNITS).map((unit) => (
            <rect
              key={unit}
              x={rack.x + 12}
              y={RACK_TOP + 20 + unit * UNIT_H}
              width={rack.width - 24}
              height={UNIT_H - 8}
              rx={4}
              fill={mix(palette.deep, "#2a3038", 0.6)}
              stroke={alpha(palette.ink, 0.8)}
              strokeWidth={2}
            />
          ))}
        </g>
      ))}
      {leds.map((led) => {
        const on = wrap(frame + led.phase, led.period) < led.period * 0.55;
        return <circle key={led.key} cx={led.x} cy={led.y} r={6} fill={on ? led.color : alpha(led.color, 0.15)} />;
      })}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={palette.deep} />
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={`url(#${id}-floor)`} />
      {range(13).map((i) => (
        <line key={`g${i}`} x1={540 + (i - 6) * 90} y1={HORIZON_Y} x2={540 + (i - 6) * 300} y2={REEL_HEIGHT} stroke={alpha(palette.accent, 0.3)} strokeWidth={3} />
      ))}
      {range(7).map((i) => (
        <line key={`r${i}`} x1={0} y1={HORIZON_Y + i * i * 14} x2={REEL_WIDTH} y2={HORIZON_Y + i * i * 14} stroke={alpha(palette.accent, 0.25)} strokeWidth={3} />
      ))}
      <rect x={num(sweep)} y={HORIZON_Y} width={160} height={REEL_HEIGHT - HORIZON_Y} fill={alpha(palette.accent, 0.08)} />
    </svg>
  );
}
