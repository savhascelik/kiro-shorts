// The code window: the story's real, redacted code scene drawn by the shared
// SceneView (window chrome, accent glow, Magic Move over the rest of the
// beat) inside a glowing frame on the set. The scene's own narration is
// dropped because the composition draws the karaoke caption. Nothing is
// drawn when the short has no code scene.
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_HEIGHT, REEL_WIDTH } from "../../constants";
import type { PreparedCodeScene } from "../../prepare-code";
import { SceneView } from "../../SceneView";
import { REEL_TOKENS } from "../../tokens";
import { clamp, easeOutBack, num } from "../motion";
import type { Palette } from "../palette";
/** Scale of the scene inside the window. */
export const CODE_WINDOW_SCALE = 0.76;
/** Height of the window on the canvas, in px. */
export const CODE_WINDOW_HEIGHT = 1240;
export interface CodeWindowPropProps {
  scene: Scene | null;
  /** Prepared code of `scene`; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
  /** Frame local to the prop cue. */
  frame: number;
  /** Frames from the cue to the end of the beat: the Magic Move spans them. */
  durationInFrames: number;
  palette: Palette;
  /** Top of the window on the canvas, in px. */
  top: number;
}
export function CodeWindowProp({ scene, code, frame, durationInFrames, palette, top }: CodeWindowPropProps) {
  if (scene === null) return null;
  const { narration: _narration, ...rest } = scene;
  const width = REEL_WIDTH * CODE_WINDOW_SCALE;
  const enter = easeOutBack(clamp(frame / 12));
  return (
    <div
      data-prop="code-window"
      style={{
        position: "absolute",
        left: (REEL_WIDTH - width) / 2,
        top,
        width,
        height: CODE_WINDOW_HEIGHT,
        overflow: "hidden",
        borderRadius: 32,
        background: REEL_TOKENS.bg,
        boxShadow: `0 0 0 5px ${palette.accent}, 0 0 90px ${palette.glow}, 0 30px 80px rgba(0, 0, 0, 0.6)`,
        opacity: num(clamp(frame / 6), 3),
        transform: `translateY(${num((1 - clamp(frame / 12)) * 60)}px) scale(${num(0.85 + 0.15 * enter, 4)})`,
        transformOrigin: "50% 50%",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: (CODE_WINDOW_HEIGHT - REEL_HEIGHT * CODE_WINDOW_SCALE) / 2,
          width: REEL_WIDTH,
          height: REEL_HEIGHT,
          transform: `scale(${CODE_WINDOW_SCALE})`,
          transformOrigin: "0 0",
        }}
      >
        <SceneView
          scene={{ ...rest, durationInFrames: Math.max(1, durationInFrames) }}
          frame={frame}
          code={code ?? undefined}
          look={{ accent: palette.accent, windowChrome: true, glow: true }}
        />
      </div>
    </div>
  );
}
