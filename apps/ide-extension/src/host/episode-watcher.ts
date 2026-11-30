// Watches `.kiro/episodes/*.episode.json` in every workspace folder and
// delivers each new episode, redacted, to the open panel. Two sources feed one
// handler: the VS Code file watcher and a `node:fs` watch fallback. The first
// source to report an episode id wins (`via`); later reports are ignored.
import { existsSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";
import { parseEpisode, type Episode } from "../shared/episode";
import type { EpisodeVia, WebviewMessage } from "../shared/messages";
import { addSample, LATENCY_KEY, readSamples } from "./latency-log";
import type { KiroShortsPanel } from "./panel";
import { redactEpisodeForUi } from "./redact-episode";
export const EPISODE_GLOB = ".kiro/episodes/*.episode.json";
const EPISODE_SUFFIX = ".episode.json";
/** Episodes kept in memory and replayed to a newly opened panel. */
export const MAX_STORED_EPISODES = 20;
interface Delivery {
  episode: Episode;
  via: EpisodeVia;
  hostReceivedAt: number;
}
export class EpisodeWatcher implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly fsWatchers = new Map<string, FSWatcher>();
  /** File names being read, so two sources do not read the same file twice. */
  private readonly reading = new Set<string>();
  private readonly seen = new Set<string>();
  private readonly stored: { episode: Episode; via: EpisodeVia }[] = [];
  /** Live deliveries waiting for the webview's `episodeAck`. */
  private readonly awaitingAck = new Map<string, Delivery>();
  private panel: KiroShortsPanel | undefined;
  private panelSubscriptions: vscode.Disposable[] = [];
  constructor(private readonly state: vscode.Memento) {}
  /** Starts watching every current workspace folder. */
  start(): void {
    for (const folder of vscode.workspace.workspaceFolders ?? []) this.watchFolder(folder);
  }
  /** The stored episodes, oldest first. */
  episodes(): readonly Episode[] {
    return this.stored.map((entry) => entry.episode);
  }
  /** Delivers new episodes to `panel` and replays the stored ones after each `ready`. */
  attach(panel: KiroShortsPanel): void {
    this.detach();
    this.panel = panel;
    this.panelSubscriptions = [
      panel.onMessage((message) => this.onPanelMessage(message)),
      panel.onDispose(() => this.detach()),
    ];
    for (const folder of vscode.workspace.workspaceFolders ?? []) this.ensureFsWatch(folder.uri.fsPath);
  }
  dispose(): void {
    this.detach();
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
    for (const watcher of this.fsWatchers.values()) watcher.close();
    this.fsWatchers.clear();
  }
  private detach(): void {
    for (const subscription of this.panelSubscriptions) subscription.dispose();
    this.panelSubscriptions = [];
    this.panel = undefined;
    this.awaitingAck.clear();
  }
  private watchFolder(folder: vscode.WorkspaceFolder): void {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, EPISODE_GLOB));
    const onUri = (uri: vscode.Uri): void => {
      this.ensureFsWatch(folder.uri.fsPath);
      void this.handle(uri, "vscode-watcher");
    };
    this.subscriptions.push(watcher, watcher.onDidCreate(onUri), watcher.onDidChange(onUri));
    this.ensureFsWatch(folder.uri.fsPath);
  }
  /** Starts the `node:fs` fallback once `<folder>/.kiro/episodes` exists. */
  private ensureFsWatch(folderPath: string): void {
    const dir = join(folderPath, ".kiro", "episodes");
    if (this.fsWatchers.has(dir) || !existsSync(dir)) return;
    try {
      const watcher = watch(dir, (_event, fileName) => {
        const name = typeof fileName === "string" ? fileName : null;
        if (name === null || !name.endsWith(EPISODE_SUFFIX)) return;
        void this.handle(vscode.Uri.file(join(dir, name)), "fs-watch");
      });
      watcher.on("error", () => {
        watcher.close();
        this.fsWatchers.delete(dir);
      });
      this.fsWatchers.set(dir, watcher);
    } catch {
      // The fallback is optional; the VS Code watcher still runs.
    }
  }
  private async handle(uri: vscode.Uri, via: EpisodeVia): Promise<void> {
    const key = uri.fsPath;
    const name = key.slice(Math.max(key.lastIndexOf("/"), key.lastIndexOf("\\")) + 1);
    const fileId = name.slice(0, -EPISODE_SUFFIX.length);
    if (this.seen.has(fileId) || this.reading.has(key)) return;
    this.reading.add(key);
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      const hostReceivedAt = Date.now();
      const parsed = parseEpisode(new TextDecoder().decode(bytes));
      if (parsed === null || this.seen.has(parsed.id)) return;
      this.seen.add(parsed.id);
      this.seen.add(fileId);
      const episode = redactEpisodeForUi(parsed);
      this.stored.push({ episode, via });
      if (this.stored.length > MAX_STORED_EPISODES) this.stored.shift();
      const panel = this.panel;
      if (panel === undefined || !panel.isReady) return;
      this.awaitingAck.set(episode.id, { episode, via, hostReceivedAt });
      await panel.post({ type: "episode", episode, hostReceivedAt, via });
    } catch {
      // Unreadable or half-written file: a later event for it retries.
    } finally {
      this.reading.delete(key);
    }
  }
  private onPanelMessage(message: WebviewMessage): void {
    if (message.type === "ready") this.replay();
    else if (message.type === "episodeAck") void this.recordAck(message.id, message.webviewReceivedAt);
  }
  /** Replays stored episodes; their acks are not latency samples. */
  private replay(): void {
    const panel = this.panel;
    if (panel === undefined) return;
    for (const { episode, via } of this.stored) {
      void panel.post({ type: "episode", episode, hostReceivedAt: Date.now(), via });
    }
  }
  private async recordAck(id: string, webviewReceivedAt: number): Promise<void> {
    const delivery = this.awaitingAck.get(id);
    if (delivery === undefined) return;
    this.awaitingAck.delete(id);
    const { episode, via, hostReceivedAt } = delivery;
    const sample = {
      episodeId: id,
      synthetic: episode.synthetic,
      via,
      stoppedAt: episode.stoppedAt,
      hostReceivedAt,
      webviewReceivedAt,
      stopToWebviewMs: webviewReceivedAt - episode.stoppedAt,
    };
    await this.state.update(LATENCY_KEY, addSample(readSamples(this.state.get(LATENCY_KEY)), sample));
  }
}
