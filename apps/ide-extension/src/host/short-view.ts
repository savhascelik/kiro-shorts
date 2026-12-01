// What a story's short looks like to a webview and in the short cache. Pure:
// no vscode, no fs. The scene path is the redacted display path, and the
// card snapshot is the same redacted card the feed posts.
import type { StoredFolder, StoredShort } from "../shared/stored-short";
import type { Short, Storyboard } from "../shared/storyboard";
import { buildStoryCard } from "./story/story-card";
import type { KnownStory } from "./story/story-engine";
import { displayPath } from "./story/story-text";
/** The short of `known` with `board`: its code moment's scene and that scene's file. */
export function toShort(known: KnownStory, board: Storyboard): Short {
  const raw = board.codeMoment === null ? undefined : known.changes.scenes[board.codeMoment];
  const scene = raw?.path === undefined ? null : { ...raw, path: displayPath(raw.path) };
  const file = scene === null ? null : (known.changes.files.find((entry) => entry.path === scene.path) ?? null);
  return { storyboard: board, scene, file };
}
/** The v2 record of `board` for the short cache, stored at `now` (ms). */
export function storedShortOf(known: KnownStory, board: Storyboard, folder: StoredFolder, now: number): StoredShort {
  const { scene, file } = toShort(known, board);
  const card = buildStoryCard(known.story, {
    stats: known.stats,
    files: known.changes.files,
    complete: known.complete,
    short: "ready",
    narrator: board.source,
    notice: null,
  });
  return { v: 2, storyboard: board, card, scene, file, folder: { ...folder }, savedAt: now, script: null };
}
