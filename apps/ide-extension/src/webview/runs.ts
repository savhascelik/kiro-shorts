// Prompt runs from the cross-window stream: one run per UserPromptSubmit ..
// Stop of a session. Pure: the same events always give the same runs.
import type { UiStreamEvent } from "../shared/stream";
export interface Run {
  sessionId: string;
  folder: string;
  prompt: string | null;
  startedAt: number;
  /** Time of the Stop that closed the run; null while Kiro is still working. */
  stoppedAt: number | null;
  /** PostToolUse events of the run. */
  toolCount: number;
  /** Distinct file paths the run's events named. */
  fileCount: number;
}
interface OpenRun {
  run: Run;
  files: Set<string>;
}
function startRun(event: UiStreamEvent): OpenRun {
  return {
    run: {
      sessionId: event.sessionId,
      folder: event.folder,
      prompt: event.prompt ?? null,
      startedAt: event.at,
      stoppedAt: null,
      toolCount: 0,
      fileCount: 0,
    },
    files: new Set(),
  };
}
/**
 * Groups stream events into runs, newest first (by start time, then by
 * session id). Events are read in time order; a new prompt in a session
 * leaves the previous unfinished run open-ended, and a Stop without a prompt
 * in the window starts and closes a run with no prompt.
 */
export function groupRuns(events: readonly UiStreamEvent[]): Run[] {
  const ordered = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.at - b.event.at || a.index - b.index)
    .map(({ event }) => event);
  const open = new Map<string, OpenRun>();
  const runs: Run[] = [];
  const finish = (current: OpenRun): void => {
    current.run.fileCount = current.files.size;
    runs.push(current.run);
  };
  for (const event of ordered) {
    let current = open.get(event.sessionId);
    if (event.trigger === "UserPromptSubmit") {
      if (current !== undefined) finish(current);
      open.set(event.sessionId, startRun(event));
      continue;
    }
    if (current === undefined) {
      if (event.trigger !== "Stop") continue;
      current = startRun(event);
    }
    if (event.trigger === "PostToolUse") current.run.toolCount += 1;
    if (event.filePath !== undefined) current.files.add(event.filePath);
    if (event.trigger === "Stop") {
      current.run.stoppedAt = event.at;
      finish(current);
      open.delete(event.sessionId);
    }
  }
  for (const current of open.values()) finish(current);
  return runs.sort((a, b) => b.startedAt - a.startedAt || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
}
