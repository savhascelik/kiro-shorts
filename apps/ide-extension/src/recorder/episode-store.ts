// File layout under <workspace>/.kiro/episodes/:
//   .gitignore                          "*", so episodes stay out of git
//   open/<scope>-<sessionId>.jsonl      events of the running episode
//   <stoppedAt>-<sessionId>.episode.json finished episodes (written atomically)
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildEpisode,
  parseEpisodeEvent,
  safeSessionId,
  type Episode,
  type EpisodeChange,
  type EpisodeEvent,
  type EpisodeStop,
  type HookScope,
} from "../shared/episode";
export function episodesDir(root: string): string {
  return join(root, ".kiro", "episodes");
}
/** Creates .kiro/episodes/ and its "*" .gitignore when missing; returns the dir. */
export function ensureEpisodesDir(root: string): string {
  const dir = episodesDir(root);
  mkdirSync(dir, { recursive: true });
  const ignore = join(dir, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "*\n", "utf8");
  return dir;
}
export function openFilePath(root: string, scope: HookScope, sessionId: string): string {
  return join(episodesDir(root), "open", `${scope}-${safeSessionId(sessionId)}.jsonl`);
}
export function appendEvent(root: string, event: EpisodeEvent): void {
  ensureEpisodesDir(root);
  const path = openFilePath(root, event.scope, event.sessionId);
  mkdirSync(join(episodesDir(root), "open"), { recursive: true });
  appendFileSync(path, `${JSON.stringify(event)}\n`, "utf8");
}
function readOpenEvents(path: string): EpisodeEvent[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => parseEpisodeEvent(line))
    .filter((event): event is EpisodeEvent => event !== null);
}
export interface FinishDeps {
  treeEnd: string | null;
  diff(from: string, to: string): EpisodeChange[];
}
/** Folds the open file into <id>.episode.json (tmp + rename) and removes it. */
export function finishEpisode(root: string, stop: EpisodeStop, now: number, deps: FinishDeps): Episode {
  const openPath = openFilePath(root, stop.scope, stop.sessionId);
  const events = readOpenEvents(openPath);
  const treeStart = events.find((event) => event.trigger === "UserPromptSubmit")?.tree ?? null;
  const changes = treeStart !== null && deps.treeEnd !== null ? deps.diff(treeStart, deps.treeEnd) : [];
  const episode = buildEpisode(events, stop, now, changes, deps.treeEnd);
  const target = join(ensureEpisodesDir(root), `${episode.id}.episode.json`);
  const temp = `${target}.tmp`;
  writeFileSync(temp, `${JSON.stringify(episode, null, 2)}\n`, "utf8");
  renameSync(temp, target);
  rmSync(openPath, { force: true });
  return episode;
}
