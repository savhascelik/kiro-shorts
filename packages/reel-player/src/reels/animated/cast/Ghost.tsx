// The Ghost of Commits Past: a translucent sheet with a rippling hem, a
// pale spectral glow and stubby sheet arms. Pale blue accent in every short.
import { range } from "../layout";
import { num } from "../motion";
import { alpha } from "../palette";
import { Arm } from "./Arm";
import type { CharacterProps } from "./character-props";
import { Face } from "./Face";
const SHEET = "#eef2ff";
const HEM_POINTS = 6;
/** The sheet outline: a dome on top and a scalloped hem rippling with the frame. */
function sheetPath(frame: number): string {
  const hem = range(HEM_POINTS + 1).map((i) => {
    const x = 150 - (300 * i) / HEM_POINTS;
    return { x, y: -40 + Math.sin(frame * 0.2 + i * 1.3) * 14 };
  });
  const scallops = hem
    .slice(1)
    .map((point, i) => {
      const prev = hem[i] ?? point;
      const mid = (prev.x + point.x) / 2;
      return `Q ${num(mid)} ${num(Math.max(prev.y, point.y) + 46)} ${num(point.x)} ${num(point.y)}`;
    })
    .join(" ");
  const start = hem[HEM_POINTS] ?? { x: -150, y: -40 };
  const end = hem[0] ?? { x: 150, y: -40 };
  return `M ${num(start.x)} ${num(start.y)} C -164 -300 -132 -566 0 -586 C 132 -566 164 -300 ${num(end.x)} ${num(end.y)} ${scallops} Z`;
}
export function Ghost({ pose, expression, open, talk, accent, glow, frame, uid, held }: CharacterProps) {
  const path = sheetPath(frame);
  return (
    <g data-character="ghost">
      <defs>
        <filter id={`${uid}-aura`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={22} />
        </filter>
      </defs>
      <g transform={`rotate(${num(pose.lean)} 0 -260)`}>
        <path d={path} fill={glow} filter={`url(#${uid}-aura)`} />
        <Arm x={-112} y={-330} raise={pose.armBack} side={-1} length={112} width={54} color={alpha(SHEET, 0.85)} hand={alpha(SHEET, 0.9)} handRadius={26} />
        <path d={path} fill={alpha(SHEET, 0.86)} stroke={alpha(accent, 0.8)} strokeWidth={5} />
        <path d="M -60 -540 Q -96 -480 -92 -380" stroke={alpha("#ffffff", 0.7)} strokeWidth={10} strokeLinecap="round" fill="none" />
        <g transform={`rotate(${num(pose.head)} 0 -430)`}>
          <ellipse cx={-50} cy={-400} rx={15} ry={8} fill={alpha(accent, 0.45)} />
          <ellipse cx={50} cy={-400} rx={15} ry={8} fill={alpha(accent, 0.45)} />
          <g transform="translate(0 -436)">
            <Face expression={expression} open={open} talk={talk} eye="#1b2140" mouth="#1b2140" pupil={null} />
          </g>
        </g>
        <Arm x={112} y={-330} raise={pose.armFront} side={1} length={112} width={54} color={alpha(SHEET, 0.85)} hand={alpha(SHEET, 0.9)} handRadius={26}>
          {held}
        </Arm>
      </g>
    </g>
  );
}
