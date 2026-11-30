// EpisodeWatcher with the vscode stub: fake watcher events, real files in a
// temp folder (also seen by the node:fs fallback) and a fake panel.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Memento } from "vscode";
import { EpisodeWatcher } from "../src/host/episode-watcher";
import { LATENCY_KEY, readSamples } from "../src/host/latency-log";
import type { KiroShortsPanel } from "../src/host/panel";
import { buildEpisode, type Episode } from "../src/shared/episode";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import { EventEmitter, Uri, fileWatchers, resetStub, workspace } from "./vscode-stub";

class FakeMemento {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  async update(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
  }
}

function fakePanel() {
  const messages = new EventEmitter<WebviewMessage>();
  const disposed = new EventEmitter<void>();
  const posts: HostMessage[] = [];
  const panel = {
    isReady: true,
    post: async (message: HostMessage) => {
      posts.push(message);
      return true;
    },
    onMessage: messages.event,
    onDispose: disposed.event,
  };
  const episodePosts = (): string[] =>
    posts.flatMap((message) => (message.type === "episode" ? [message.episode.id] : []));
  return { panel: panel as unknown as KiroShortsPanel, send: (m: WebviewMessage) => messages.fire(m), episodePosts };
}

let folder: string;
let state: FakeMemento;
let watcher: EpisodeWatcher;

function writeEpisode(at: number, sessionId: string): { episode: Episode; uri: Uri } {
  const episode = buildEpisode([], { at, scope: "workspace", sessionId }, at + 50, [], null);
  const path = join(folder, ".kiro", "episodes", `${episode.id}.episode.json`);
  writeFileSync(path, `${JSON.stringify(episode)}\n`, "utf8");
  return { episode, uri: Uri.file(path) };
}
const fireCreated = (uri: Uri): void => fileWatchers[0]?.created.fire(uri);
const samples = () => readSamples(state.get(LATENCY_KEY));
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 150));

beforeEach(() => {
  resetStub();
  // Long-form path: libuv aborts on Windows when fs.watch gets an 8.3 short path (C:\Users\ABCDEF~1\...).
  folder = realpathSync.native(mkdtempSync(join(tmpdir(), "ks-watch-")));
  mkdirSync(join(folder, ".kiro", "episodes"), { recursive: true });
  workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "ws", index: 0 }];
  vi.spyOn(workspace.fs, "readFile").mockImplementation(async (uri: Uri) => readFileSync(uri.fsPath));
  state = new FakeMemento();
  watcher = new EpisodeWatcher(state as unknown as Memento);
  watcher.start();
});
afterEach(() => {
  watcher.dispose();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

describe("EpisodeWatcher", () => {
  it("delivers an episode reported by both sources once", async () => {
    const { panel, episodePosts } = fakePanel();
    watcher.attach(panel);
    const { episode, uri } = writeEpisode(1000, "s1");
    fireCreated(uri);
    fireCreated(uri);
    fileWatchers[0]?.changed.fire(uri);
    await vi.waitFor(() => expect(episodePosts()).toEqual([episode.id]));
    await settle();
    expect(episodePosts()).toEqual([episode.id]);
    expect(watcher.episodes().map((e) => e.id)).toEqual([episode.id]);
  });

  it("replays stored episodes after ready without latency samples", async () => {
    const { episode, uri } = writeEpisode(2000, "s2");
    fireCreated(uri);
    await vi.waitFor(() => expect(watcher.episodes()).toHaveLength(1));
    const { panel, send, episodePosts } = fakePanel();
    watcher.attach(panel);
    expect(episodePosts()).toEqual([]);
    send({ type: "ready" });
    expect(episodePosts()).toEqual([episode.id]);
    send({ type: "episodeAck", id: episode.id, webviewReceivedAt: 2500 });
    await settle();
    expect(samples()).toEqual([]);
  });

  it("turns the ack of a live delivery into exactly one latency sample", async () => {
    const { panel, send, episodePosts } = fakePanel();
    watcher.attach(panel);
    const { episode, uri } = writeEpisode(3000, "s3");
    fireCreated(uri);
    await vi.waitFor(() => expect(episodePosts()).toEqual([episode.id]));
    send({ type: "episodeAck", id: episode.id, webviewReceivedAt: 3400 });
    send({ type: "episodeAck", id: episode.id, webviewReceivedAt: 3900 });
    await vi.waitFor(() => expect(samples()).toHaveLength(1));
    await settle();
    const [sample] = samples();
    expect(samples()).toHaveLength(1);
    expect(sample).toMatchObject({
      episodeId: episode.id,
      synthetic: false,
      stoppedAt: 3000,
      webviewReceivedAt: 3400,
      stopToWebviewMs: 400,
    });
    expect(["vscode-watcher", "fs-watch"]).toContain(sample?.via);
  });
});
