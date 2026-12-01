import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoMode, DEMO_FOLDER } from "../src/host/demo/demo-mode";
import { demoFeed, guardDemoActions } from "../src/host/demo/demo-feed";
import { loadDemoPack } from "../src/host/demo/demo-pack";
import type { StoryFeed } from "../src/host/reels-controller";
import type { ViewActions } from "../src/host/view-messages";
import type { HostMessage } from "../src/shared/messages";
import { recordOf } from "./fixtures/stored-short";
import { STORYBOARD } from "./webview/story-fixtures";
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "kiro-shorts-demo-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const ID = STORYBOARD.storyId;
/** A small fixture pack: one short with audio for its first beat, one entry whose file is missing. */
function writePack(): void {
  mkdirSync(join(dir, "shorts"), { recursive: true });
  mkdirSync(join(dir, "audio", ID), { recursive: true });
  writeFileSync(join(dir, "shorts", `${ID}.json`), JSON.stringify(recordOf(STORYBOARD)));
  writeFileSync(join(dir, "audio", ID, "0.wav"), Buffer.alloc(100, 2));
  writeFileSync(join(dir, "audio", ID, "0.words.json"), JSON.stringify({ v: 1, words: [{ word: "Hi", startMs: 0, endMs: 200 }] }));
  const shorts = [{ storyId: ID, file: `shorts/${ID}.json` }, { storyId: "gone", file: "shorts/gone.json" }, { storyId: "esc", file: "../outside.json" }];
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ v: 1, shorts }));
}
describe("loadDemoPack", () => {
  it("reads the manifest, the short records and their audio, and skips missing or escaping entries", () => {
    writePack();
    const pack = loadDemoPack(dir);
    expect(pack).toHaveLength(1);
    expect(pack?.[0]?.record.storyboard.storyId).toBe(ID);
    expect(pack?.[0]?.audio?.beats[0]?.words).toEqual([{ word: "Hi", startMs: 0, endMs: 200 }]);
    expect(pack?.[0]?.audio?.beats[1]).toBeNull();
  });
  it("is null for a missing, invalid or empty pack", () => {
    expect(loadDemoPack(join(dir, "nope"))).toBeNull();
    writeFileSync(join(dir, "manifest.json"), "{ nope");
    expect(loadDemoPack(dir)).toBeNull();
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ v: 1, shorts: [] }));
    expect(loadDemoPack(dir)).toBeNull();
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ v: 2, shorts: [] }));
    expect(loadDemoPack(dir)).toBeNull();
  });
});
describe("DemoMode", () => {
  it("lists demo cards and entries marked Demo, opens a short and its audio, and leaves the mode", async () => {
    writePack();
    const posts: HostMessage[] = [];
    const demo = new DemoMode(dir, async (message) => void posts.push(message));
    const changes = vi.fn();
    demo.onChange(changes);
    expect(demo.active()).toBe(false);
    expect(demo.cards()).toEqual([]);
    expect(demo.enter()).toBe(true);
    expect(changes).toHaveBeenCalledTimes(1);
    expect(demo.has(ID)).toBe(true);
    expect(demo.cards().map((card) => card.id)).toEqual([ID]);
    expect(demo.entries().map((entry) => [entry.card.id, entry.folder, entry.here, entry.local])).toEqual([[ID, DEMO_FOLDER, true, false]]);
    await demo.open(ID);
    await demo.audio(ID);
    expect(posts[0]).toMatchObject({ type: "short", storyId: ID, writing: false, short: { storyboard: { storyId: ID } } });
    expect(posts[1]).toMatchObject({ type: "audio", storyId: ID, audio: { persona: STORYBOARD.persona } });
    demo.exit();
    expect(demo.has(ID)).toBe(false);
    await demo.open(ID);
    expect(posts).toHaveLength(2);
  });
  it("does not turn on without a pack", () => {
    const demo = new DemoMode(join(dir, "none"), async () => undefined);
    expect(demo.enter()).toBe(false);
    expect(demo.active()).toBe(false);
  });
});
describe("demoFeed", () => {
  function setup() {
    writePack();
    const posts: HostMessage[] = [];
    const demo = new DemoMode(dir, async (message) => void posts.push(message));
    const base = {
      loaded: () => true,
      cards: () => [],
      root: () => "/work",
      open: vi.fn(async () => undefined),
      make: vi.fn(async () => undefined),
      onChange: () => ({ dispose: () => undefined }),
      onReady: () => ({ dispose: () => undefined }),
    } as unknown as StoryFeed;
    const neural = { request: vi.fn(async () => undefined) };
    const missing = vi.fn();
    const feed = demoFeed(base, demo, neural, missing);
    return { demo, base, neural, missing, feed, posts };
  }
  it("uses the user's own feed until demo mode is on and the demo pack while it is", async () => {
    const { demo, base, neural, feed } = setup();
    await feed.open("own");
    await feed.audio?.("own");
    expect(base.open).toHaveBeenCalledWith("own");
    expect(neural.request).toHaveBeenCalledWith("own");
    await feed.setDemo?.(true);
    expect(demo.active()).toBe(true);
    expect(feed.cards().map((card) => card.id)).toEqual([ID]);
    expect(feed.root(ID)).toBeUndefined();
    await feed.make(ID);
    expect(base.make).not.toHaveBeenCalled();
    await feed.open("own");
    expect(base.open).toHaveBeenCalledTimes(2);
    await feed.setDemo?.(false);
    expect(feed.cards()).toEqual([]);
  });
  it("tells the user when the pack is missing", async () => {
    const { feed, missing, demo } = setup();
    rmSync(join(dir, "manifest.json"));
    await feed.setDemo?.(true);
    expect(missing).toHaveBeenCalledTimes(1);
    expect(demo.active()).toBe(false);
  });
  it("ignores starring, deleting, watching and Kiro chat for demo stories only", async () => {
    const { demo } = setup();
    demo.enter();
    const actions = {
      markWatched: vi.fn(),
      narrateInChat: vi.fn(async () => undefined),
      star: vi.fn(async () => undefined),
      deleteShort: vi.fn(async () => undefined),
      undoDelete: vi.fn(async () => undefined),
      openChannel: vi.fn(async () => undefined),
    } as unknown as ViewActions;
    const guarded = guardDemoActions(actions, demo);
    guarded.markWatched(ID);
    await guarded.star(ID, true);
    await guarded.deleteShort(ID);
    await guarded.undoDelete(ID);
    await guarded.narrateInChat(ID);
    expect(actions.markWatched).not.toHaveBeenCalled();
    expect(actions.star).not.toHaveBeenCalled();
    expect(actions.deleteShort).not.toHaveBeenCalled();
    await guarded.star("own", true);
    guarded.markWatched("own");
    expect(actions.star).toHaveBeenCalledWith("own", true);
    expect(actions.markWatched).toHaveBeenCalledWith("own");
    await guarded.openChannel();
    expect(actions.openChannel).toHaveBeenCalled();
  });
});
