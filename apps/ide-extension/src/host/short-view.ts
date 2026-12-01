// What a story's short looks like to a webview and in the short cache. Pure:
// no vscode, no fs. The scene path is the redacted display path, and the
// card snapshot is the same redacted card the feed posts. A posted short
// always carries a scene script: the stored narrator script while animated
// shorts are on, else the deterministic one.
import type { Settings } from "../shared/settings";
import type { StoredFolder, StoredShort } from "../shared/stored-short";
import type { Short, Storyboard } from "../shared/storyboard";
import { postedScript, storyScriptFacts, type NarrationResult, type ScriptFacts } from "./narrator/scene-scripts";
import { buildDigest, type StoryDigest } from "./narrator/story-digest";
import { buildStoryCard, titleOf } from "./story/story-card";
import type { KnownStory } from "./story/story-engine";
import { displayPath } from "./story/story-text";
/** The code moment's scene of `known` with `board`, and that scene's file. */
function sceneOf(known: KnownStory, board: Storyboard): Pick<Short, "scene" | "file"> {
  const raw = board.codeMoment === null ? undefined : known.changes.scenes[board.codeMoment];
  const scene = raw?.path === undefined ? null : { ...raw, path: displayPath(raw.path) };
  const file = scene === null ? null : (known.changes.files.find((entry) => entry.path === scene.path) ?? null);
  return { scene, file };
}
/** The short of `known` with `board` and its stored narrator `script` (or null), as the settings show it. */
export function toShort(known: KnownStory, board: Storyboard, script: Short["script"] | null, settings: Pick<Settings, "animated">): Short {
  const played = postedScript(board, script, storyScriptFacts(known.story), settings.animated);
  return { storyboard: board, ...sceneOf(known, board), script: played };
}
/** What a narrator needs for `known`: its folder, card title, redacted digest, reply context and script facts. */
export interface NarratorJob {
  root: string;
  title: string;
  digest: StoryDigest;
  ctx: { storyId: string; memberIds: readonly string[]; hunkCount: number };
  facts: ScriptFacts;
}
export function narratorJobOf(known: KnownStory): NarratorJob {
  const digest = buildDigest(known.story, known.changes, known.stats);
  const ctx = { storyId: known.story.id, memberIds: [...known.memberIds], hunkCount: digest.hunks.length };
  return { root: known.story.root, title: titleOf(known.story), digest, ctx, facts: storyScriptFacts(known.story) };
}
/** The v2 record of `result` for the short cache, stored at `now` (ms). */
export function storedShortOf(known: KnownStory, result: NarrationResult, folder: StoredFolder, now: number): StoredShort {
  const { storyboard, script } = result;
  const { scene, file } = sceneOf(known, storyboard);
  const card = buildStoryCard(known.story, {
    stats: known.stats,
    files: known.changes.files,
    complete: known.complete,
    short: "ready",
    narrator: storyboard.source,
    notice: null,
    title: storyboard.title,
  });
  return { v: 2, storyboard, card, scene, file, folder: { ...folder }, savedAt: now, script };
}
