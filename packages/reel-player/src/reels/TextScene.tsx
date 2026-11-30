// `problem` and `result` Scenes: title and text (Requirement 7.4).
import { SceneShell } from "./SceneShell";
import { BODY } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Renders a `problem` or `result` Scene. Absent fields are omitted (Requirement 7.11). */
export function TextScene({ scene, frame }: SceneViewProps) {
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {scene.text !== undefined ? <p style={BODY}>{scene.text}</p> : null}
    </SceneShell>
  );
}
