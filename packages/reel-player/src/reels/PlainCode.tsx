// PlainCode: the Highlighter-failed fallback of a `code` Scene (Requirement 8.7).
// Uncolored monospaced text: the `before` lines while progress < 0.5, then the
// `after` lines. Lines are rendered verbatim, including tabs and the
// Redaction_Mask (Requirement 8.8). Frame-driven only.
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_TOKENS } from "./tokens";
import { CodeCard } from "./CodeCard";
import { transitionProgress } from "./code-frame";
import type { PreparedCodeScene } from "./prepare-code";
import type { CodeLook } from "./scene-view-props";

export interface PlainCodeProps {
  scene: Scene;
  /** Local frame inside the Scene's Sequence. */
  frame: number;
  code: PreparedCodeScene;
  /** Optional card look (window chrome, glow). */
  look?: CodeLook | undefined;
}

/** Renders the current step as plain `<pre>` text with the shared gutter. */
export function PlainCode({ scene, frame, code, look }: PlainCodeProps) {
  const progress = transitionProgress(frame, scene.durationInFrames);
  const showAfter = progress >= 0.5;
  const lines = showAfter ? code.after : code.before;
  return (
    // The gutter snaps with the text so numbers always match the shown lines.
    <CodeCard scene={scene} frame={frame} code={code} look={look} gutterProgress={showAfter ? 1 : 0}>
      <pre
        data-testid="plain-code"
        data-step={showAfter ? "after" : "before"}
        style={{
          margin: 0,
          font: "inherit",
          lineHeight: "inherit",
          whiteSpace: "pre",
          tabSize: "inherit",
          color: REEL_TOKENS.text,
        }}
      >
        {lines.map((line) => line.text).join("\n")}
      </pre>
    </CodeCard>
  );
}
