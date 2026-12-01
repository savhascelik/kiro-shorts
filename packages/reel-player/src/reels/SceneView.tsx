// Dispatches one Scene to its Scene_View by `scene.kind` and overlays the
// narration caption when the Scene has one (Requirements 7.4–7.11).
// `frame` is the local frame inside the Scene's Sequence (DD5).
import { useMemo } from "react";
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_TOKENS } from "./tokens";
import { AgentScene } from "./AgentScene";
import { Caption } from "./Caption";
import { CodeTransition } from "./CodeTransition";
import { HookScene } from "./HookScene";
import { PlainCode } from "./PlainCode";
import { preparePlainCodeScene } from "./prepare-code";
import { RequirementScene } from "./RequirementScene";
import { SteeringScene } from "./SteeringScene";
import { TaskProgressScene } from "./TaskProgressScene";
import { TextScene } from "./TextScene";
import type { SceneViewProps } from "./scene-view-props";

/**
 * `code` Scenes (Requirement 8): Code_Transition for tokenized code and
 * PlainCode for the Highlighter-failed fallback. Without prepared code, the
 * Scene's own CodeSteps are shown as plain text.
 */
function CodeScene({ scene, frame, code, look }: SceneViewProps) {
  const fallback = useMemo(
    () => (code === undefined ? preparePlainCodeScene(scene) : undefined),
    [scene, code],
  );
  const prepared = code ?? fallback;
  if (prepared === undefined) return null;
  return prepared.kind === "tokens" ? (
    <CodeTransition scene={scene} frame={frame} code={prepared} look={look} />
  ) : (
    <PlainCode scene={scene} frame={frame} code={prepared} look={look} />
  );
}

function assertNever(kind: never): never {
  throw new Error(`Unknown scene kind: ${String(kind)}`);
}

/** Renders the Scene_View for `props.scene.kind`. */
function renderKind(props: SceneViewProps) {
  const kind: Scene["kind"] = props.scene.kind;
  switch (kind) {
    case "problem":
    case "result":
      return <TextScene {...props} />;
    case "requirement":
      return <RequirementScene {...props} />;
    case "task-progress":
      return <TaskProgressScene {...props} />;
    case "steering":
      return <SteeringScene {...props} />;
    case "agent":
      return <AgentScene {...props} />;
    case "hook":
      return <HookScene {...props} />;
    case "code":
      return <CodeScene {...props} />;
    default:
      return assertNever(kind);
  }
}

/** One Scene with its optional narration caption, filling the composition. */
export function SceneView(props: SceneViewProps) {
  const { scene, frame, persona } = props;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: REEL_TOKENS.bg,
        color: REEL_TOKENS.text,
        fontFamily: REEL_TOKENS.fontUi,
      }}
    >
      {renderKind(props)}
      {scene.narration !== undefined ? (
        <Caption text={scene.narration} frame={frame} persona={persona} />
      ) : null}
    </div>
  );
}
