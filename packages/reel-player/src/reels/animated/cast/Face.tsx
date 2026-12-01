// The face of a cast member, drawn around the face centre: eyes, brows and a
// mouth for each of the 6 EXPRESSIONS. `open` (from blink) shuts the eyes;
// `talk` opens the mouth while the narration plays.
import type { Expression } from "@kiro-shorts/scene-script";
import { num } from "../motion";
export interface FaceProps {
  expression: Expression;
  /** Eye openness in [0, 1]. */
  open: number;
  /** Mouth openness in [0, 1]; 0 shows the expression's mouth. */
  talk: number;
  /** Colour of the eyes and brows. */
  eye: string;
  /** Colour of the mouth. */
  mouth: string;
  /** Pupil colour, or null for solid eyes (glowing eyes in a hood). */
  pupil: string | null;
}
interface Look {
  eye: "round" | "arc" | "half" | "big" | "slit";
  /** Inner and outer end heights of each brow (left brow; the right mirrors it). */
  brow: [number, number] | null;
  mouth: string | null;
}
const LOOKS: Readonly<Record<Expression, Look>> = {
  neutral: { eye: "round", brow: [-34, -34], mouth: "M -18 34 L 18 34" },
  happy: { eye: "arc", brow: [-40, -38], mouth: "M -26 26 Q 0 56 26 26" },
  smug: { eye: "half", brow: [-30, -42], mouth: "M -22 36 Q 6 44 28 24" },
  worried: { eye: "round", brow: [-44, -30], mouth: "M -22 42 Q -11 32 0 38 Q 11 44 22 36" },
  shocked: { eye: "big", brow: [-48, -46], mouth: null },
  spooky: { eye: "slit", brow: [-24, -40], mouth: "M -28 28 L -17 40 L -6 30 L 5 42 L 16 30 L 28 40" },
};
const EYE_X = 26;
function Eye({ x, look, open, eye, pupil }: { x: number; look: Look; open: number; eye: string; pupil: string | null }) {
  switch (look.eye) {
    case "arc":
      return <path d={`M ${x - 13} -4 Q ${x} ${num(-4 - 16 * open)} ${x + 13} -4`} stroke={eye} strokeWidth={6} strokeLinecap="round" fill="none" />;
    case "slit":
      return <ellipse cx={x} cy={-6} rx={15} ry={num(5 * open)} fill={eye} />;
    case "half":
      return (
        <g>
          <ellipse cx={x} cy={-2} rx={12} ry={num(7 * open)} fill={eye} />
          <line x1={x - 14} y1={-6} x2={x + 14} y2={-6} stroke={pupil ?? eye} strokeWidth={4} />
        </g>
      );
    case "round":
    case "big": {
      const r = look.eye === "big" ? 17 : 12;
      return (
        <g>
          <ellipse cx={x} cy={-6} rx={r} ry={num(r * open)} fill={eye} />
          {pupil === null ? null : <ellipse cx={x + 2} cy={-5} rx={r * 0.42} ry={num(r * 0.42 * open)} fill={pupil} />}
        </g>
      );
    }
  }
}
export function Face({ expression, open, talk, eye, mouth, pupil }: FaceProps) {
  const look = LOOKS[expression];
  const speaking = talk > 0.05 || look.mouth === null;
  const mouthHeight = look.mouth === null ? 14 + talk * 6 : 3 + talk * 13;
  return (
    <g data-expression={expression}>
      <Eye x={-EYE_X} look={look} open={open} eye={eye} pupil={pupil} />
      <Eye x={EYE_X} look={look} open={open} eye={eye} pupil={pupil} />
      {look.brow === null ? null : (
        <g stroke={eye} strokeWidth={6} strokeLinecap="round">
          <line x1={-12} y1={look.brow[0]} x2={-40} y2={look.brow[1]} />
          <line x1={12} y1={look.brow[0]} x2={40} y2={look.brow[1]} />
        </g>
      )}
      {speaking ? (
        <ellipse cx={0} cy={36} rx={look.mouth === null ? 13 : 17} ry={num(mouthHeight)} fill={mouth} />
      ) : (
        <path d={look.mouth ?? ""} stroke={mouth} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      )}
    </g>
  );
}
