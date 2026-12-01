// How episodes link to open runs and stories: duplicates, run idling,
// notifications, chained step sessions and delegating turns. Pure, no Node
// imports. group-stories.ts re-exports the constants and dedupeEpisodes.
import type { Episode } from "../../shared/episode";
import type { Story } from "./group-stories";
import { delegates } from "./turn-kind";
/** Same session, start and stop this close: a double-recorded episode. */
export const DUPLICATE_WINDOW_MS = 2000;
/** A new session starting this soon after a run member's Stop is the next step. */
export const CHAIN_GAP_MS = 15000;
/** A run without its notification closes after this long without members. */
export const RUN_MAX_IDLE_MS = 21600000;
/** A delegating turn continues its session's open run only this soon after the run's last member (the run completion idle). */
export const CONTINUE_GAP_MS = 1_800_000;
/** A story being built, with the session of its root turn (runs only). */
export interface Draft {
  story: Story;
  rootSession: string | null;
}
export function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
export const startOf = (episode: Episode): number => episode.startedAt ?? episode.stoppedAt;
/** `episodes` without double-recorded copies; the smallest id of each pair stays. */
export function dedupeEpisodes(episodes: readonly Episode[]): Episode[] {
  const kept: Episode[] = [];
  for (const episode of [...episodes].sort((a, b) => byCodeUnit(a.id, b.id))) {
    const twin = kept.some(
      (other) =>
        other.sessionId === episode.sessionId &&
        Math.abs(startOf(other) - startOf(episode)) <= DUPLICATE_WINDOW_MS &&
        Math.abs(other.stoppedAt - episode.stoppedAt) <= DUPLICATE_WINDOW_MS,
    );
    if (!twin) kept.push(episode);
  }
  return kept;
}
export const openRuns = (drafts: readonly Draft[]): Draft[] =>
  drafts.filter((draft) => draft.story.kind === "workflow-run" && !draft.story.closed);
export function closeIdleRuns(drafts: readonly Draft[], at: number): void {
  for (const run of openRuns(drafts)) {
    if (at - run.story.endedAt > RUN_MAX_IDLE_MS) run.story.closed = true;
  }
}
/** The latest active of `drafts`, or undefined. */
export function latest(drafts: readonly Draft[]): Draft | undefined {
  return [...drafts].sort((a, b) => b.story.endedAt - a.story.endedAt)[0];
}
/** The open run a notification in `sessionId` belongs to: its own runs first, then rootless ones. */
export function notifiedRun(drafts: readonly Draft[], sessionId: string): Draft | undefined {
  const open = openRuns(drafts);
  return latest(open.filter((run) => run.rootSession === sessionId)) ?? latest(open.filter((run) => run.rootSession === null));
}
/** The open run with a member whose turn is open at `at` or stopped up to CHAIN_GAP_MS before. */
export function chainedRun(drafts: readonly Draft[], at: number): Draft | undefined {
  let best: Draft | undefined;
  let bestStop = -Infinity;
  for (const run of openRuns(drafts)) {
    for (const { episode } of run.story.members) {
      if (startOf(episode) <= at && at <= episode.stoppedAt + CHAIN_GAP_MS && episode.stoppedAt > bestStop) {
        best = run;
        bestStop = episode.stoppedAt;
      }
    }
  }
  return best;
}
/** The open story with another session's delegating turn running at `at` (subagents). */
export function delegatingStory(drafts: readonly Draft[], sessionId: string, at: number): Draft | undefined {
  let best: Draft | undefined;
  let bestStart = -Infinity;
  for (const draft of drafts) {
    if (draft.story.closed) continue;
    for (const { episode } of draft.story.members) {
      const start = startOf(episode);
      if (episode.sessionId !== sessionId && delegates(episode) && start <= at && at <= episode.stoppedAt && start > bestStart) {
        best = draft;
        bestStart = start;
      }
    }
  }
  return best;
}
/**
 * The open run rooted in `episode`'s session that this user turn continues:
 * the turn delegates (runs or edits a workflow) at most CONTINUE_GAP_MS after
 * the run's last member, or starts while a member runs.
 */
export function continuedRun(drafts: readonly Draft[], episode: Episode, at: number): Draft | undefined {
  const own = openRuns(drafts).filter((run) => run.rootSession === episode.sessionId);
  if (own.length === 0) return undefined;
  const last = latest(own);
  if (delegates(episode) && last !== undefined && at - last.story.endedAt <= CONTINUE_GAP_MS) return last;
  const chained = chainedRun(drafts, at);
  return chained !== undefined && own.includes(chained) ? chained : undefined;
}
