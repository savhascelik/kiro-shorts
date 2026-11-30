// Second redaction pass before an episode reaches the webview. The recorder
// already redacted the prompt, but an episode file is plain JSON on disk, so
// the host never trusts it. Pure; returns a new object.
import { redactPrompt, redactSecrets } from "@kiro-shorts/core-parser";
import type { Episode } from "../shared/episode";
/** The masked text, or null when redaction failed closed. */
function redactPath(path: string): string | null {
  const result = redactSecrets(path);
  return result.ok ? result.text : null;
}
/** `episode` with its prompt, files and change paths redacted for the UI. */
export function redactEpisodeForUi(episode: Episode): Episode {
  let prompt: string | null = null;
  if (episode.prompt !== null) {
    const result = redactPrompt(episode.prompt);
    prompt = result.ok ? result.text : null;
  }
  const files: string[] = [];
  for (const file of episode.files) {
    const masked = redactPath(file);
    if (masked !== null) files.push(masked);
  }
  const changes: Episode["changes"] = [];
  for (const change of episode.changes) {
    const masked = redactPath(change.path);
    if (masked !== null) changes.push({ status: change.status, path: masked });
  }
  return {
    ...episode,
    prompt,
    tools: episode.tools.map((tool) => ({ name: tool.name, count: tool.count })),
    files,
    changes,
  };
}
