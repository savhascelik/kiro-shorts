// A transition into the shot: the canvas starts dark and a circle opens
// from the middle of the stage, rimmed by the accent, until the whole shot
// shows. The mask id holds the radius, so identical ids always describe
// identical masks wherever two shorts are on screen.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { svgId } from "../layout";
import { clamp, easeInOut, num } from "../motion";
import type { EffectProps } from "./effect-props";
/** Frames the iris takes to open. */
export const IRIS_FRAMES = 18;
/** Radius that uncovers the whole canvas from the iris centre. */
const OPEN_RADIUS = 1400;
const CENTRE_X = REEL_WIDTH / 2;
const CENTRE_Y = 1000;
export function Iris({ frame, palette }: EffectProps) {
  const open = easeInOut(clamp(frame / IRIS_FRAMES));
  if (open >= 1) return null;
  const radius = Math.round(OPEN_RADIUS * open);
  const id = svgId("fx-iris", palette.persona, String(radius));
  return (
    <g>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={REEL_WIDTH} height={REEL_HEIGHT}>
          <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill="#ffffff" />
          <circle cx={CENTRE_X} cy={CENTRE_Y} r={radius} fill="#000000" />
        </mask>
      </defs>
      <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={palette.ink} mask={`url(#${id})`} />
      <circle cx={CENTRE_X} cy={CENTRE_Y} r={radius} fill="none" stroke={palette.accent} strokeWidth={10} opacity={num(1 - open, 3)} />
    </g>
  );
}
