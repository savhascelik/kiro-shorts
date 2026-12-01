// One arm of a cast member: a thick rounded limb hung from the shoulder and
// raised outward by `raise` degrees, with a hand and an optional held item
// that stays upright whatever the arm's angle.
import type { ReactNode } from "react";
import { num } from "../motion";
export interface ArmProps {
  /** Shoulder position in the character's frame. */
  x: number;
  y: number;
  /** Raise in degrees: 0 hangs down, 90 points out, 180 points up. */
  raise: number;
  /** -1 for the arm on the character's back side, 1 for the front side. */
  side: -1 | 1;
  length: number;
  width: number;
  color: string;
  hand: string;
  handRadius: number;
  children?: ReactNode;
}
export function Arm({ x, y, raise, side, length, width, color, hand, handRadius, children }: ArmProps) {
  const angle = side === -1 ? raise : -raise;
  return (
    <g transform={`translate(${x} ${y}) rotate(${num(angle)})`}>
      <line x1={0} y1={0} x2={0} y2={length} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <g transform={`translate(0 ${length}) rotate(${num(-angle)})`}>
        <circle r={handRadius} fill={hand} />
        {children}
      </g>
    </g>
  );
}
