// Code_Transition: frame-driven Magic Move between the `before` and `after`
// CodeSteps of a `code` Scene (Requirements 8.1–8.3, 8.8). Tokens were keyed
// with `@shikijs/magic-move` before playback (prepare-code.ts); this view only
// maps the local frame to a progress and positions each segment on the
// `ch` / `em` grid. No timers, CSS transitions, time, or randomness.
import type { Scene } from "@kiro-shorts/core-parser";
import { CODE_LINE_HEIGHT } from "./constants";
import { CodeCard } from "./CodeCard";
import { tokenFrameStates, transitionProgress } from "./code-frame";
import type { PreparedCodeScene } from "./prepare-code";
import type { CodeLook } from "./scene-view-props";

export interface CodeTransitionProps {
  scene: Scene;
  /** Local frame inside the Scene's Sequence. */
  frame: number;
  code: PreparedCodeScene;
  /** Optional card look (window chrome, glow). */
  look?: CodeLook | undefined;
}

/** Renders the tokenized transition; holds `after` through the final third. */
export function CodeTransition({ scene, frame, code, look }: CodeTransitionProps) {
  const progress = transitionProgress(frame, scene.durationInFrames);
  const states = tokenFrameStates(code.from, code.to, progress);
  return (
    <CodeCard scene={scene} frame={frame} code={code} look={look} gutterProgress={progress}>
      <div data-testid="code-transition" data-progress={progress}>
        {states.map((state) =>
          // Invisible segments are skipped so the DOM text matches what is shown.
          state.opacity > 0 ? (
            <span
              key={state.key}
              data-segment-key={state.key}
              style={{
                position: "absolute",
                left: `${state.column}ch`,
                top: `${state.line * CODE_LINE_HEIGHT}em`,
                width: `${state.width}ch`,
                opacity: state.opacity,
                color: state.color,
              }}
            >
              {state.text}
            </span>
          ) : null,
        )}
      </div>
    </CodeCard>
  );
}
