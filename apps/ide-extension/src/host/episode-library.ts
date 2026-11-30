// Episode files already on disk: the newest episodes of a workspace folder
// (so the list survives a reload) and the episode of a finished run seen in
// the central stream. Node fs only; never throws.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEpisode, safeSessionId, type Episode } from "../shared/episode";
import { episodesDir } from "../recorder/episode-store";
const EPISODE_SUFFIX = ".episode.json";
/** How far an episode's `stoppedAt` may be from a stream Stop to belong to it. */
export const RUN_MATCH_WINDOW_MS = 10_000;
/** An id that is safe to use as a file name. */
const EPISODE_ID = /^[A-Za-z0-9_-]{1,160}$/;
function episodeNames(dir: string): string[] {
  try {
    return readdirSync(dir).filter((name) => name.endsWith(EPISODE_SUFFIX));
  } catch {
    return [];
  }
}
function readEpisode(path: string): Episode | null {
  try {
    return parseEpisode(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
/** Up to `max` valid episodes of `root`, newest file name first. */
export function loadRecentEpisodes(root: string, max = 20): Episode[] {
  const dir = episodesDir(root);
  const names = episodeNames(dir).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const episodes: Episode[] = [];
  for (const name of names) {
    if (episodes.length >= max) break;
    const episode = readEpisode(join(dir, name));
    if (episode !== null) episodes.push(episode);
  }
  return episodes;
}
/**
 * The episode of the run that stopped at `stopAt` in session `sessionId`
 * under `cwd`: the file `<episodeId>.episode.json` when given and valid,
 * else the session's episode whose `stoppedAt` is closest to `stopAt`
 * within `RUN_MATCH_WINDOW_MS`, else null.
 */
export function findRunEpisode(
  cwd: string,
  sessionId: string,
  stopAt: number,
  episodeId?: string,
): Episode | null {
  const dir = episodesDir(cwd);
  if (episodeId !== undefined && EPISODE_ID.test(episodeId)) {
    const exact = readEpisode(join(dir, `${episodeId}${EPISODE_SUFFIX}`));
    if (exact !== null && exact.sessionId === sessionId) return exact;
  }
  const suffix = `-${safeSessionId(sessionId)}${EPISODE_SUFFIX}`;
  let best: Episode | null = null;
  let bestDistance = Infinity;
  for (const name of episodeNames(dir).filter((n) => n.endsWith(suffix)).sort()) {
    const episode = readEpisode(join(dir, name));
    if (episode === null || episode.sessionId !== sessionId) continue;
    const distance = Math.abs(episode.stoppedAt - stopAt);
    if (distance <= RUN_MATCH_WINDOW_MS && distance < bestDistance) {
      best = episode;
      bestDistance = distance;
    }
  }
  return best;
}
