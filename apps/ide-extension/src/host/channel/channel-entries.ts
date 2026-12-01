// The channel page's list: this window's stories with a short first, then
// the stored records of every window that this window does not know, without
// hidden (deleted) stories. Pure.
// A record plays its narrator script only while animated shorts are on, as
// a posted short does, and is titled by its storyboard (v0.3 records kept the
// prompt title in their card).
import type { SceneScript } from "@kiro-shorts/scene-script";
import type { ChannelEntry } from "../../shared/channel";
import type { StoryCard } from "../../shared/story";
import type { StoredFolder, StoredShort } from "../../shared/stored-short";
import type { Storyboard } from "../../shared/storyboard";
import { cardScriptFacts, postedScript } from "../narrator/scene-scripts";
/** A short of a story this window's engine knows (`Shorts.liveEntries`). */
export interface LiveEntry {
  card: StoryCard;
  storyboard: Storyboard;
  /** The script the short plays. */
  script: SceneScript;
  hasScene: boolean;
  folder: StoredFolder;
}
export interface ChannelInput {
  live: readonly LiveEntry[];
  snapshots: readonly StoredShort[];
  /** Ids of watched stories. */
  watched: ReadonlySet<string>;
  /** Ids of hidden (deleted) stories, left out. */
  hidden: ReadonlySet<string>;
  /** Folder keys of this window's workspace folders. */
  hereKeys: ReadonlySet<string>;
  /** The animated shorts setting. */
  animated: boolean;
  max: number;
}
/** Live entries, then snapshots not already live; newest `endedAt` first, at most `max`. */
export function buildChannelEntries({ live, snapshots, watched, hidden, hereKeys, animated, max }: ChannelInput): ChannelEntry[] {
  const seen = new Set<string>();
  const entries: ChannelEntry[] = [];
  const add = (entry: LiveEntry, local: boolean): void => {
    const { card, storyboard, script, hasScene, folder } = entry;
    if (seen.has(card.id) || hidden.has(card.id)) return;
    seen.add(card.id);
    const here = hereKeys.has(folder.key);
    entries.push({ card, storyboard, script, hasScene, folder: folder.name, here, watched: watched.has(card.id), local });
  };
  for (const entry of live) add(entry, true);
  for (const record of snapshots) {
    const { card, storyboard, folder } = record;
    if (seen.has(card.id)) continue;
    const script = postedScript(storyboard, record.script, cardScriptFacts(card), animated);
    add({ card: { ...card, title: storyboard.title }, storyboard, script, hasScene: record.scene !== null, folder }, false);
  }
  // A stable sort keeps live entries ahead of snapshots that ended at the same time.
  entries.sort((a, b) => b.card.endedAt - a.card.endedAt);
  return entries.slice(0, Math.max(0, max));
}
