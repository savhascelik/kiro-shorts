// `task-progress` Scenes: `<c> / <t> tasks` text and a progress bar with the
// same values (Requirement 7.6). With zero total tasks the fill width is 0.
import { THEME } from "../theme/tokens";
import { SceneShell } from "./SceneShell";
import { CARD, KIND_ACCENT, WRAP } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Fill fraction in [0, 1]; 0 when `total` is not positive. */
export function progressFraction(completed: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, completed / total));
}

/** Renders a `task-progress` Scene. Absent fields are omitted (Requirement 7.11). */
export function TaskProgressScene({ scene, frame }: SceneViewProps) {
  const c = scene.completedTasks;
  const t = scene.totalTasks;
  const accent = KIND_ACCENT["task-progress"];
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {c !== undefined && t !== undefined ? (
        <div style={{ ...CARD, gap: 36 }}>
          <p
            style={{
              ...WRAP,
              margin: 0,
              fontSize: 96,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: "-0.02em",
              color: THEME.text,
            }}
          >{`${c} / ${t} tasks`}</p>
          <div
            role="progressbar"
            aria-label="Tasks completed"
            aria-valuenow={c}
            aria-valuemin={0}
            aria-valuemax={t}
            style={{
              height: 36,
              borderRadius: THEME.radiusPill,
              background: THEME.surfaceRaised,
              border: `2px solid ${THEME.border}`,
              overflow: "hidden",
            }}
          >
            <div
              data-testid="progress-fill"
              style={{
                width: `${progressFraction(c, t) * 100}%`,
                height: "100%",
                borderRadius: THEME.radiusPill,
                background: `linear-gradient(90deg, ${accent}, ${THEME.focus})`,
              }}
            />
          </div>
        </div>
      ) : null}
    </SceneShell>
  );
}
