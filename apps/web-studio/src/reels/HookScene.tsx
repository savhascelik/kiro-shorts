// `hook` Scenes: title, trigger, matcher when present, action type, and the
// `command` (in <pre>) or `prompt` (in <p>) text (Requirement 7.9).
import { SceneField, SceneShell } from "./SceneShell";
import { BODY, CARD, MONO } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Renders a `hook` Scene. Absent fields are omitted (Requirement 7.11). */
export function HookScene({ scene, frame }: SceneViewProps) {
  const { trigger, matcher, actionType, command, prompt } = scene;
  const hasMeta = trigger !== undefined || matcher !== undefined || actionType !== undefined;
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {hasMeta ? (
        <dl style={CARD}>
          {trigger !== undefined ? <SceneField label="TRIGGER">{trigger}</SceneField> : null}
          {matcher !== undefined ? (
            <SceneField label="MATCHER">
              <code style={{ ...MONO, display: "inline-block" }}>{matcher}</code>
            </SceneField>
          ) : null}
          {actionType !== undefined ? <SceneField label="ACTION">{actionType}</SceneField> : null}
        </dl>
      ) : null}
      {command !== undefined ? <pre style={MONO}>{command}</pre> : null}
      {prompt !== undefined ? <p style={{ ...BODY, fontSize: 40 }}>{prompt}</p> : null}
    </SceneShell>
  );
}
