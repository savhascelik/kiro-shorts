// Activity scene of an episode reel: the tools Kiro used ("name ×N") and up
// to six changed files with their status letter, then "+N more".
// Frame-driven only (reel-rendering.md).
import { CARD, FIELD_VALUE, MONO, MUTED_BODY, REEL_TOKENS, SceneField, SceneShell } from "@kiro-shorts/reel-player";
import type { ActivityEntry } from "./episode-timeline";
/** Most files the scene lists before "+N more". */
export const ACTIVITY_MAX_FILES = 6;
const FILE_ROW = { ...MONO, background: "none", border: "none", padding: 0, display: "flex", gap: 20 } as const;
export function ActivityScene({ entry, frame }: { entry: ActivityEntry; frame: number }) {
  const shown = entry.files.slice(0, ACTIVITY_MAX_FILES);
  const more = entry.files.length - shown.length;
  const tools = entry.tools.map((tool) => `${tool.name} ×${tool.count}`).join(", ");
  return (
    <SceneShell kind="result" frame={frame} label="CHANGES" accent={REEL_TOKENS.focus}>
      <dl style={CARD}>
        <SceneField label="TOOLS">{tools === "" ? "No tools" : tools}</SceneField>
        <SceneField label="FILES">
          {shown.length === 0 ? (
            "No files changed"
          ) : (
            <span style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {shown.map((file) => (
                <span key={`${file.status}:${file.path}`} style={FILE_ROW}>
                  <span style={{ color: REEL_TOKENS.textMuted }}>{file.status}</span>
                  <span style={{ ...FIELD_VALUE, fontSize: 34, minWidth: 0 }}>{file.path}</span>
                </span>
              ))}
              {more > 0 ? <span style={{ ...MUTED_BODY, fontSize: 34 }}>{`+${more} more`}</span> : null}
            </span>
          )}
        </SceneField>
      </dl>
    </SceneShell>
  );
}
