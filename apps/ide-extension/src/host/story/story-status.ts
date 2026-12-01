// When a story is complete and when it is worth a short (decisions 2 and 3
// of docs/ide-extension-v0-2.md). Pure, no Node imports.
import type { DiffStats } from "../../shared/story";
import type { Story } from "./group-stories";
/** A session story is complete this long after its last Stop. */
export const STORY_IDLE_MS = 600000;
/** A run without its notification is complete this long after its last Stop. */
export const RUN_IDLE_MS = 1800000;
/** A one-file story needs this many added plus removed lines. */
export const MIN_CHANGED_LINES = 8;
/**
 * True when `story` gets no more members: a closed story (its notification
 * arrived, or it was split or idle-closed) at once; otherwise after the idle
 * time of its kind, while no open episode file of the folder was modified
 * within STORY_IDLE_MS (`folderActiveAt` from `folderActiveAt()`).
 */
export function isComplete(story: Story, now: number, folderActiveAt: number | null): boolean {
  if (story.closed) return true;
  const idle = story.kind === "workflow-run" ? RUN_IDLE_MS : STORY_IDLE_MS;
  if (now - story.endedAt < idle) return false;
  return folderActiveAt === null || now - folderActiveAt >= STORY_IDLE_MS;
}
/**
 * True when the story diff changes at least one file and either two files
 * or MIN_CHANGED_LINES lines. Without git (`stats` null) `changedPaths`, the
 * union of the members' recorded changes, must reach two.
 */
export function isWorthy(stats: DiffStats | null, changedPaths: number): boolean {
  if (stats === null) return changedPaths >= 2;
  if (stats.files < 1) return false;
  return stats.files >= 2 || stats.added + stats.removed >= MIN_CHANGED_LINES;
}
/** The story diff's trees: first member's treeStart to the last-stopped member's treeEnd. */
export function storyTrees(story: Story): { from: string; to: string } | null {
  let from: string | null = null;
  let fromAt = Infinity;
  let to: string | null = null;
  let toAt = -Infinity;
  for (const { episode } of story.members) {
    const start = episode.startedAt ?? episode.stoppedAt;
    if (episode.treeStart !== null && start < fromAt) {
      from = episode.treeStart;
      fromAt = start;
    }
    if (episode.treeEnd !== null && episode.stoppedAt > toAt) {
      to = episode.treeEnd;
      toAt = episode.stoppedAt;
    }
  }
  return from === null || to === null ? null : { from, to };
}
