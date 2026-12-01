// Code beat of a story short: the story's key code scene through the shared
// SceneView, with window chrome and the persona glow. The scene's own
// narration is removed because the composition draws the karaoke caption.
import type { Persona, Scene } from "@kiro-shorts/core-parser";
import { PERSONA_STYLES, SceneView, type PreparedCodeScene } from "@kiro-shorts/reel-player";
export interface CodeBeatProps {
  frame: number;
  scene: Scene;
  /** Prepared code of the scene; null until ready (plain code is shown). */
  code: PreparedCodeScene | null;
  /** Length of the beat: the Magic Move spans the whole beat. */
  durationInFrames: number;
  persona: Persona;
}
export function CodeBeat({ frame, scene, code, durationInFrames, persona }: CodeBeatProps) {
  const { narration: _narration, ...rest } = scene;
  const accent = PERSONA_STYLES[persona].accent;
  return (
    <div data-beat="code">
      <SceneView
        scene={{ ...rest, durationInFrames }}
        frame={frame}
        code={code ?? undefined}
        look={{ accent, windowChrome: true, glow: true }}
      />
    </div>
  );
}
