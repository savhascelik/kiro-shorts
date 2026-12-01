// One hook call: argv `[trigger]` or `[trigger, "--scope", "global"]`.
// Every call appends an event; UserPromptSubmit and Stop also snapshot the
// working tree, and Stop folds the session's events into an episode file.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { HOOK_FILE_NAME } from "../hooks/hook-file";
import type { Episode, EpisodeChange, HookScope } from "../shared/episode";
import { toStreamEvent } from "../shared/stream";
import { appendEvent, ensureEpisodesDir, finishEpisode } from "./episode-store";
import { parsePayload, toEpisodeEvent, type RecorderEnv } from "./event-record";
import { appendStreamEvent } from "./stream-store";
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
  /** User home; global scope appends to <homeDir>/.kiro/kiro-shorts/stream/. */
  homeDir?: string;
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
/**
 * Records one hook call; resolves the finished episode on Stop, else null.
 * The global recorder skips the episode work when the workspace has its own
 * hook file (double-recording rule) but still appends the stream event.
 * Nothing is written for events of the narrator run (KIRO_SHORTS_NARRATOR=1).
 */
export async function runRecorder(input: RecorderInput, deps: RecorderDeps = DEFAULT_DEPS): Promise<Episode | null> {
  // The extension's own background narrator run is not the user's work.
  if (input.env.KIRO_SHORTS_NARRATOR === "1") return null;
  const { trigger, scope } = parseArgs(input.argv);
  const root = input.cwd;
  const skip = scope === "global" && existsSync(join(root, ".kiro", "hooks", HOOK_FILE_NAME));
  const tree = !skip && SNAPSHOT_TRIGGERS.has(trigger) ? deps.snapshot(root) : undefined;
  const event = toEpisodeEvent(trigger, scope, parsePayload(input.stdinText), input.startedAt, tree, input.env);
  let episode: Episode | null = null;
  let episodeError: unknown;
  if (!skip) {
    try {
      ensureEpisodesDir(root);
      appendEvent(root, event);
      if (trigger === "Stop") {
        episode = finishEpisode(
          root,
          { at: input.startedAt, scope, sessionId: event.sessionId },
          deps.now(),
          { treeEnd: tree ?? null, diff: (from, to) => deps.diff(root, from, to) },
        );
      }
    } catch (error) {
      // A read-only folder or a locked file must not cost the stream its event.
      episodeError = error;
    }
  }
  if (scope === "global" && input.homeDir !== undefined) {
    try {
      appendStreamEvent(input.homeDir, toStreamEvent(event, root, episode?.id));
    } catch {
      // The stream is best effort.
    }
  }
  if (episodeError !== undefined) throw episodeError;
  return episode;
}
