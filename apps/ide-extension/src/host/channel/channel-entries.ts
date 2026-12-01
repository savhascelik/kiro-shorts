// The channel page's list: this window's stories with a short first, then
// the stored records of every window that this window does not know. Pure.
import type { ChannelEntry } from "../../shared/channel";
import type { StoryCard } from "../../shared/story";
import type { StoredFolder, StoredShort } from "../../shared/stored-short";
import type { Storyboard } from "../../shared/storyboard";
/** A short of a story this window's engine knows (`Shorts.liveEntries`). */
export interface LiveEntry {
  card: StoryCard;
  storyboard: Storyboard;
  hasScene: boolean;
  folder: StoredFolder;
}
export interface ChannelInput {
  live: readonly LiveEntry[];
  snapshots: readonly StoredShort[];
  /** Ids of watched stories. */
  watched: ReadonlySet<string>;
  /** Folder keys of this window's workspace folders. */
  hereKeys: ReadonlySet<string>;
  max: number;
}
/** Live entries, then snapshots not already live; newest `endedAt` first, at most `max`. */
export function buildChannelEntries({ live, snapshots, watched, hereKeys, max }: ChannelInput): ChannelEntry[] {
  const seen = new Set<string>();
  const entries: ChannelEntry[] = [];
  const add = (card: StoryCard, storyboard: Storyboard, hasScene: boolean, folder: StoredFolder): void => {
    if (seen.has(card.id)) return;
    seen.add(card.id);
    entries.push({ card, storyboard, hasScene, folder: folder.name, here: hereKeys.has(folder.key), watched: watched.has(card.id) });
  };
  for (const entry of live) add(entry.card, entry.storyboard, entry.hasScene, entry.folder);
  for (const record of snapshots) add(record.card, record.storyboard, record.scene !== null, record.folder);
  // A stable sort keeps live entries ahead of snapshots that ended at the same time.
  entries.sort((a, b) => b.card.endedAt - a.card.endedAt);
  return entries.slice(0, Math.max(0, max));
}
