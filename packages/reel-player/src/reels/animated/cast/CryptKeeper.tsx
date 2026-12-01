// The Crypt Keeper: a hooded figure in a tattered robe with glowing eyes in
// the dark of the hood and a lantern swinging from the back hand. Pumpkin
// orange accent in every short.
import { num } from "../motion";
import { alpha, mix } from "../palette";
import { GlowFilter } from "../sets/GlowFilter";
import { Arm } from "./Arm";
import type { CharacterProps } from "./character-props";
import { Face } from "./Face";
const ROBE_PATH =
  "M -86 -392 Q -122 -200 -150 0 L -112 -16 L -78 0 L -40 -18 L 0 0 L 40 -18 L 78 0 L 112 -16 L 150 0 Q 122 -200 86 -392 Z";
const HOOD_PATH = "M -122 -366 Q -146 -566 0 -604 Q 146 -566 122 -366 Q 0 -330 -122 -366 Z";
const BONE = "#dccfb4";
function Lantern({ accent, frame, uid }: { accent: string; frame: number; uid: string }) {
  const flicker = 0.82 + 0.12 * Math.sin(frame * 0.9) + 0.06 * Math.sin(frame * 2.3);
  const swing = Math.sin(frame / 14) * 8;
  return (
    <g data-held="lantern" transform={`rotate(${num(swing)})`}>
      <circle cx={0} cy={60} r={num(70 * flicker)} fill={alpha(accent, 0.22)} />
      <line x1={0} y1={0} x2={0} y2={22} stroke="#2a2420" strokeWidth={5} />
      <path d="M -24 22 L 24 22 L 30 92 L -30 92 Z" fill={alpha(accent, 0.35)} stroke="#2a2420" strokeWidth={6} />
      <circle cx={0} cy={58} r={num(15 * flicker)} fill={mix(accent, "#fff3c0", 0.4)} filter={`url(#${uid}-glow)`} />
      <rect x={-34} y={88} width={68} height={10} rx={3} fill="#2a2420" />
    </g>
  );
}
export function CryptKeeper({ pose, expression, open, talk, accent, frame, uid, held }: CharacterProps) {
  const robe = mix("#2a1d2a", accent, 0.07);
  const sleeve = mix(robe, "#000000", 0.25);
  return (
    <g data-character="crypt-keeper">
      <defs>
        <GlowFilter id={`${uid}-glow`} blur={9} />
      </defs>
      <g transform={`rotate(${num(pose.lean)} 0 -200)`}>
        <Arm x={-72} y={-366} raise={pose.armBack} side={-1} length={168} width={48} color={sleeve} hand={BONE} handRadius={19}>
          <Lantern accent={accent} frame={frame} uid={uid} />
        </Arm>
        <path d={ROBE_PATH} fill={robe} stroke={alpha(accent, 0.3)} strokeWidth={4} />
        <path d="M -104 -228 Q 0 -196 104 -228" stroke={alpha(accent, 0.75)} strokeWidth={9} fill="none" />
        <path d="M 30 -212 L 40 -130 M 46 -214 L 62 -140" stroke={alpha(accent, 0.75)} strokeWidth={6} />
        <g transform={`rotate(${num(pose.head)} 0 -440)`}>
          <path d={HOOD_PATH} fill={robe} stroke={alpha(accent, 0.4)} strokeWidth={4} />
          <ellipse cx={0} cy={-464} rx={72} ry={86} fill="#07040a" />
          <g transform="translate(0 -470)" filter={`url(#${uid}-glow)`}>
            <Face expression={expression} open={open} talk={talk} eye={accent} mouth={BONE} pupil={null} />
          </g>
        </g>
        <Arm x={72} y={-366} raise={pose.armFront} side={1} length={168} width={48} color={sleeve} hand={BONE} handRadius={19}>
          {held}
        </Arm>
      </g>
    </g>
  );
}
