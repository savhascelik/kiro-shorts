// Episode files already on disk: the newest episodes of a workspace folder,
// so the stories survive a reload. Node fs only; never throws.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEpisode, type Episode } from "../shared/episode";
import { episodesDir } from "../recorder/episode-store";
const EPISODE_SUFFIX = ".episode.json";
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
