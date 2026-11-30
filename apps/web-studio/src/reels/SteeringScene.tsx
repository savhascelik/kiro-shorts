// `steering` Scenes: title, summary, inclusion mode, and `fileMatchPattern`
// when present (Requirement 7.7).
import { SceneField, SceneShell } from "./SceneShell";
import { CARD, MONO, MUTED_BODY } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Renders a `steering` Scene. Absent fields are omitted (Requirement 7.11). */
export function SteeringScene({ scene, frame }: SceneViewProps) {
  const hasMeta = scene.inclusion !== undefined || scene.fileMatchPattern !== undefined;
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {scene.summary !== undefined ? <p style={MUTED_BODY}>{scene.summary}</p> : null}
      {hasMeta ? (
        <dl style={CARD}>
          {scene.inclusion !== undefined ? (
            <SceneField label="INCLUSION">{scene.inclusion}</SceneField>
          ) : null}
          {scene.fileMatchPattern !== undefined ? (
            <SceneField label="FILE MATCH">
              <code style={{ ...MONO, display: "inline-block" }}>{scene.fileMatchPattern}</code>
            </SceneField>
          ) : null}
        </dl>
      ) : null}
    </SceneShell>
  );
}
