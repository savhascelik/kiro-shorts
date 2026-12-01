import { describe, expect, it } from "vitest";
import { buildChannelEntries, type LiveEntry } from "../src/host/channel/channel-entries";
import type { StoryCard } from "../src/shared/story";
import type { Storyboard } from "../src/shared/storyboard";
import { FOLDER, OTHER_FOLDER, recordOf } from "./fixtures/stored-short";
import { CARD, STORYBOARD, scriptFor } from "./webview/story-fixtures";
const boardOf = (id: string): Storyboard => ({ ...STORYBOARD, storyId: id, memberIds: [id] });
const cardOf = (id: string, endedAt: number): StoryCard => ({ ...CARD, id, endedAt });
const live = (id: string, endedAt: number): LiveEntry => ({
  card: cardOf(id, endedAt),
  storyboard: boardOf(id),
  script: scriptFor(boardOf(id)),
  hasScene: true,
  folder: FOLDER,
});
describe("buildChannelEntries", () => {
  it("lists live entries and the snapshots not already live, newest first, with here and watched", () => {
    const entries = buildChannelEntries({
      live: [live("a", 500), live("b", 300)],
      snapshots: [
        recordOf(boardOf("a"), { card: cardOf("a", 900) }),
        recordOf(boardOf("c"), { card: cardOf("c", 400), folder: OTHER_FOLDER }),
        recordOf(boardOf("d"), { card: cardOf("d", 800), scene: null }),
      ],
      watched: new Set(["b", "c"]),
      hidden: new Set(),
      hereKeys: new Set([FOLDER.key]),
      animated: false,
      max: 100,
    });
    expect(entries.map((entry) => [entry.card.id, entry.card.endedAt, entry.folder, entry.here, entry.watched, entry.hasScene, entry.local])).toEqual([
      ["d", 800, "work", true, false, false, false],
      ["a", 500, "work", true, false, true, true],
      ["c", 400, "other-repo", false, true, false, false],
      ["b", 300, "work", true, true, true, true],
    ]);
  });
  it("titles a snapshot by its storyboard, not by the prompt title its v0.3 card kept", () => {
    const board = { ...boardOf("s"), title: "Rest in peace" };
    const entries = buildChannelEntries({
      live: [],
      snapshots: [recordOf(board, { card: { ...cardOf("s", 10), title: "evet onu ben yapmadım, stash'e alıp" } })],
      watched: new Set(),
      hidden: new Set(),
      hereKeys: new Set(),
      animated: false,
      max: 10,
    });
    expect(entries[0]?.card.title).toBe("Rest in peace");
  });
  it("keeps a live entry ahead of a snapshot that ended at the same time, and cuts to max", () => {
    const entries = buildChannelEntries({
      live: [live("live", 500)],
      snapshots: [recordOf(boardOf("stored"), { card: cardOf("stored", 500) }), recordOf(boardOf("old"), { card: cardOf("old", 1) })],
      watched: new Set(),
      hidden: new Set(),
      hereKeys: new Set(),
      animated: false,
      max: 2,
    });
    expect(entries.map((entry) => [entry.card.id, entry.here])).toEqual([
      ["live", false],
      ["stored", false],
    ]);
  });
  it("plays a record's narrator script only while animated shorts are on", () => {
    const board = boardOf("s");
    const own = { ...scriptFor(board), seed: "own" };
    const input = { live: [], snapshots: [recordOf(board, { script: own })], watched: new Set<string>(), hidden: new Set<string>(), hereKeys: new Set<string>(), max: 10 };
    expect(buildChannelEntries({ ...input, animated: true })[0]?.script).toEqual(own);
    expect(buildChannelEntries({ ...input, animated: false })[0]?.script).toEqual(scriptFor(board));
    const plain = buildChannelEntries({ ...input, snapshots: [recordOf(board)], animated: true });
    expect(plain[0]?.script).toEqual(scriptFor(board));
  });
  it("leaves out hidden (deleted) stories, live or stored", () => {
    const entries = buildChannelEntries({
      live: [live("a", 500), live("b", 300)],
      snapshots: [recordOf(boardOf("c"), { card: cardOf("c", 400) }), recordOf(boardOf("d"), { card: cardOf("d", 200) })],
      watched: new Set(),
      hidden: new Set(["a", "c"]),
      hereKeys: new Set(),
      animated: false,
      max: 10,
    });
    expect(entries.map((entry) => entry.card.id)).toEqual(["b", "d"]);
  });
});
