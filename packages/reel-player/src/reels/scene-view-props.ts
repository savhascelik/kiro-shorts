// Shared props of every Scene_View (DD5): the Scene and the local frame.
// Scene views are plain React components, so tests render them without a
// Player or frame context by passing `frame` directly.
import type { Persona, Scene } from "@kiro-shorts/core-parser";
import type { PreparedCodeScene } from "./prepare-code";

/** Props of every Scene_View and of the `SceneView` dispatcher. */
export interface SceneViewProps {
  /** The (already redacted) Scene to render. */
  scene: Scene;
  /** Local frame inside the Scene's Sequence, starting at 0. */
  frame: number;
  /**
   * Prepared code for `code` Scenes (from `prepareReelCode`). Non-code views
   * ignore it. When a `code` Scene has none, `SceneView` renders plain code.
   */
  code?: PreparedCodeScene | undefined;
  /** Narrator Persona of the Reel; styles the caption (narrated Reels only). */
  persona?: Persona | undefined;
}
