// Lightning strikes every 50 frames: a jagged bolt with a new seeded shape
// for each strike and a white flash over the whole canvas that fades fast.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { range, svgId } from "../layout";
import { num, wrap } from "../motion";
import { between, seeded } from "../rng";
import { GlowFilter } from "../sets/GlowFilter";
import type { EffectProps } from "./effect-props";
const PERIOD = 50;
const FLASH_FRAMES = 8;
const SEGMENTS = 9;
export function Lightning({ frame, palette, seed }: EffectProps) {
  const id = svgId("fx-lightning", palette.persona);
  const age = wrap(frame, PERIOD);
  const strike = Math.floor(frame / PERIOD);
  const next = seeded(`${seed}#strike${strike}`);
  let x = between(next, 260, 820);
  const points = range(SEGMENTS + 1).map((i) => {
    if (i > 0) x += between(next, -70, 70);
    return `${num(x)},${Math.round((i * 1100) / SEGMENTS)}`;
  });
  const visible = age < FLASH_FRAMES;
  const fade = 1 - age / FLASH_FRAMES;
  return (
    <g>
      <defs>
        <GlowFilter id={id} blur={14} />
      </defs>
      {visible ? (
        <>
          <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill="#ffffff" opacity={num(0.45 * fade, 3)} />
          <polyline points={points.join(" ")} fill="none" stroke={palette.accent} strokeWidth={22} strokeLinejoin="round" opacity={num(fade, 3)} filter={`url(#${id})`} />
          <polyline points={points.join(" ")} fill="none" stroke="#ffffff" strokeWidth={8} strokeLinejoin="round" opacity={num(fade, 3)} />
        </>
      ) : null}
    </g>
  );
}
