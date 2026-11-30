// One hook call: argv `[trigger]` or `[trigger, "--scope", "global"]`.
// Every call appends an event; UserPromptSubmit and Stop also snapshot the
// working tree, and Stop folds the session's events into an episode file.
import type { Episode, EpisodeChange, HookScope } from "../shared/episode";
import { appendEvent, ensureEpisodesDir, finishEpisode } from "./episode-store";
import { parsePayload, toEpisodeEvent, type RecorderEnv } from "./event-record";
import { diffTrees, snapshotTree } from "./tree-snapshot";
export const SNAPSHOT_TRIGGERS: ReadonlySet<string> = new Set(["UserPromptSubmit", "Stop"]);
export interface RecorderInput {
  argv: readonly string[];
  stdinText: string;
  /** Workspace root (the hook's working directory). */
  cwd: string;
  env: RecorderEnv;
  /** Process start time; also the episode's stoppedAt on Stop. */
  startedAt: number;
}
export interface RecorderDeps {
  snapshot(cwd: string): string | null;
  diff(cwd: string, from: string, to: string): EpisodeChange[];
  now(): number;
}
export const DEFAULT_DEPS: RecorderDeps = { snapshot: snapshotTree, diff: diffTrees, now: () => Date.now() };
export function parseArgs(argv: readonly string[]): { trigger: string; scope: HookScope } {
  const trigger = argv[0] ?? "unknown";
  const flag = argv.indexOf("--scope");
  const scope: HookScope = flag >= 0 && argv[flag + 1] === "global" ? "global" : "workspace";
  return { trigger, scope };
}
/** Records one hook call; resolves the finished episode on Stop, else null. */
export async function runRecorder(input: RecorderInput, deps: RecorderDeps = DEFAULT_DEPS): Promise<Episode | null> {
  const { trigger, scope } = parseArgs(input.argv);
  const root = input.cwd;
  ensureEpisodesDir(root);
  const tree = SNAPSHOT_TRIGGERS.has(trigger) ? deps.snapshot(root) : undefined;
  const event = toEpisodeEvent(trigger, scope, parsePayload(input.stdinText), input.startedAt, tree, input.env);
  appendEvent(root, event);
  if (trigger !== "Stop") return null;
  return finishEpisode(
    root,
    { at: input.startedAt, scope, sessionId: event.sessionId },
    deps.now(),
    { treeEnd: tree ?? null, diff: (from, to) => deps.diff(root, from, to) },
  );
}
