// A transition into the shot: the whole canvas starts white with a touch of
// the accent and fades out fast, like a camera flash.
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import { clamp, num } from "../motion";
import { mix } from "../palette";
import type { EffectProps } from "./effect-props";
/** Frames the flash takes to fade out. */
export const FLASH_FRAMES = 12;
export function Flash({ frame, palette }: EffectProps) {
  const fade = 1 - clamp(frame / FLASH_FRAMES);
  if (fade <= 0) return null;
  return <rect width={REEL_WIDTH} height={REEL_HEIGHT} fill={mix("#ffffff", palette.accent, 0.2)} opacity={num(fade * fade, 3)} />;
}
