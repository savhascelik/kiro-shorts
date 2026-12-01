// Changed files and key code scenes of a story from its tree diff. Pure, no
// Node imports. The diff is parsed, wrapped in one change set and redacted
// with core-parser before any code line is used.
import {
  buildChangeSetScenes,
  parseUnifiedDiff,
  redactCommits,
  type FileStatus,
  type ParsedCommit,
  type Scene,
} from "@kiro-shorts/core-parser";
import type { StoryFile, StoryFileStatus } from "../../shared/story";
import { byUiPath, changeCounts, firstChangedLine, uiPath } from "../episode-reel";
import { displayPath } from "./story-text";
/** Most code scenes of a story. */
export const MAX_STORY_CODE_SCENES = 3;
export interface StoryChanges {
  /** Sorted by added + removed lines, most first, then by path. */
  files: StoryFile[];
  /** Code scenes of redacted content only. */
  scenes: Scene[];
}
const STATUS_LETTER: Record<FileStatus, StoryFileStatus> = { added: "A", modified: "M", deleted: "D", renamed: "R" };
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
/**
 * Files and scenes of the story diff `diffText`; `label` is the change set's
 * message. A file whose path fails redaction is left out; a Noisy_File such
 * as `.env` keeps its counts but gets no scene and no line.
 */
export function buildStoryChanges(diffText: string, label: string): StoryChanges {
  const parsed = parseUnifiedDiff(diffText).files;
  const commit: ParsedCommit = {
    sha: "story",
    parentShas: [],
    authorName: "",
    authorEmail: "",
    authorDate: "",
    message: label,
    files: parsed,
  };
  const redacted = redactCommits([commit]).commits[0];
  const scenes = redacted === undefined ? [] : buildChangeSetScenes(redacted, { maxScenes: MAX_STORY_CODE_SCENES });
  const redactedFiles = byUiPath(redacted?.files ?? []);
  const files: StoryFile[] = [];
  for (const file of parsed) {
    const masked = uiPath(file.newPath === "" ? file.oldPath : file.newPath);
    if (masked === null) continue;
    files.push({
      status: STATUS_LETTER[file.status],
      path: displayPath(masked),
      line: file.status === "deleted" ? null : firstChangedLine(redactedFiles.get(masked)),
      ...changeCounts(file),
    });
  }
  files.sort((a, b) => b.added + b.removed - (a.added + a.removed) || byCodeUnit(a.path, b.path));
  return { files, scenes };
}
