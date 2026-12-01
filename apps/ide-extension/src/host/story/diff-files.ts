// Helpers over parsed file diffs: masked UI paths, line counts and the first
// changed line. Pure, no Node imports.
import { redactSecrets, type FileDiff } from "@kiro-shorts/core-parser";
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
