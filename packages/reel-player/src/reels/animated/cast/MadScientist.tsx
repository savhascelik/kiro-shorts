// The Mad Scientist: a white lab coat, an accent tie, goggles pushed up on
// the forehead and wild white hair that never sits still. Reanimation green
// accent in every short.
import { range } from "../layout";
import { num } from "../motion";
import { alpha, mix } from "../palette";
import { Arm } from "./Arm";
import type { CharacterProps } from "./character-props";
import { Face } from "./Face";
const COAT = "#eef3f0";
const COAT_LINE = "#b6c2bd";
const SKIN = "#f2cfa8";
const HEAD_Y = -480;
/** Points of the hair outline: alternating roots and spikes around the top of the head. */
function hairPoints(frame: number): string {
  return range(17)
    .map((i) => {
      const angle = Math.PI * (0.84 + (i / 16) * 1.32);
      const r = i % 2 === 0 ? 62 : 104 + 12 * Math.sin(frame / 6 + i);
      return `${num(r * Math.cos(angle))},${num(HEAD_Y - 6 + r * Math.sin(angle))}`;
    })
    .join(" ");
}
export function MadScientist({ pose, expression, open, talk, accent, frame, held }: CharacterProps) {
  const glove = mix(accent, "#0a1a0a", 0.55);
  return (
    <g data-character="mad-scientist">
      <rect x={-48} y={-172} width={36} height={160} rx={8} fill="#2a2f3a" />
      <rect x={12} y={-172} width={36} height={160} rx={8} fill="#2a2f3a" />
      <ellipse cx={-34} cy={-10} rx={36} ry={14} fill="#111317" />
      <ellipse cx={34} cy={-10} rx={36} ry={14} fill="#111317" />
      <g transform={`rotate(${num(pose.lean)} 0 -200)`}>
        <Arm x={-80} y={-386} raise={pose.armBack} side={-1} length={172} width={40} color={COAT} hand={glove} handRadius={20} />
        <path d="M -92 -400 L -124 -108 L 124 -108 L 92 -400 Q 0 -432 -92 -400 Z" fill={COAT} stroke={COAT_LINE} strokeWidth={4} />
        <path d="M -40 -412 L -8 -316 M 40 -412 L 8 -316 M 0 -316 L 0 -108" stroke={COAT_LINE} strokeWidth={5} fill="none" />
        <path d="M -10 -408 L 10 -408 L 14 -340 L 0 -318 L -14 -340 Z" fill={accent} />
        <rect x={42} y={-300} width={44} height={38} rx={4} fill="none" stroke={COAT_LINE} strokeWidth={4} />
        <line x1={54} y1={-316} x2={54} y2={-292} stroke={accent} strokeWidth={6} strokeLinecap="round" />
        <line x1={70} y1={-322} x2={70} y2={-292} stroke="#5ad1ff" strokeWidth={6} strokeLinecap="round" />
        <rect x={-18} y={-432} width={36} height={34} fill={SKIN} />
        <g transform={`rotate(${num(pose.head)} 0 ${HEAD_Y})`}>
          <polygon points={hairPoints(frame)} fill="#f4f4ef" stroke="#c9c9c0" strokeWidth={4} strokeLinejoin="round" />
          <circle cx={-70} cy={HEAD_Y + 6} r={15} fill={SKIN} />
          <circle cx={70} cy={HEAD_Y + 6} r={15} fill={SKIN} />
          <circle cx={0} cy={HEAD_Y} r={70} fill={SKIN} />
          <line x1={-72} y1={HEAD_Y - 46} x2={72} y2={HEAD_Y - 46} stroke="#3a3a3a" strokeWidth={9} />
          {[-30, 30].map((x) => (
            <g key={x}>
              <circle cx={x} cy={HEAD_Y - 48} r={24} fill={alpha(accent, 0.6)} stroke="#4a4f55" strokeWidth={7} />
              <circle cx={x - 8} cy={HEAD_Y - 56} r={6} fill={alpha("#ffffff", 0.8)} />
            </g>
          ))}
          <g transform={`translate(0 ${HEAD_Y + 10})`}>
            <Face expression={expression} open={open} talk={talk} eye="#1b1f24" mouth="#6a2a2a" pupil={null} />
          </g>
        </g>
        <Arm x={80} y={-386} raise={pose.armFront} side={1} length={172} width={40} color={COAT} hand={glove} handRadius={20}>
          {held}
        </Arm>
      </g>
    </g>
  );
}
