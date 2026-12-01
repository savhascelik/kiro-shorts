// ReelsController with a fake view, a fake episode source and a fake status
// bar; setup writes into a temp home only.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget } from "../src/hooks/install-target";
import { checkNode } from "../src/host/node-check";
import { ONBOARDING_DISMISSED_KEY, ReelsController } from "../src/host/reels-controller";
import { buildEpisode, type Episode } from "../src/shared/episode";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import type { StreamEvent, UiStreamEvent } from "../src/shared/stream";
import type { RecordingScope } from "../src/shared/view-state";
import { diffTrees, snapshotTree } from "../src/recorder/tree-snapshot";
import { createTempRepo } from "./temp-git";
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

let base: string;
let home: string;
let posts: HostMessage[];
let statuses: [RecordingScope, number][];
let globalState: FakeMemento;
let controller: ReelsController;
const messages = new EventEmitter<WebviewMessage>();
const visibility = new EventEmitter<boolean>();
const newEpisodes = new EventEmitter<Episode>();
const view = { isVisible: false, isReady: false, post: async (m: HostMessage) => (posts.push(m), true) };
const episodes: Episode[] = [];
const roots = new Map<string, string>();
const streamChanges = new EventEmitter<void>();
let streamEnabled = false;
let streamStarts = 0;
let streamEvents: UiStreamEvent[] = [];
let stops: StreamEvent[] = [];

const lastState = () => posts.filter((m) => m.type === "state").at(-1);
const send = async (message: WebviewMessage): Promise<void> => {
  // Like ReelsViewProvider: the view is ready before listeners see `ready`.
  if (message.type === "ready") view.isReady = true;
  messages.fire(message);
  await new Promise((resolve) => setTimeout(resolve, 10));
};

beforeEach(() => {
  resetStub();
  vi.mocked(checkNode).mockResolvedValue({ ok: true, version: "v20.19.0" });
  base = mkdtempSync(join(tmpdir(), "ks-ctrl-"));
  home = join(base, "home");
  const extension = join(base, "extension");
  mkdirSync(join(extension, "dist", "recorder"), { recursive: true });
  writeFileSync(join(extension, "dist", "recorder", "recorder.mjs"), "process.exit(0);\n");
  mkdirSync(join(base, "work"));
  workspace.workspaceFolders = [{ uri: Uri.file(join(base, "work")), name: "ws", index: 0 }];
  posts = [];
  statuses = [];
  episodes.length = 0;
  roots.clear();
  streamEnabled = false;
  streamStarts = 0;
  streamEvents = [];
  stops = [];
  view.isVisible = false;
  view.isReady = false;
  globalState = new FakeMemento();
  const context = { globalState, extensionUri: Uri.file(extension) } as unknown as ExtensionContext;
  controller = new ReelsController(
    { context, homeDir: home },
    {
      get isVisible() {
        return view.isVisible;
      },
      get isReady() {
        return view.isReady;
      },
      post: view.post,
      onMessage: messages.event,
      onVisibilityChange: visibility.event,
    },
    { episodes: () => episodes, rootOf: (id) => roots.get(id), onEpisode: newEpisodes.event },
    {
      start: () => {
        streamStarts += 1;
        return false;
      },
      enabled: () => streamEnabled,
      events: () => streamEvents,
      findStop: (sessionId, at) => stops.find((e) => e.sessionId === sessionId && e.at === at),
      onChange: streamChanges.event,
    },
    { update: (scope, unseen) => statuses.push([scope, unseen]) },
  );
});
afterEach(() => {
  controller.dispose();
  rmSync(base, { recursive: true, force: true });
});

describe("ReelsController", () => {
  it("answers ready with the state and the episodes", async () => {
    episodes.push(buildEpisode([], { at: 100, scope: "workspace", sessionId: "s1" }, 150, [], null));
    await send({ type: "ready" });
    expect(posts.map((m) => m.type)).toEqual(["state", "episodes", "stream"]);
    expect(posts.at(-1)).toEqual({ type: "stream", events: [], enabled: false });
    const state = lastState();
    expect(state?.type === "state" ? state.state : null).toMatchObject({
      recording: "off",
      onboarding: "full",
      canRecordWorkspace: true,
      setupError: null,
      paths: {
        globalHook: globalTarget(home).hookPath,
        streamDir: globalTarget(home).streamDir,
        workspaceEpisodes: join(base, "work", ".kiro", "episodes"),
      },
    });
  });

  it("installs the scope the card asked for and hides the onboarding", async () => {
    await send({ type: "setup", scope: "global" });
    expect(existsSync(globalTarget(home).hookPath)).toBe(true);
    const state = lastState();
    expect(state?.type === "state" ? [state.state.recording, state.state.onboarding] : null).toEqual([
      "global",
      "hidden",
    ]);
    expect(statuses.at(-1)).toEqual(["global", 0]);
  });

  it("reports a failed setup in the state", async () => {
    workspace.isTrusted = false;
    await send({ type: "setup", scope: "global" });
    const state = lastState();
    expect(state?.type === "state" ? state.state.setupError : null).toContain("Restricted Mode");
    expect(existsSync(join(home, ".kiro"))).toBe(false);
  });

  it("remembers a dismissed card and shows the compact row", async () => {
    await send({ type: "dismissOnboarding" });
    expect(globalState.get(ONBOARDING_DISMISSED_KEY)).toBe(true);
    const state = lastState();
    expect(state?.type === "state" ? state.state.onboarding : null).toBe("compact");
  });

  it("counts episodes while the view is hidden and resets when it is shown", async () => {
    const episode = buildEpisode([], { at: 200, scope: "workspace", sessionId: "s2" }, 250, [], null);
    newEpisodes.fire(episode);
    newEpisodes.fire(episode);
    expect(statuses.at(-1)).toEqual(["off", 2]);
    visibility.fire(true);
    expect(statuses.at(-1)).toEqual(["off", 0]);
    view.isVisible = true;
    newEpisodes.fire(episode);
    expect(statuses.at(-1)).toEqual(["off", 0]);
    expect(posts.filter((m) => m.type === "episodes")).toHaveLength(3);
  });

  it("posts the stream on every change once the view is ready", () => {
    streamEnabled = true;
    streamEvents = [{ at: 1, trigger: "Stop", sessionId: "s1", folder: "proj" }];
    streamChanges.fire();
    expect(posts).toEqual([]);
    view.isReady = true;
    streamChanges.fire();
    expect(posts.at(-1)).toEqual({ type: "stream", events: streamEvents, enabled: true });
  });

  it("re-checks the stream folder when All windows is shown and when the view is shown", async () => {
    await send({ type: "ready" });
    const starts = streamStarts;
    await send({ type: "showAllWindows" });
    expect(streamStarts).toBe(starts + 1);
    expect(posts.at(-1)?.type).toBe("state");
    visibility.fire(true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(streamStarts).toBe(starts + 2);
  });
});

describe("ReelsController episode reels", () => {
  let repo: ReturnType<typeof createTempRepo>;
  /** Records one episode in the temp repo: an edit of line 2 of src/a.ts. */
  function recordEpisode(at: number, sessionId: string): Episode {
    repo.write("src/a.ts", "one\ntwo\nthree\n");
    const treeStart = snapshotTree(repo.root);
    repo.write("src/a.ts", "one\nTWO\nthree\n");
    const treeEnd = snapshotTree(repo.root);
    const start = { v: 1 as const, at: at - 10, trigger: "UserPromptSubmit", scope: "workspace" as const, sessionId, tree: treeStart };
    const changes = diffTrees(repo.root, treeStart ?? "", treeEnd ?? "");
    return buildEpisode([start], { at, scope: "workspace", sessionId }, at + 1, changes, treeEnd);
  }
  /** Sends `message` and waits for the host's reply of `type` (git runs asynchronously). */
  async function reply<T extends HostMessage["type"]>(
    message: WebviewMessage,
    type: T,
  ): Promise<Extract<HostMessage, { type: T }>> {
    const before = posts.length;
    messages.fire(message);
    const find = () => posts.slice(before).find((m): m is Extract<HostMessage, { type: T }> => m.type === type);
    await vi.waitFor(() => expect(find()).toBeDefined(), { timeout: 5000 });
    return find() as Extract<HostMessage, { type: T }>;
  }
  function addEpisode(episode: Episode): void {
    episodes.push(episode);
    roots.set(episode.id, repo.root);
  }
  beforeEach(() => {
    repo = createTempRepo("ks-ctrl-git-");
  });
  afterEach(() => rmSync(repo.root, { recursive: true, force: true }));

  it("builds the reel of an episode once, then answers from the cache", async () => {
    const episode = recordEpisode(1000, "s1");
    addEpisode(episode);
    const first = await reply({ type: "openEpisode", id: episode.id }, "episodeReel");
    expect(first.reel?.files).toEqual([{ status: "M", path: "src/a.ts", line: 2, added: 1, removed: 1 }]);
    expect(first.reel?.scenes.map((s) => s.path)).toEqual(["src/a.ts"]);
    rmSync(join(repo.root, ".git"), { recursive: true, force: true });
    expect(await reply({ type: "openEpisode", id: episode.id }, "episodeReel")).toEqual(first);
  });

  it("runs no git for this window's episodes in Restricted Mode and does not cache that", async () => {
    const episode = recordEpisode(1500, "s1");
    addEpisode(episode);
    workspace.isTrusted = false;
    expect((await reply({ type: "openEpisode", id: episode.id }, "episodeReel")).reel).toBeNull();
    workspace.isTrusted = true;
    expect((await reply({ type: "openEpisode", id: episode.id }, "episodeReel")).reel?.files).toHaveLength(1);
  });

  it("answers null for an episode without trees and ignores unknown ids", async () => {
    const episode = buildEpisode([], { at: 5, scope: "workspace", sessionId: "s1" }, 6, [], null);
    addEpisode(episode);
    expect(await reply({ type: "openEpisode", id: episode.id }, "episodeReel")).toEqual({
      type: "episodeReel",
      id: episode.id,
      reel: null,
    });
    const count = posts.length;
    await send({ type: "openEpisode", id: "unknown" });
    await send({ type: "openFile", episodeId: "unknown", path: "src/a.ts", line: 1 });
    expect(posts).toHaveLength(count);
    expect(shownDocuments).toEqual([]);
  });

  it("opens a changed file of a known episode in its folder", async () => {
    addEpisode(recordEpisode(2000, "s1"));
    messages.fire({ type: "openFile", episodeId: "2000-s1", path: "src/a.ts", line: 2 });
    await vi.waitFor(() => expect(shownDocuments).toHaveLength(1));
    expect(shownDocuments[0]?.uri.fsPath).toBe(join(repo.root, "src", "a.ts"));
    expect(shownDocuments[0]?.options?.selection?.start.line).toBe(1);
  });

  it("finds the episode of a stream run, redacted, and serves its reel and files", async () => {
    const token = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
    const recorded = { ...recordEpisode(3000, "s9"), prompt: `use ${token}` };
    mkdirSync(join(repo.root, ".kiro", "episodes"), { recursive: true });
    writeFileSync(join(repo.root, ".kiro", "episodes", `${recorded.id}.episode.json`), JSON.stringify(recorded));
    stops = [{ v: 1, at: 3000, trigger: "Stop", sessionId: "s9", cwd: repo.root, episodeId: recorded.id }];
    const run = await reply({ type: "openRun", sessionId: "s9", at: 3000 }, "runEpisode");
    expect(run.episode?.id).toBe(recorded.id);
    expect(JSON.stringify(run)).not.toContain(token);
    const reel = await reply({ type: "openEpisode", id: recorded.id }, "episodeReel");
    expect(reel.reel?.files.map((f) => f.line)).toEqual([2]);
    messages.fire({ type: "openFile", episodeId: recorded.id, path: "src/a.ts", line: null });
    await vi.waitFor(() => expect(shownDocuments).toHaveLength(1));
    expect(await reply({ type: "openRun", sessionId: "s9", at: 1 }, "runEpisode")).toEqual({
      type: "runEpisode",
      sessionId: "s9",
      at: 1,
      episode: null,
    });
  });
});

