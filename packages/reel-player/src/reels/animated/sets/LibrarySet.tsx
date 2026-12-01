// The library: tall shelves of seeded book spines, an arched window with a
// moonbeam, books floating and turning in the air and dust drifting up.
// Tinted by the narrator's palette.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { HORIZON_Y, LAYER_STYLE, range, svgId, VIEW_BOX } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "./GlowFilter";
import type { SetProps } from "./set-props";
const SHELF_ROWS = [380, 600, 820, 1040, 1260] as const;
const CASES = [
  { x: 30, width: 330 },
  { x: 720, width: 330 },
] as const;
const SPINES = ["#7a2e3a", "#2e4a7a", "#3a6a3e", "#7a5a2e", "#4a2e6a", "#5a5a5a"] as const;
const FLOATING = [
  { x: 300, y: 300, period: 90 },
  { x: 780, y: 420, period: 110 },
  { x: 540, y: 980, period: 75 },
] as const;
function FloatingBook({ x, y, frame, period, accent, id }: { x: number; y: number; frame: number; period: number; accent: string; id: string }) {
  const lift = bob(frame, period, 24);
  const turn = bob(frame, period * 2, 10);
  const flap = 12 + Math.abs(Math.sin(frame / 7)) * 14;
  return (
    <g transform={`translate(${num(x)} ${num(y + lift)}) rotate(${num(turn)})`}>
      <ellipse cx={0} cy={60} rx={70} ry={12} fill={alpha(accent, 0.25)} filter={`url(#${id}-glow)`} />
      <path d={`M 0 0 L -70 ${num(-flap)} L -70 30 L 0 40 Z`} fill="#f3ead2" stroke="#6a5a3a" strokeWidth={3} />
      <path d={`M 0 0 L 70 ${num(-flap)} L 70 30 L 0 40 Z`} fill="#efe4c6" stroke="#6a5a3a" strokeWidth={3} />
      {range(3).map((i) => (
        <line key={i} x1={-58} y1={num(-flap + 14 + i * 10)} x2={-12} y2={8 + i * 10} stroke={alpha(accent, 0.7)} strokeWidth={3} />
      ))}
    </g>
  );
}
export function LibrarySet({ frame, palette, seed }: SetProps) {
  const id = svgId("library", palette.persona);
  const next = seeded(`${seed}#library`);
  const books = CASES.flatMap((bookcase, c) =>
    SHELF_ROWS.slice(0, -1).flatMap((shelfY, row) => {
      const spines: { key: string; x: number; w: number; h: number; color: string }[] = [];
      let x = bookcase.x + 14;
      while (x < bookcase.x + bookcase.width - 50) {
        const w = between(next, 26, 52);
        const color = SPINES[Math.floor(next() * SPINES.length)] ?? "#5a5a5a";
        spines.push({ key: `${c}-${row}-${spines.length}`, x, w, h: between(next, 130, 190), color: mix(color, palette.accent, 0.15) });
        x += w + 4;
      }
      return spines.map((spine) => ({ ...spine, y: shelfY + 200 }));
    }),
  );
  const dust = range(22).map(() => ({ x: between(next, 380, 700), speed: between(next, 0.4, 1.2), phase: next() }));
  return (
    <svg data-set="library" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.deep} />
          <stop offset="1" stopColor={palette.mid} />
        </linearGradient>
        <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={alpha(palette.accent, 0.4)} />
          <stop offset="1" stopColor={alpha(palette.accent, 0)} />
        </linearGradient>
        <GlowFilter id={`${id}-glow`} blur={10} />
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={`url(#${id}-wall)`} />
      <path d="M 410 900 L 410 330 A 130 130 0 0 1 670 330 L 670 900 Z" fill={mix(palette.light, "#ffffff", 0.15)} opacity={0.55} />
      <path d="M 540 200 L 540 900 M 410 560 L 670 560" stroke={palette.ink} strokeWidth={10} />
      <polygon points="410,900 670,900 900,1300 180,1300" fill={`url(#${id}-beam)`} />
      {CASES.map((bookcase) => (
        <g key={bookcase.x}>
          <rect x={bookcase.x} y={SHELF_ROWS[0] - 40} width={bookcase.width} height={HORIZON_Y - SHELF_ROWS[0] + 40} fill={mix(palette.deep, "#3a2414", 0.5)} />
          {SHELF_ROWS.map((y) => (
            <rect key={y} x={bookcase.x} y={y + 200} width={bookcase.width} height={18} fill={mix("#5a3a20", palette.accent, 0.1)} />
          ))}
        </g>
      ))}
      {books.map((book) => (
        <rect key={book.key} x={num(book.x)} y={num(book.y - book.h)} width={num(book.w)} height={num(book.h)} rx={4} fill={book.color} stroke={alpha(palette.ink, 0.6)} strokeWidth={2} />
      ))}
      {FLOATING.map((book) => (
        <FloatingBook key={book.x} x={book.x} y={book.y} period={book.period} frame={frame} accent={palette.accent} id={id} />
      ))}
      {dust.map((mote, i) => {
        const y = 1250 - wrap(frame * mote.speed + mote.phase * 800, 800);
        return <circle key={i} cx={num(mote.x + Math.sin(frame / 30 + i) * 14)} cy={num(y)} r={3} fill={alpha("#ffffff", 0.45)} />;
      })}
      <rect y={HORIZON_Y} width={REEL_WIDTH} height={REEL_HEIGHT - HORIZON_Y} fill={mix(palette.deep, "#2a160c", 0.4)} />
      {range(10).map((i) => (
        <line key={i} x1={i * 120} y1={HORIZON_Y} x2={i * 120 - 60} y2={REEL_HEIGHT} stroke={alpha(palette.ink, 0.5)} strokeWidth={3} />
      ))}
    </svg>
  );
}
