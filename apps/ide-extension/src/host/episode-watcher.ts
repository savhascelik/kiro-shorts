// Watches `.kiro/episodes/*.episode.json` in every workspace folder and keeps
// the newest episodes, redacted, in memory; the newest episodes already on
// disk are loaded when a folder is first watched. Two sources feed one handler: the
// VS Code file watcher and a `node:fs` watch fallback. The first source to
// report an episode id wins; later reports are ignored.
import { existsSync, realpathSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";
import { parseEpisode, type Episode } from "../shared/episode";
import { loadRecentEpisodes } from "./episode-library";
import { redactEpisodeForUi } from "./redact-episode";
export const EPISODE_GLOB = ".kiro/episodes/*.episode.json";
const EPISODE_SUFFIX = ".episode.json";
/** Episodes kept in memory, enough to group a long workflow run into one story. */
export const MAX_STORED_EPISODES = 400;
/** Episodes read from disk per folder when watching starts. */
export const RECENT_PER_FOLDER = 400;
type EpisodeListener = (episode: Episode) => void;
/** A stored episode with the workspace folder it was read from. */
export interface StoredEpisode {
  episode: Episode;
  root: string;
}
type Stored = StoredEpisode;
interface FolderWatch {
  subscriptions: vscode.Disposable[];
  fsWatcher: FSWatcher | undefined;
}
export class EpisodeWatcher implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly folders = new Map<string, FolderWatch>();
  private readonly listeners = new Set<EpisodeListener>();
  /** File paths being read, so two sources do not read the same file twice. */
  private readonly reading = new Set<string>();
  private readonly seen = new Set<string>();
  private stored: Stored[] = [];
  /** Starts watching every current workspace folder and follows folder changes. */
  start(): void {
    for (const folder of vscode.workspace.workspaceFolders ?? []) this.watchFolder(folder);
    this.subscriptions.push(
      vscode.workspace.onDidChangeWorkspaceFolders((change) => {
        for (const folder of change.removed) this.unwatchFolder(folder.uri.fsPath);
        for (const folder of change.added) this.watchFolder(folder);
      }),
    );
  }
  /** The stored episodes, newest first. */
  episodes(): Episode[] {
    return this.stored.map((entry) => entry.episode);
  }
  /** The stored episodes with their folders, newest first. */
  entries(): StoredEpisode[] {
    return this.stored.map((entry) => ({ episode: entry.episode, root: entry.root }));
  }
  /** The workspace folder an episode was read from. */
  rootOf(id: string): string | undefined {
    return this.stored.find((entry) => entry.episode.id === id)?.root;
  }
  /** Calls `listener` with every new episode until the returned disposable is disposed. */
  onEpisode(listener: EpisodeListener): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }
  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
    for (const root of [...this.folders.keys()]) this.unwatchFolder(root);
    this.listeners.clear();
  }
  private watchFolder(folder: vscode.WorkspaceFolder): void {
    const root = folder.uri.fsPath;
    if (this.folders.has(root)) return;
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, EPISODE_GLOB));
    const onUri = (uri: vscode.Uri): void => {
      this.ensureFsWatch(root);
      void this.handle(uri, root);
    };
    this.folders.set(root, {
      subscriptions: [watcher, watcher.onDidCreate(onUri), watcher.onDidChange(onUri)],
      fsWatcher: undefined,
    });
    this.ensureFsWatch(root);
    this.loadRecent(root);
  }
  /** Episodes already on disk, so the list survives a reload; listeners are not called. */
  private loadRecent(root: string): void {
    const loaded: Stored[] = [];
    for (const parsed of loadRecentEpisodes(root, RECENT_PER_FOLDER)) {
      if (this.seen.has(parsed.id)) continue;
      this.seen.add(parsed.id);
      loaded.push({ episode: redactEpisodeForUi(parsed), root });
    }
    this.store(loaded);
  }
  private store(entries: readonly Stored[]): void {
    this.stored = [...entries, ...this.stored]
      .sort((a, b) => b.episode.stoppedAt - a.episode.stoppedAt)
      .slice(0, MAX_STORED_EPISODES);
  }
  private unwatchFolder(root: string): void {
    const entry = this.folders.get(root);
    if (entry === undefined) return;
    for (const subscription of entry.subscriptions) subscription.dispose();
    entry.fsWatcher?.close();
    this.folders.delete(root);
  }
  /** Starts the `node:fs` fallback once `<root>/.kiro/episodes` exists. */
  private ensureFsWatch(root: string): void {
    const entry = this.folders.get(root);
    const dir = join(root, ".kiro", "episodes");
    if (entry === undefined || entry.fsWatcher !== undefined || !existsSync(dir)) return;
    try {
      // Long-form path: libuv aborts on Windows when fs.watch gets an 8.3 short path.
      const watched = realpathSync.native(dir);
      const watcher = watch(watched, (_event, fileName) => {
        const name = typeof fileName === "string" ? fileName : null;
        if (name === null || !name.endsWith(EPISODE_SUFFIX)) return;
        void this.handle(vscode.Uri.file(join(watched, name)), root);
      });
      watcher.on("error", () => {
        watcher.close();
        if (entry.fsWatcher === watcher) entry.fsWatcher = undefined;
      });
      entry.fsWatcher = watcher;
    } catch {
      // The fallback is optional; the VS Code watcher still runs.
    }
  }
  private async handle(uri: vscode.Uri, root: string): Promise<void> {
    const key = uri.fsPath;
    const name = key.slice(Math.max(key.lastIndexOf("/"), key.lastIndexOf("\\")) + 1);
    const fileId = name.slice(0, -EPISODE_SUFFIX.length);
    if (this.seen.has(fileId) || this.reading.has(key)) return;
    this.reading.add(key);
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      const parsed = parseEpisode(new TextDecoder().decode(bytes));
      if (parsed === null || this.seen.has(parsed.id)) return;
      this.seen.add(parsed.id);
      this.seen.add(fileId);
      const episode = redactEpisodeForUi(parsed);
      this.store([{ episode, root }]);
      for (const listener of [...this.listeners]) listener(episode);
    } catch {
      // Unreadable or half-written file: a later event for it retries.
    } finally {
      this.reading.delete(key);
    }
  }
}
