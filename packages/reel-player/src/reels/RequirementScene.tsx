// `requirement` Scenes: title and one list item per criterion (Requirement 7.5).
import { REEL_TOKENS } from "./tokens";
import { SceneShell } from "./SceneShell";
import { BODY, CARD, KIND_ACCENT } from "./scene-styles";
import type { SceneViewProps } from "./scene-view-props";

/** Renders a `requirement` Scene. Absent fields are omitted (Requirement 7.11). */
export function RequirementScene({ scene, frame }: SceneViewProps) {
  const criteria = scene.criteria;
  const accent = KIND_ACCENT.requirement;
  return (
    <SceneShell kind={scene.kind} frame={frame} title={scene.title}>
      {criteria !== undefined && criteria.length > 0 ? (
        <ul style={{ ...CARD, listStyle: "none" }}>
          {criteria.map((criterion, i) => (
            <li
              key={i}
              style={{ ...BODY, fontSize: 40, display: "flex", gap: 24, alignItems: "baseline" }}
            >
              <span
                aria-hidden="true"
                style={{
                  flex: "0 0 auto",
                  width: 18,
                  height: 18,
                  borderRadius: REEL_TOKENS.radiusSm,
                  background: accent,
                  transform: "translateY(-4px)",
                }}
              />
              <span style={{ minWidth: 0 }}>{criterion}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </SceneShell>
  );
}
