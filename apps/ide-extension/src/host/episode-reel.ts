// Reel data of one episode from its tree diff. Pure: the diff text is parsed,
// turned into one change set and redacted with core-parser before any code
// line is used, so the webview only ever sees masked content.
import {
  buildChangeSetScenes,
  parseUnifiedDiff,
  redactCommits,
  redactSecrets,
  type FileDiff,
  type ParsedCommit,
} from "@kiro-shorts/core-parser";
import type { Episode } from "../shared/episode";
import type { EpisodeFile, EpisodeReel } from "../shared/episode-reel";
/** Most code scenes in an episode reel. */
export const MAX_EPISODE_CODE_SCENES = 3;
/** The UI form of a path: masked, or null when redaction failed closed. */
export function uiPath(path: string): string | null {
  const result = redactSecrets(path);
  return result.ok ? result.text : null;
}
/** File diffs by their UI path (new side, then old side). */
export function byUiPath(files: readonly FileDiff[]): Map<string, FileDiff> {
  const map = new Map<string, FileDiff>();
  for (const file of files) {
    for (const path of [file.newPath, file.oldPath]) {
      const key = uiPath(path);
      if (key !== null && !map.has(key)) map.set(key, file);
    }
  }
  return map;
}
export function changeCounts(file: FileDiff | undefined): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const hunk of file?.hunks ?? []) {
    for (const line of hunk.lines) {
      if (line.kind === "add") added++;
      else if (line.kind === "delete") removed++;
    }
  }
  return { added, removed };
}
/** New-side line (1-based) of the first added or deleted line of the first hunk. */
export function firstChangedLine(file: FileDiff | undefined): number | null {
  if (file === undefined || file.status === "deleted") return null;
  const first = file.hunks[0];
  if (first === undefined) return null;
  let line = first.newStart;
  for (const entry of first.lines) {
    if (entry.kind !== "context") break;
    line++;
  }
  return Math.max(1, line);
}
/**
 * The reel of `episode` (already redacted for the UI) from the `git diff`
 * between its trees. Line numbers come from the redacted file diffs; the
 * added/removed counts come from the parsed diff, so a file that redaction
 * drops (a Noisy_File such as `.env`) keeps its counts but gets no line.
 */
export function buildEpisodeReel(episode: Episode, diffText: string): EpisodeReel {
  const parsed = parseUnifiedDiff(diffText).files;
  const commit: ParsedCommit = {
    sha: episode.id,
    parentShas: [],
    authorName: "",
    authorEmail: "",
    authorDate: "",
    message: episode.prompt ?? "",
    files: parsed,
  };
  const redacted = redactCommits([commit]).commits[0];
  const scenes = redacted === undefined ? [] : buildChangeSetScenes(redacted, { maxScenes: MAX_EPISODE_CODE_SCENES });
  const rawFiles = byUiPath(parsed);
  const redactedFiles = byUiPath(redacted?.files ?? []);
  const files: EpisodeFile[] = episode.changes.map((change) => ({
    status: change.status,
    path: change.path,
    line: change.status.startsWith("D") ? null : firstChangedLine(redactedFiles.get(change.path)),
    ...changeCounts(rawFiles.get(change.path)),
  }));
  return { scenes, files };
}
