// Reads what the hooks recorded under <folder>/.kiro/episodes/ and sums it up
// per hook scope. Node fs only (no vscode). Synthetic spike-check episodes and
// events are left out, because they prove nothing about Kiro running hooks.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEpisode, parseEpisodeEvent, SPIKE_CHECK_SESSION, type HookScope } from "../shared/episode";
export interface ScopeEvidence {
  /** Finished episodes plus events still in open files. */
  count: number;
  firstAt: number | null;
  lastAt: number | null;
  /** Hook triggers seen, unique and sorted. */
  triggers: string[];
}
export type EpisodeEvidence = Record<HookScope, ScopeEvidence>;
const EPISODE_SUFFIX = ".episode.json";
interface Accumulator {
  count: number;
  times: number[];
  triggers: Set<string>;
}
function emptyAccumulator(): Accumulator {
  return { count: 0, times: [], triggers: new Set() };
}
function toEvidence(acc: Accumulator): ScopeEvidence {
  const sortedTriggers = [...acc.triggers].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    count: acc.count,
    firstAt: acc.times.length > 0 ? Math.min(...acc.times) : null,
    lastAt: acc.times.length > 0 ? Math.max(...acc.times) : null,
    triggers: sortedTriggers,
  };
}
function readText(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}
function listFiles(dir: string, suffix: string): string[] {
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(suffix))
      .map((entry) => join(dir, entry.name));
  } catch {
    return [];
  }
}
/** Evidence per scope from `.kiro/episodes/*.episode.json` and `open/*.jsonl`. */
export function collectEpisodeEvidence(folderPath: string): EpisodeEvidence {
  const dir = join(folderPath, ".kiro", "episodes");
  const acc: Record<HookScope, Accumulator> = { workspace: emptyAccumulator(), global: emptyAccumulator() };
  for (const path of listFiles(dir, EPISODE_SUFFIX)) {
    const text = readText(path);
    const episode = text === null ? null : parseEpisode(text);
    if (episode === null || episode.synthetic) continue;
    const scope = acc[episode.scope];
    scope.count += 1;
    scope.times.push(episode.stoppedAt);
    scope.triggers.add("Stop");
    if (episode.startedAt !== null) {
      scope.times.push(episode.startedAt);
      scope.triggers.add("UserPromptSubmit");
    }
    if (episode.tools.length > 0) scope.triggers.add("PostToolUse");
  }
  for (const path of listFiles(join(dir, "open"), ".jsonl")) {
    for (const line of (readText(path) ?? "").split("\n")) {
      const event = parseEpisodeEvent(line);
      if (event === null || event.sessionId === SPIKE_CHECK_SESSION) continue;
      const scope = acc[event.scope];
      scope.count += 1;
      scope.times.push(event.at);
      scope.triggers.add(event.trigger);
    }
  }
  return { workspace: toEvidence(acc.workspace), global: toEvidence(acc.global) };
}
