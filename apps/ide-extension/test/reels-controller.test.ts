// ReelsController with a fake view and status bar over the real setup flow,
// story engine and shorts. Git, the clock and Kiro CLI are fakes, setup
// writes into a temp home only, and no real kiro-cli runs.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget } from "../src/hooks/install-target";
import type { CliRunner } from "../src/host/narrator/cli-run";
import { NarratorService } from "../src/host/narrator/narrator-service";
import { checkNode } from "../src/host/node-check";
import { ReelsController, storyFeed } from "../src/host/reels-controller";
import { recordingScope } from "../src/host/recording-state";
import { SetupFlow } from "../src/host/setup-flow";
import { Shorts } from "../src/host/shorts";
import type { StoryEntry } from "../src/host/story/group-stories";
import { StoryEngine } from "../src/host/story/story-engine";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import type { StoredShort } from "../src/shared/stored-short";
import type { RecordingScope } from "../src/shared/view-state";
import { FOLDER } from "./fixtures/stored-short";
import { AI_REPLY, STORY_DIFF } from "./fixtures/story-diff";
import { episode } from "./fixtures/story-episodes";
import { EventEmitter, Uri, resetStub, shownDocuments, workspace } from "./vscode-stub";
vi.mock("../src/host/node-check", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/host/node-check")>()),
  checkNode: vi.fn(),
}));
class FakeMemento {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  async update(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
  }
}
const tree = (n: number): string => n.toString(16).padStart(40, "0");
let base: string;
let home: string;
let work: string;
let posts: HostMessage[];
let statuses: [RecordingScope, number][];
let badges: number[];
let runs: (readonly string[])[];
let detects: number;
let actionCalls: string[];
let hidden: Set<string>;
let settings: Settings;
let shorts: Shorts;
let engine: StoryEngine;
let controller: ReelsController;
const entries: StoryEntry[] = [];
const messages = new EventEmitter<WebviewMessage>();
const visibility = new EventEmitter<boolean>();
const settingsChanges = new EventEmitter<void>();
const view = { isVisible: false, isReady: false };
const byType = <T extends HostMessage["type"]>(type: T) =>
  posts.filter((m): m is Extract<HostMessage, { type: T }> => m.type === type);
const lastState = () => byType("state").at(-1)?.state;
const send = async (message: WebviewMessage): Promise<void> => {
  // Like ReelsViewProvider: the view is ready before listeners see `ready`.
  if (message.type === "ready") view.isReady = true;
  messages.fire(message);
  await new Promise((resolve) => setTimeout(resolve, 20));
};
beforeEach(async () => {
  resetStub();
  vi.mocked(checkNode).mockResolvedValue({ ok: true, version: "v20.19.0" });
  base = mkdtempSync(join(tmpdir(), "ks-ctrl-"));
  home = join(base, "home");
  work = join(base, "work");
  mkdirSync(join(base, "extension", "dist", "recorder"), { recursive: true });
  writeFileSync(join(base, "extension", "dist", "recorder", "recorder.mjs"), "process.exit(0);\n");
  mkdirSync(join(work, "src"), { recursive: true });
  writeFileSync(join(work, "src", "a.ts"), "const a = 1;\nconst b = 3;\nconst c = 4;\n");
  workspace.workspaceFolders = [{ uri: Uri.file(work), name: "ws", index: 0 }];
  posts = [];
  statuses = [];
  badges = [];
  runs = [];
  detects = 0;
  actionCalls = [];
  hidden = new Set();
  settings = { ...DEFAULT_SETTINGS };
  view.isVisible = false;
  view.isReady = false;
  entries.length = 0;
  entries.push({
    episode: episode({
      session: "sess_a",
      start: 1000,
      stop: 2000,
      prompt: "Add the story feed",
      treeStart: tree(1),
      treeEnd: tree(2),
      changes: ["src/a.ts", "src/b.ts"],
    }),
    root: work,
  });
  const globalState = new FakeMemento();
  const context = { globalState, extensionUri: Uri.file(join(base, "extension")) } as unknown as ExtensionContext;
  const rc = { context, homeDir: home };
  const post = async (message: HostMessage) => (view.isReady ? (posts.push(message), true) : false);
  engine = new StoryEngine({
    episodes: () => entries,
    numstat: async () => ({ files: 2, added: 4, removed: 1 }),
    diff: async () => STORY_DIFF,
    now: () => 10_000_000,
    activeAt: () => null,
    trusted: () => workspace.isTrusted,
    timer: () => ({ dispose: () => undefined }),
  });
  const runner: CliRunner = async (args) => {
    runs.push(args);
    return { code: 0, stdout: AI_REPLY, stderr: "", timedOut: false, failed: false };
  };
  const detect = async () => {
    detects += 1;
    return { cli: "ready" as const, version: "2.27.0", path: "/bin/kiro-cli" };
  };
  const setup = new SetupFlow({
    rc,
    scope: () => recordingScope([work], home),
    writeSettings: async (next) => void (settings = next),
    now: () => 5000,
    detect,
    listModels: async () => ["auto", "claude-sonnet-4.5"],
    checkLm: async () => ({ state: "none", models: [] }),
    changed: () => void controller.refresh(),
  });
  const stored = new Map<string, StoredShort>();
  shorts = new Shorts({
    story: (id) => engine.story(id),
    store: {
      get: (id) => stored.get(id)?.storyboard ?? null,
      snapshot: (id) => stored.get(id) ?? null,
      put: (record) => (stored.set(record.storyboard.storyId, record), true),
      all: () => [...stored.values()].map((record) => record.storyboard),
    },
    folder: () => FOLDER,
    now: () => 10_000_000,
    narrator: new NarratorService({ detect, makeRunner: () => runner, makeTempDir: () => base, removeDir: () => undefined }),
    settings: () => settings,
    setupDone: () => setup.done(),
    setupDoneAt: () => setup.doneAt(),
    trusted: () => workspace.isTrusted,
    hidden: () => hidden,
    post,
  });
  controller = new ReelsController({
    rc,
    view: {
      get isVisible() {
        return view.isVisible;
      },
      get isReady() {
        return view.isReady;
      },
      post,
      setBadge: (count) => void badges.push(count),
      onMessage: messages.event,
      onVisibilityChange: visibility.event,
    },
    feed: storyFeed(engine, shorts),
    setup,
    settings: { read: () => settings, onChange: settingsChanges.event },
    status: { update: (scope, unseen) => statuses.push([scope, unseen]) },
    actions: {
      markWatched: (id) => void actionCalls.push(`watched:${id}`),
      openChannel: async () => void actionCalls.push("channel"),
      openSettings: async () => void actionCalls.push("settings"),
      narrateInChat: async (id) => void actionCalls.push(`chat:${id}`),
      playing: (surface) => void actionCalls.push(`playing:${surface}`),
      star: async (id, on) => void actionCalls.push(`star:${id}:${on}`),
      deleteShort: async (id) => void actionCalls.push(`delete:${id}`),
      undoDelete: async (id) => void actionCalls.push(`undo:${id}`),
    },
    starred: () => ["starred-1"],
  });
  await engine.refresh();
});
afterEach(() => {
  controller.dispose();
  rmSync(base, { recursive: true, force: true });
});
describe("ReelsController", () => {
  it("answers ready with the state, the starred ids and the story cards", async () => {
    await send({ type: "ready" });
    expect(posts.map((m) => m.type)).toEqual(["state", "starred", "stories"]);
    expect(byType("starred")).toEqual([{ type: "starred", ids: ["starred-1"] }]);
    expect(lastState()).toMatchObject({
      recording: "off",
      restricted: false,
      setupDone: false,
      settings: DEFAULT_SETTINGS,
      narrator: { cli: "unchecked", version: null, models: [], lm: { state: "unchecked", models: [] } },
      canRecordWorkspace: true,
      setupError: null,
      paths: { globalHook: globalTarget(home).hookPath, workspaceEpisodes: join(work, ".kiro", "episodes") },
    });
    const cards = byType("stories")[0]?.stories ?? [];
    expect(cards.map((card) => [card.title, card.short, card.files.length])).toEqual([["Add the story feed", "none", 2]]);
  });
  it("saves the setup: installs the chosen scope into the temp home and marks setup done", async () => {
    await send({ type: "ready" });
    const chosen: Settings = { ...DEFAULT_SETTINGS, shorts: "manual" };
    await send({ type: "saveSetup", settings: chosen, scope: "global" });
    expect(existsSync(globalTarget(home).hookPath)).toBe(true);
    expect(existsSync(join(work, ".kiro"))).toBe(false);
    expect(lastState()).toMatchObject({ recording: "global", setupDone: true, settings: chosen });
    expect(statuses.at(-1)).toEqual(["global", 0]);
  });
  it("checks the narrator and posts checking, then the models", async () => {
    await send({ type: "ready" });
    await send({ type: "checkNarrator" });
    const clis = byType("state").map((m) => m.state.narrator.cli);
    expect(clis.slice(-2)).toEqual(["checking", "ready"]);
    expect(lastState()?.narrator.models).toEqual(["auto", "claude-sonnet-4.5"]);
  });
  it("makes a short with the fake CLI: writing first, then the AI short", async () => {
    await send({ type: "ready" });
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    await send({ type: "makeShort", id });
    await vi.waitFor(() => expect(byType("short")).toHaveLength(2));
    const [writing, done] = byType("short");
    expect([writing?.writing, writing?.short?.storyboard.source]).toEqual([true, "template"]);
    expect([done?.writing, done?.short?.storyboard.source]).toEqual([false, "ai"]);
    expect(runs).toEqual([["chat", "--no-interactive", "--trust-tools="]]);
    const shortStates = byType("stories").map((m) => m.stories[0]?.short);
    expect(shortStates.slice(-2)).toEqual(["writing", "ready"]);
    const wire = JSON.stringify(posts.filter((m) => m.type !== "state"));
    expect(wire).not.toContain(JSON.stringify(work).slice(1, -1));
    expect(wire).not.toContain(":\\\\");
  });
  it("never spawns the CLI in Restricted Mode", async () => {
    workspace.isTrusted = false;
    await engine.refresh();
    await send({ type: "ready" });
    expect(lastState()?.restricted).toBe(true);
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    await send({ type: "checkNarrator" });
    await send({ type: "makeShort", id });
    await vi.waitFor(() => expect(byType("short")).toHaveLength(2));
    expect(byType("short").at(-1)?.short?.storyboard.fallbackReason).toBe("restricted");
    expect([runs.length, detects]).toEqual([0, 0]);
  });
  it("opens a story's file in its folder", async () => {
    await send({ type: "ready" });
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    messages.fire({ type: "openFile", storyId: id, path: "src/a.ts", line: 2 });
    await vi.waitFor(() => expect(shownDocuments).toHaveLength(1));
    expect(shownDocuments[0]?.uri.fsPath).toBe(join(work, "src", "a.ts"));
    expect(shownDocuments[0]?.options?.selection?.start.line).toBe(1);
    await send({ type: "openFile", storyId: "unknown", path: "src/a.ts", line: 1 });
    expect(shownDocuments).toHaveLength(1);
  });
  it("passes watched, openChannel and openSettings to the shared actions", async () => {
    await send({ type: "ready" });
    await send({ type: "watched", id: "100-s1" });
    await send({ type: "openChannel" });
    await send({ type: "openSettings" });
    expect(actionCalls).toEqual(["watched:100-s1", "channel", "settings"]);
  });
  it("counts shorts that became ready while hidden on the status bar and the view badge, and resets when shown", async () => {
    await send({ type: "ready" });
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    await send({ type: "makeShort", id });
    await vi.waitFor(() => expect(statuses.at(-1)).toEqual(["off", 1]));
    expect(badges.at(-1)).toBe(1);
    expect(byType("newShort")).toEqual([{ type: "newShort", id }]);
    visibility.fire(true);
    expect(statuses.at(-1)).toEqual(["off", 0]);
    expect(badges.at(-1)).toBe(0);
  });
  it("tells the visible view about a new short without counting it", async () => {
    view.isVisible = true;
    await send({ type: "ready" });
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    await send({ type: "makeShort", id });
    await vi.waitFor(() => expect(byType("newShort")).toEqual([{ type: "newShort", id }]));
    expect(statuses.every(([, unseen]) => unseen === 0)).toBe(true);
    expect(badges).toEqual([]);
  });
  it("passes star, delete and undo to the shared actions", async () => {
    await send({ type: "ready" });
    await send({ type: "star", id: "100-s1", on: true });
    await send({ type: "deleteShort", id: "100-s1" });
    await send({ type: "undoDelete", id: "100-s1" });
    expect(actionCalls).toEqual(["star:100-s1:true", "delete:100-s1", "undo:100-s1"]);
  });
  it("leaves hidden stories out of the cards and reposts them when the shorts forget a story", async () => {
    await send({ type: "ready" });
    const id = byType("stories")[0]?.stories[0]?.id ?? "";
    hidden.add(id);
    shorts.forget(id);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(byType("stories").at(-1)?.stories).toEqual([]);
    hidden.delete(id);
    shorts.forget(id);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(byType("stories").at(-1)?.stories.map((card) => card.id)).toEqual([id]);
  });
  it("reports playing on the feed surface", async () => {
    await send({ type: "ready" });
    await send({ type: "playing" });
    expect(actionCalls).toEqual(["playing:feed"]);
  });
  it("re-posts the state and cards when a setting changes", async () => {
    await send({ type: "ready" });
    settings = { ...settings, shorts: "off" };
    settingsChanges.fire();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(lastState()?.settings.shorts).toBe("off");
    expect(posts.at(-1)?.type).toBe("stories");
  });
  it("delivers the gear's showSettings after ready when the view was not ready", async () => {
    await controller.showSettings();
    expect(posts).toEqual([]);
    await send({ type: "ready" });
    expect(posts.map((m) => m.type)).toEqual(["state", "starred", "stories", "showSettings"]);
    await controller.showSettings();
    expect(posts.at(-1)).toEqual({ type: "showSettings" });
  });
});
