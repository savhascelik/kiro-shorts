// Groups recorded episodes into stories: workflow runs and plain sessions.
// Pure, no Node imports. The IDE sends no parent id for workflow steps or
// subagents, so membership comes from prompt kinds, delegation tool names
// and timing (decision 1 of docs/ide-extension-v0-2.md).
import type { Episode } from "../../shared/episode";
import type { StoryKind } from "../../shared/story";
import { delegates, turnKind } from "./turn-kind";
/** Same session, start and stop this close: a double-recorded episode. */
export const DUPLICATE_WINDOW_MS = 2000;
/** A new session starting this soon after a run member's Stop is the next step. */
export const CHAIN_GAP_MS = 15000;
/** A session's user turn this long after its story's last Stop starts a new story. */
export const SESSION_IDLE_SPLIT_MS = 1800000;
/** A run without its notification closes after this long without members. */
export const RUN_MAX_IDLE_MS = 21600000;
export type MemberRole = "root" | "step" | "turn" | "notification";
export interface StoryMember {
  episode: Episode;
  role: MemberRole;
}
export interface Story {
  /** Episode id of the first member. */
  id: string;
  /** Workspace folder the episodes were recorded in. */
  root: string;
  kind: StoryKind;
  /** In start order. */
  members: StoryMember[];
  startedAt: number;
  endedAt: number;
  /** No further member can join. */
  closed: boolean;
}
export interface StoryEntry {
  episode: Episode;
  root: string;
}
interface Draft {
  story: Story;
  rootSession: string | null;
}
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
const startOf = (episode: Episode): number => episode.startedAt ?? episode.stoppedAt;
const byStart = (a: Episode, b: Episode): number => startOf(a) - startOf(b) || byCodeUnit(a.id, b.id);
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
interface RunPlan {
  /** Root turn episode id -> run index. */
  roots: Map<string, number>;
  /** Workflow-start episode id -> run index. */
  starts: Map<string, number>;
}
/** The other-session user turn that contains `child`'s start, delegating turns first. */
function findRoot(episodes: readonly Episode[], child: Episode, taken: ReadonlyMap<string, number>): Episode | undefined {
  const at = startOf(child);
  const candidates = episodes.filter(
    (episode) =>
      episode.sessionId !== child.sessionId &&
      !taken.has(episode.id) &&
      turnKind(episode.prompt) === "user" &&
      startOf(episode) <= at &&
      at <= episode.stoppedAt + CHAIN_GAP_MS,
  );
  const pool = candidates.some(delegates) ? candidates.filter(delegates) : candidates;
  return pool[pool.length - 1];
}
/** Pass A: every workflow-start session opens a run; find each run's root turn. */
function planRuns(episodes: readonly Episode[]): RunPlan {
  const roots = new Map<string, number>();
  const starts = new Map<string, number>();
  const sessionRun = new Map<string, number>();
  for (const episode of episodes) {
    if (turnKind(episode.prompt) !== "workflow-start") continue;
    const known = sessionRun.get(episode.sessionId);
    if (known !== undefined) {
      starts.set(episode.id, known);
      continue;
    }
    const run = sessionRun.size;
    sessionRun.set(episode.sessionId, run);
    starts.set(episode.id, run);
    const root = findRoot(episodes, episode, roots);
    if (root !== undefined) roots.set(root.id, run);
  }
  return { roots, starts };
}
/** Pass B over one folder's deduped episodes in start order. */
function groupFolder(root: string, episodes: readonly Episode[]): Story[] {
  const plan = planRuns(episodes);
  const drafts: Draft[] = [];
  const runs = new Map<number, Draft>();
  const owner = new Map<string, Draft>();
  const sessionStory = new Map<string, Draft>();
  const seen = new Set<string>();
  const create = (kind: StoryKind, episode: Episode, role: MemberRole): Draft => {
    const story: Story = { id: episode.id, root, kind, members: [], startedAt: startOf(episode), endedAt: episode.stoppedAt, closed: false };
    const draft: Draft = { story, rootSession: null };
    drafts.push(draft);
    add(draft, episode, role);
    return draft;
  };
  const add = (draft: Draft, episode: Episode, role: MemberRole): void => {
    draft.story.members.push({ episode, role });
    draft.story.endedAt = Math.max(draft.story.endedAt, episode.stoppedAt);
    if (role === "root") draft.rootSession = episode.sessionId;
  };
  const joinRun = (index: number, episode: Episode, role: MemberRole): Draft => {
    const run = runs.get(index);
    if (run !== undefined) {
      add(run, episode, role);
      return run;
    }
    const created = create("workflow-run", episode, role);
    runs.set(index, created);
    return created;
  };
  for (const episode of episodes) {
    const at = startOf(episode);
    closeIdleRuns(drafts, at);
    const isNew = !seen.has(episode.sessionId);
    seen.add(episode.sessionId);
    const rootOf = plan.roots.get(episode.id);
    if (rootOf !== undefined) {
      const before = sessionStory.get(episode.sessionId);
      if (before !== undefined) before.story.closed = true;
      joinRun(rootOf, episode, "root");
      continue;
    }
    const startOfRun = plan.starts.get(episode.id);
    if (startOfRun !== undefined) {
      owner.set(episode.sessionId, joinRun(startOfRun, episode, "step"));
      continue;
    }
    const kind = turnKind(episode.prompt);
    if (kind === "notification") {
      const run = notifiedRun(drafts, episode.sessionId);
      if (run !== undefined) {
        add(run, episode, "notification");
        run.story.closed = true;
      }
      continue;
    }
    const owned = owner.get(episode.sessionId);
    if (owned !== undefined && !owned.story.closed) {
      add(owned, episode, kind === "user" ? "turn" : "step");
      continue;
    }
    const parent = isNew ? (chainedRun(drafts, at) ?? delegatingStory(drafts, episode.sessionId, at)) : undefined;
    if (parent !== undefined) {
      add(parent, episode, "step");
      owner.set(episode.sessionId, parent);
      continue;
    }
    if (kind === "machine") continue;
    const current = sessionStory.get(episode.sessionId);
    if (current !== undefined && !current.story.closed && at - current.story.endedAt <= SESSION_IDLE_SPLIT_MS) {
      add(current, episode, "turn");
      continue;
    }
    if (current !== undefined) current.story.closed = true;
    sessionStory.set(episode.sessionId, create("session", episode, "turn"));
  }
  return drafts.map((draft) => draft.story);
}
const openRuns = (drafts: readonly Draft[]): Draft[] =>
  drafts.filter((draft) => draft.story.kind === "workflow-run" && !draft.story.closed);
function closeIdleRuns(drafts: readonly Draft[], at: number): void {
  for (const run of openRuns(drafts)) {
    if (at - run.story.endedAt > RUN_MAX_IDLE_MS) run.story.closed = true;
  }
}
/** The latest active of `drafts`, or undefined. */
function latest(drafts: readonly Draft[]): Draft | undefined {
  return [...drafts].sort((a, b) => b.story.endedAt - a.story.endedAt)[0];
}
/** The open run a notification in `sessionId` closes: its own runs first, then rootless ones. */
function notifiedRun(drafts: readonly Draft[], sessionId: string): Draft | undefined {
  const open = openRuns(drafts);
  return latest(open.filter((run) => run.rootSession === sessionId)) ?? latest(open.filter((run) => run.rootSession === null));
}
/** The open run with a member whose turn is open at `at` or stopped up to CHAIN_GAP_MS before. */
function chainedRun(drafts: readonly Draft[], at: number): Draft | undefined {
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
function delegatingStory(drafts: readonly Draft[], sessionId: string, at: number): Draft | undefined {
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
 * Stories of `entries`, newest `endedAt` first. Synthetic episodes and
 * double-recorded copies are dropped; folders are grouped separately.
 */
export function groupStories(entries: readonly StoryEntry[]): Story[] {
  const folders = new Map<string, Episode[]>();
  for (const { episode, root } of entries) {
    if (episode.synthetic) continue;
    const list = folders.get(root) ?? [];
    list.push(episode);
    folders.set(root, list);
  }
  const stories: Story[] = [];
  for (const [root, episodes] of folders) stories.push(...groupFolder(root, dedupeEpisodes(episodes).sort(byStart)));
  return stories.sort((a, b) => b.endedAt - a.endedAt || byCodeUnit(a.id, b.id) || byCodeUnit(a.root, b.root));
}
