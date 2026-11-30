// `agent` Scenes: title and summary (Requirement 7.8).
import { SceneShell } from "./SceneShell";
import { MUTED_BODY } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Renders an `agent` Scene. Absent fields are omitted (Requirement 7.11). */
export function AgentScene({ scene, frame }: SceneViewProps) {
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {scene.summary !== undefined ? <p style={MUTED_BODY}>{scene.summary}</p> : null}
    </SceneShell>
  );
}
