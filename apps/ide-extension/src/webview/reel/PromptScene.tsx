// Prompt scene of an episode reel: the folder name and the redacted prompt,
// cut at 400 characters. Frame-driven only (reel-rendering.md).
import { BODY, MONO, MUTED_BODY, REEL_TOKENS, SceneShell } from "@kiro-shorts/reel-player";
import type { PromptEntry } from "./episode-timeline";
/** Longest prompt text the scene shows, in UTF-16 code units. */
export const PROMPT_SCENE_MAX = 400;
export function cutPrompt(prompt: string): string {
  const text = prompt.trim();
  return text.length > PROMPT_SCENE_MAX ? `${text.slice(0, PROMPT_SCENE_MAX - 1)}…` : text;
}
export function PromptScene({ entry, frame }: { entry: PromptEntry; frame: number }) {
  return (
    <SceneShell kind="problem" frame={frame} label="PROMPT" accent={REEL_TOKENS.focus}>
      {entry.folder === null ? null : <p style={{ ...MONO, alignSelf: "flex-start" }}>{entry.folder}</p>}
      {entry.prompt === null ? (
        <p style={MUTED_BODY}>No prompt was recorded.</p>
      ) : (
        <p style={BODY}>{cutPrompt(entry.prompt)}</p>
      )}
    </SceneShell>
  );
}
