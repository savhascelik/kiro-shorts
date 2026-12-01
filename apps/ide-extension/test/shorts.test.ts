// Shorts with an in-memory store and a real NarratorService over a fake CLI
// runner: no real kiro-cli runs.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { CliRunner } from "../src/host/narrator/cli-run";
import type { CliStatus } from "../src/host/narrator/cli-status";
import { NarratorService } from "../src/host/narrator/narrator-service";
import { MAX_STORED_SHORTS, ShortStore } from "../src/host/narrator/short-store";
import { FALLBACK_NOTICES, Shorts } from "../src/host/shorts";
import type { Story } from "../src/host/story/group-stories";
import type { KnownStory } from "../src/host/story/story-engine";
import type { HostMessage } from "../src/shared/messages";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { isStoredShort, type StoredShort } from "../src/shared/stored-short";
import { isShort, type Storyboard } from "../src/shared/storyboard";
import { fallbackSceneScript, isSceneScript } from "@kiro-shorts/scene-script";
import { AI_REPLY } from "./fixtures/story-diff";
import { CHANGES, STATS, sessionStory } from "./fixtures/narrator-story";
import { FOLDER, recordOf } from "./fixtures/stored-short";
import { episode } from "./fixtures/story-episodes";
import { CARD, SCENE, STORYBOARD, scriptFor } from "./webview/story-fixtures";
const SETUP_AT = 50_000;
const SAVED_AT = 70_000;
function known(story: Story, worthy = true): KnownStory {
  return { story, memberIds: story.members.map(({ episode }) => episode.id), stats: STATS, changes: CHANGES, worthy, complete: true };
}
interface Options {
  /** A real store instead of the in-memory one. */
  store?: ShortStore;
  settings?: Partial<Settings>;
  setupDone?: boolean;
  trusted?: boolean;
  cli?: CliStatus["cli"];
  stdout?: string;
  /** v0.2 storyboards already on disk. */
  stored?: Storyboard[];
  /** v2 records already on disk. */
  records?: StoredShort[];
  /** Hidden (deleted) story ids. */
  hidden?: Set<string>;
}
function setup(stories: KnownStory[], options: Options = {}) {
  const boards = new Map<string, Storyboard>((options.stored ?? []).map((board) => [board.storyId, board]));
  const records = new Map<string, StoredShort>((options.records ?? []).map((record) => [record.storyboard.storyId, record]));
  for (const record of records.values()) boards.set(record.storyboard.storyId, record.storyboard);
  const posts: HostMessage[] = [];
  const runs: (readonly string[])[] = [];
  const runner: CliRunner = async (args) => {
    runs.push(args);
    return { code: 0, stdout: options.stdout ?? AI_REPLY, stderr: "", timedOut: false, failed: false };
  };
  const detect = vi.fn(async (): Promise<CliStatus> => ({ cli: options.cli ?? "ready", version: "2.27.0", path: "/bin/kiro-cli" }));
  const narrator = new NarratorService({ detect, makeRunner: () => runner, makeTempDir: () => "/tmp/x", removeDir: () => undefined });
  const settings: Settings = { ...DEFAULT_SETTINGS, ...options.settings };
  const shorts = new Shorts({
    story: (id) => stories.find((entry) => entry.story.id === id),
    store: options.store ?? {
      get: (id) => boards.get(id) ?? null,
      snapshot: (id) => records.get(id) ?? null,
      put: (record) => {
        records.set(record.storyboard.storyId, record);
        boards.set(record.storyboard.storyId, record.storyboard);
        return true;
      },
      all: () => [...boards.values()],
    },
    narrator,
    settings: () => settings,
    setupDone: () => options.setupDone ?? true,
    setupDoneAt: () => ((options.setupDone ?? true) ? SETUP_AT : null),
    trusted: () => options.trusted ?? true,
    folder: () => FOLDER,
    now: () => SAVED_AT,
    post: async (message) => posts.push(message),
    hidden: () => options.hidden ?? new Set(),
  });
  return { shorts, boards, records, posts, runs, detect };
}
const shortPosts = (posts: HostMessage[]) => posts.filter((m): m is Extract<HostMessage, { type: "short" }> => m.type === "short");
const STORY = known(sessionStory("Make the narrator voice a little warmer.")); // ends at 61000, after SETUP_AT
describe("Shorts.open", () => {
  it("makes and stores a template short in automatic mode without any narrator run", async () => {
    const { shorts, boards, posts, detect } = setup([STORY]);
    await shorts.open(STORY.story.id);
    const [post] = shortPosts(posts);
    expect(post?.short?.storyboard.source).toBe("template");
    expect(post?.short?.storyboard.fallbackReason).toBe("no-ai");
    expect(post?.writing).toBe(false);
    expect(boards.get(STORY.story.id)?.memberIds).toEqual(STORY.memberIds);
    expect(detect).not.toHaveBeenCalled();
  });
  it("answers null in manual mode and serves the stored short only for the same members", async () => {
    const stories = [STORY];
    const { shorts, posts } = setup(stories, { settings: { shorts: "manual" } });
    await shorts.open(STORY.story.id);
    expect(shortPosts(posts)[0]?.short).toBeNull();
    await shorts.make(STORY.story.id);
    await shorts.open(STORY.story.id);
    expect(shortPosts(posts).at(-1)?.short?.storyboard.source).toBe("ai");
    const grown = { ...STORY, memberIds: [...STORY.memberIds, "later-member"] };
    stories[0] = grown;
    await shorts.open(STORY.story.id);
    expect(shortPosts(posts).at(-1)?.short).toBeNull();
    expect(shorts.info(grown).short).toBe("none");
  });
  it("rebuilds an old stored template short on open, keeping its reason, and leaves an AI short alone", async () => {
    const old: Storyboard = {
      v: 1,
      storyId: STORY.story.id,
      memberIds: [...STORY.memberIds],
      source: "template",
      model: null,
      title: "Task: an old machine brief",
      language: "en",
      persona: "mad-scientist",
      mood: "calm",
      beats: [{ kind: "hook", narration: "Here is what Kiro built with you." }, { kind: "result", narration: "1 line in, 0 out." }],
      codeMoment: null,
      fallbackReason: "signed-out",
    };
    const { shorts, boards, posts } = setup([STORY], { stored: [old] });
    await shorts.open(STORY.story.id);
    const fresh = boards.get(STORY.story.id);
    expect(fresh?.title).toBe("Make the narrator voice a little warmer");
    expect(fresh?.fallbackReason).toBe("signed-out");
    expect(shortPosts(posts)[0]?.short?.storyboard).toEqual(fresh);
    const ai: Storyboard = { ...old, source: "ai", model: "auto", fallbackReason: null };
    const paid = setup([STORY], { stored: [ai] });
    await paid.shorts.open(STORY.story.id);
    expect(paid.boards.get(STORY.story.id)).toBe(ai);
    expect(shortPosts(paid.posts)[0]?.short?.storyboard).toBe(ai);
  });
  it("stores the short as a v2 record with a card snapshot, its scene and its folder", async () => {
    const { shorts, records } = setup([STORY]);
    await shorts.open(STORY.story.id);
    const record = records.get(STORY.story.id);
    expect(isStoredShort(record)).toBe(true);
    expect([record?.folder, record?.savedAt, record?.script]).toEqual([FOLDER, SAVED_AT, null]);
    expect(record?.card).toMatchObject({ id: STORY.story.id, short: "ready", narrator: "template", notice: null });
    expect(record?.scene?.path).toBe(CHANGES.files[0]?.path);
    expect(record?.file).toEqual(CHANGES.files[0]);
  });
  it("answers a story the engine does not know from its stored record, else with null", async () => {
    const file = CARD.files[0] ?? null;
    const { shorts, posts } = setup([], { records: [recordOf(STORYBOARD, { scene: SCENE, file })] });
    await shorts.open(STORYBOARD.storyId);
    await shorts.open("unknown-story");
    const script = scriptFor(STORYBOARD);
    expect(shortPosts(posts)).toEqual([
      { type: "short", storyId: STORYBOARD.storyId, short: { storyboard: STORYBOARD, scene: SCENE, file, script }, writing: false },
      { type: "short", storyId: "unknown-story", short: null, writing: false },
    ]);
  });
  it("plays a record's narrator script only with animated shorts on", async () => {
    const own = { ...scriptFor(STORYBOARD), seed: "own" };
    const records = [recordOf(STORYBOARD, { script: own })];
    const on = setup([], { records, settings: { animated: true } });
    await on.shorts.open(STORYBOARD.storyId);
    expect(shortPosts(on.posts)[0]?.short?.script).toEqual(own);
    const off = setup([], { records });
    await off.shorts.open(STORYBOARD.storyId);
    expect(shortPosts(off.posts)[0]?.short?.script).toEqual(scriptFor(STORYBOARD));
  });
  it("gives the code moment's scene a display path and its file", async () => {
    const { shorts, posts } = setup([STORY]);
    await shorts.open(STORY.story.id);
    const short = shortPosts(posts)[0]?.short;
    expect(short?.storyboard.codeMoment).toBe(0);
    expect(short?.scene?.path).toBe(CHANGES.files[0]?.path);
    expect(short?.file).toEqual(CHANGES.files[0]);
  });
});
describe("Shorts.liveEntries", () => {
  it("lists the worthy stories with a short, making the template first in automatic mode", () => {
    const unworthy = known({ ...STORY.story, id: "unworthy" }, false);
    const { shorts, records } = setup([STORY, unworthy]);
    const entries = shorts.liveEntries([STORY, unworthy]);
    expect(entries.map((entry) => [entry.card.id, entry.storyboard.source, entry.hasScene, entry.folder])).toEqual([
      [STORY.story.id, "template", true, FOLDER],
    ]);
    expect(entries[0]?.card.short).toBe("ready");
    expect([...records.keys()]).toEqual([STORY.story.id]);
    const manual = setup([STORY], { settings: { shorts: "manual" } });
    expect(manual.shorts.liveEntries([STORY])).toEqual([]);
  });
  it("titles cards and entries by the stored AI storyboard, not by the prompt", () => {
    const ai: Storyboard = {
      ...STORYBOARD,
      storyId: STORY.story.id,
      memberIds: [...STORY.memberIds],
      source: "ai",
      model: "auto",
      fallbackReason: null,
      title: "Rest in peace",
    };
    const { shorts } = setup([STORY], { stored: [ai] });
    expect(shorts.info(STORY).title).toBe("Rest in peace");
    expect(shorts.liveEntries([STORY])[0]?.card.title).toBe("Rest in peace");
    expect(setup([STORY]).shorts.info(STORY).title).toBeNull();
    expect(setup([STORY], { stored: [ai], settings: { shorts: "off" } }).shorts.info(STORY).title).toBeNull();
  });
  it("stores the card snapshot with the storyboard title", async () => {
    const { shorts, records } = setup([STORY]);
    await shorts.make(STORY.story.id);
    expect(records.get(STORY.story.id)?.card.title).toBe("The feed learns to tell stories");
  });
});
describe("Shorts.make", () => {
  it("posts writing with a template, then the AI short, and stores it", async () => {
    const { shorts, boards, posts, runs } = setup([STORY]);
    const changed: string[] = [];
    const ready: string[] = [];
    shorts.onChange((id) => changed.push(id));
    shorts.onReady((id) => ready.push(id));
    const pending = shorts.make(STORY.story.id);
    expect(shorts.info(STORY).short).toBe("writing");
    await pending;
    const [writing, done] = shortPosts(posts);
    expect([writing?.writing, writing?.short?.storyboard.source]).toEqual([true, "template"]);
    expect([done?.writing, done?.short?.storyboard.source, done?.short?.storyboard.title]).toEqual([
      false,
      "ai",
      "The feed learns to tell stories",
    ]);
    expect(runs).toEqual([["chat", "--no-interactive", "--trust-tools="]]);
    expect(boards.get(STORY.story.id)?.source).toBe("ai");
    expect(shorts.info(STORY)).toEqual({ short: "ready", narrator: "ai", notice: null, title: "The feed learns to tell stories" });
    expect(changed).toEqual([STORY.story.id, STORY.story.id]);
    expect(ready).toEqual([STORY.story.id]);
  });
  it("stores the narrator's scenes with animated shorts on and posts the fallback script when it is off", async () => {
    const reply = JSON.parse(AI_REPLY) as Storyboard;
    const facts = { workflow: false, testsPassed: 0, testsFailed: 0 };
    const beats = reply.beats.map((beat) => beat.kind);
    const own = fallbackSceneScript({ seed: "own", narrator: "crypt-keeper", mood: "eerie", beats, ...facts }).shots;
    const stdout = JSON.stringify({ ...reply, scenes: own });
    const on = setup([STORY], { stdout, settings: { animated: true } });
    await on.shorts.make(STORY.story.id);
    const stored = on.records.get(STORY.story.id);
    expect(stored?.script).toEqual({ v: 1, seed: STORY.story.id, shots: own });
    const posted = shortPosts(on.posts).at(-1)?.short;
    expect(posted?.script).toEqual(stored?.script);
    const off = setup([STORY], { records: stored === undefined ? [] : [stored] });
    await off.shorts.open(STORY.story.id);
    const plain = shortPosts(off.posts)[0]?.short;
    expect(plain?.storyboard.source).toBe("ai");
    expect(plain?.script).toEqual(fallbackSceneScript({ seed: STORY.story.id, narrator: "ghost", mood: "calm", beats, ...facts }));
  });
  it("posts a script for every beat of every short", async () => {
    const { shorts, posts } = setup([STORY]);
    await shorts.open(STORY.story.id);
    await shorts.make(STORY.story.id);
    const all = shortPosts(posts).map((post) => post.short);
    expect(all.length).toBeGreaterThan(1);
    for (const short of all) {
      expect(short).not.toBeNull();
      if (short === null) continue;
      expect(isSceneScript(short.script, short.storyboard.beats.map((beat) => beat.kind))).toBe(true);
      expect(isShort(short)).toBe(true);
    }
  });
  it("keeps the template with a notice when the narrator reply is unusable", async () => {
    const { shorts } = setup([STORY], { stdout: "not json" });
    await shorts.make(STORY.story.id);
    expect(shorts.info(STORY)).toEqual({
      short: "ready",
      narrator: "template",
      notice: FALLBACK_NOTICES["invalid-output"],
      title: "Make the narrator voice a little warmer",
    });
  });
  it("never runs the CLI in Restricted Mode", async () => {
    const { shorts, boards, runs, detect } = setup([STORY], { trusted: false });
    await shorts.make(STORY.story.id);
    expect(boards.get(STORY.story.id)?.fallbackReason).toBe("restricted");
    expect(runs).toEqual([]);
    expect(detect).not.toHaveBeenCalled();
  });
});
describe("Shorts.storyCompleted", () => {
  it("narrates a worthy story that ended after setup once, and never twice", async () => {
    const { shorts, runs } = setup([STORY]);
    await shorts.storyCompleted(STORY);
    await shorts.storyCompleted(STORY);
    expect(runs).toHaveLength(1);
  });
  it("does not retry automatically after a failed run", async () => {
    const { shorts, detect } = setup([STORY], { cli: "signed-out" });
    await shorts.storyCompleted(STORY);
    await shorts.storyCompleted(STORY);
    expect(detect).toHaveBeenCalledTimes(1);
  });
  it("narrates over a template that open() stored while the story ran", async () => {
    const { shorts, runs } = setup([STORY]);
    await shorts.open(STORY.story.id);
    await shorts.storyCompleted(STORY);
    expect(runs).toHaveLength(1);
  });
  it("does not pay again when the story's oldest member left the window and the story got a new id", async () => {
    const first = episode({ session: "sess_long", start: 1000, stop: 30000, prompt: "Build the story feed." });
    const second = episode({ session: "sess_long", start: 30500, stop: 61000, prompt: "Polish the feed." });
    const full: Story = {
      id: first.id,
      root: "r",
      kind: "session",
      members: [{ episode: first, role: "turn" }, { episode: second, role: "turn" }],
      startedAt: 1000,
      endedAt: 61000,
      closed: false,
    };
    const evicted = known({ ...full, id: second.id, members: [{ episode: second, role: "turn" }], startedAt: 30500 });
    const live = setup([known(full), evicted]);
    await live.shorts.storyCompleted(known(full));
    await live.shorts.storyCompleted(evicted);
    expect(live.runs).toHaveLength(1);
    const reloaded = setup([evicted], { stored: [...live.boards.values()] });
    await reloaded.shorts.storyCompleted(evicted);
    expect(reloaded.runs).toEqual([]);
    const grown = known({ ...evicted.story, members: [...evicted.story.members, { episode: episode({ session: "sess_long", start: 70000, stop: 80000, prompt: "More." }), role: "turn" }] });
    await reloaded.shorts.storyCompleted(grown);
    expect(reloaded.runs).toHaveLength(1);
  });
  it("keeps a paid short through store pruning, so a reload does not pay again", async () => {
    const root = mkdtempSync(join(tmpdir(), "ks-shorts-"));
    try {
      const store = new ShortStore(join(root, "stories"));
      const live = setup([STORY], { store });
      await live.shorts.storyCompleted(STORY);
      expect(live.runs).toHaveLength(1);
      const scrolled = Array.from({ length: MAX_STORED_SHORTS }, (_, i) => known({ ...STORY.story, id: `scrolled-${i}` }));
      const browsing = setup(scrolled, { store });
      for (const entry of scrolled) await browsing.shorts.open(entry.story.id);
      expect(browsing.runs).toEqual([]);
      const reloaded = setup([STORY], { store });
      await reloaded.shorts.storyCompleted(STORY);
      expect(reloaded.runs).toEqual([]);
      expect(store.get(STORY.story.id)?.source).toBe("ai");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it("runs nothing before setup, for backlog stories, unworthy stories, manual mode or Restricted Mode", async () => {
    const backlog = known({ ...STORY.story, id: "old", endedAt: SETUP_AT - 1 });
    const cases = [
      setup([STORY], { setupDone: false }),
      setup([STORY], { settings: { shorts: "manual" } }),
      setup([STORY], { settings: { shorts: "off" } }),
      setup([STORY], { trusted: false }),
    ];
    for (const { shorts } of cases) await shorts.storyCompleted(STORY);
    const plain = setup([backlog, known(STORY.story, false)]);
    await plain.shorts.storyCompleted(backlog);
    await plain.shorts.storyCompleted(known(STORY.story, false));
    for (const { runs, detect } of [...cases, plain]) {
      expect(runs).toEqual([]);
      expect(detect).not.toHaveBeenCalled();
    }
  });
});
describe("hidden (deleted) stories", () => {
  it("are never narrated, listed, made or opened, and forget reports a change", async () => {
    const hidden = new Set([STORY.story.id]);
    const { shorts, runs, detect, posts, boards } = setup([STORY], { hidden });
    await shorts.storyCompleted(STORY);
    await shorts.make(STORY.story.id);
    expect(runs).toEqual([]);
    expect(detect).not.toHaveBeenCalled();
    expect(shorts.liveEntries([STORY])).toEqual([]);
    await shorts.open(STORY.story.id);
    expect(shortPosts(posts)).toEqual([{ type: "short", storyId: STORY.story.id, short: null, writing: false }]);
    expect(boards.has(STORY.story.id)).toBe(false);
    const changed: string[] = [];
    shorts.onChange((id) => changed.push(id));
    hidden.clear();
    shorts.forget(STORY.story.id);
    expect(changed).toEqual([STORY.story.id]);
    expect(shorts.liveEntries([STORY])).toHaveLength(1);
  });
  it("drop a short whose story was deleted while the narrator wrote it", async () => {
    const hidden = new Set<string>();
    const { shorts, runs, detect, posts, boards } = setup([STORY], { hidden });
    const ready: string[] = [];
    shorts.onReady((id) => ready.push(id));
    detect.mockImplementationOnce(async () => {
      hidden.add(STORY.story.id); // Delete pressed while the run is under way.
      return { cli: "ready", version: "2.27.0", path: "/bin/kiro-cli" };
    });
    await shorts.make(STORY.story.id);
    expect(runs).toHaveLength(1);
    expect(boards.has(STORY.story.id)).toBe(false);
    expect(ready).toEqual([]);
    expect(shortPosts(posts).map((post) => post.short?.storyboard.source)).toEqual(["template"]);
    expect(shorts.info(STORY).short).toBe("none");
  });
  it("are never adopted from a late Kiro chat reply", async () => {
    const hidden = new Set([STORY.story.id]);
    const { shorts, posts, boards } = setup([STORY], { hidden });
    const ready: string[] = [];
    shorts.onReady((id) => ready.push(id));
    const storyboard = { ...STORYBOARD, storyId: STORY.story.id, memberIds: [...STORY.memberIds] };
    expect(await shorts.adopt(STORY.story.id, STORY.memberIds, { storyboard, script: null })).toBe(false);
    expect(boards.has(STORY.story.id)).toBe(false);
    expect(shortPosts(posts)).toEqual([]);
    expect(ready).toEqual([]);
    hidden.clear(); // After an Undo the same reply is adopted.
    expect(await shorts.adopt(STORY.story.id, STORY.memberIds, { storyboard, script: null })).toBe(true);
    expect(ready).toEqual([STORY.story.id]);
  });
  it("answer null for a hidden record of another window", async () => {
    const other = recordOf({ ...STORYBOARD, storyId: "other-1" });
    const { shorts, posts } = setup([], { records: [other], hidden: new Set(["other-1"]) });
    await shorts.open("other-1");
    expect(shortPosts(posts)[0]?.short).toBeNull();
  });
});
