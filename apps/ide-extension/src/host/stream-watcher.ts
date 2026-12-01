// Follows the central stream (~/.kiro/kiro-shorts/stream/*.jsonl) that the
// global recorder of every Kiro window appends to. Starts once the folder
// exists: prunes it, loads the last day, then tails new lines from the VS Code
// watcher and a `node:fs` watch. Raw events stay in memory (at most 300) for
// run lookups; the UI gets them re-redacted.
import { existsSync, readdirSync, realpathSync, statSync, watch, type FSWatcher } from "node:fs";
import { basename, join } from "node:path";
import * as vscode from "vscode";
import type { StreamEvent, UiStreamEvent } from "../shared/stream";
import { streamDir } from "../recorder/stream-store";
import { redactStreamEventForUi } from "./redact-stream";
import { pruneStream } from "./stream-retention";
import { StreamTail } from "./stream-tail";
/** Raw stream events kept in memory, newest. */
export const MAX_STREAM_EVENTS = 300;
/** Files modified within this window are read at start. */
export const STREAM_BACKLOG_MS = 24 * 60 * 60 * 1000;
const STREAM_SUFFIX = ".jsonl";
type ChangeListener = () => void;
export class StreamWatcher implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly listeners = new Set<ChangeListener>();
  private readonly tail = new StreamTail();
  private fsWatcher: FSWatcher | undefined;
  private dir: string | undefined;
  private raw: StreamEvent[] = [];
  /** UI form of each held raw event, so every event is redacted once. */
  private readonly ui = new WeakMap<StreamEvent, UiStreamEvent | null>();
  constructor(
    private readonly homeDir: string,
    private readonly now: () => number = Date.now,
  ) {}
  /** True when the stream folder exists, so the global recorder is (or was) set up. */
  enabled(): boolean {
    return existsSync(streamDir(this.homeDir));
  }
  /**
   * Starts following the stream when its folder exists. Safe to call again
   * (for example after a global install); returns true only when this call
   * started it.
   */
  start(): boolean {
    if (this.dir !== undefined || !this.enabled()) return false;
    let dir: string;
    try {
      // Long-form path: libuv aborts on Windows when fs.watch gets an 8.3 short path.
      dir = realpathSync.native(streamDir(this.homeDir));
    } catch {
      return false;
    }
    this.dir = dir;
    pruneStream(dir, this.now());
    this.loadBacklog(dir);
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(dir), `*${STREAM_SUFFIX}`),
    );
    const onUri = (uri: vscode.Uri): void => this.readFile(basename(uri.fsPath));
    this.subscriptions.push(watcher, watcher.onDidCreate(onUri), watcher.onDidChange(onUri));
    this.startFsWatch(dir);
    this.emit();
    return true;
  }
  /** Events for the webview, oldest first, re-redacted; dropped when redaction fails. */
  events(): UiStreamEvent[] {
    return this.raw.map((event) => this.uiForm(event)).filter((event): event is UiStreamEvent => event !== null);
  }
  private uiForm(event: StreamEvent): UiStreamEvent | null {
    let ui = this.ui.get(event);
    if (ui === undefined) {
      ui = redactStreamEventForUi(event);
      this.ui.set(event, ui);
    }
    return ui;
  }
  /** The raw Stop event of `sessionId` at `at`. */
  findStop(sessionId: string, at: number): StreamEvent | undefined {
    return this.raw.find((event) => event.trigger === "Stop" && event.sessionId === sessionId && event.at === at);
  }
  /** Calls `listener` after every change of the event list. */
  onChange(listener: ChangeListener): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }
  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
    this.fsWatcher?.close();
    this.fsWatcher = undefined;
    this.listeners.clear();
  }
  private loadBacklog(dir: string): void {
    let names: string[];
    try {
      names = readdirSync(dir).filter((name) => name.endsWith(STREAM_SUFFIX));
    } catch {
      return;
    }
    const since = this.now() - STREAM_BACKLOG_MS;
    const events: StreamEvent[] = [];
    for (const name of names.sort()) {
      const path = join(dir, name);
      let recent = false;
      try {
        recent = statSync(path).mtimeMs >= since;
      } catch {
        continue;
      }
      if (recent) events.push(...this.tail.read(path));
      else this.tail.skip(path);
    }
    this.raw = newest(events);
  }
  private startFsWatch(dir: string): void {
    try {
      const watcher = watch(dir, (_event, fileName) => {
        if (typeof fileName === "string" && fileName.endsWith(STREAM_SUFFIX)) this.readFile(fileName);
      });
      watcher.on("error", () => {
        watcher.close();
        if (this.fsWatcher === watcher) this.fsWatcher = undefined;
      });
      this.fsWatcher = watcher;
    } catch {
      // The fallback is optional; the VS Code watcher still runs.
    }
  }
  /** Reads new lines of one stream file; both watch sources land here. */
  private readFile(name: string): void {
    const dir = this.dir;
    if (dir === undefined || !name.endsWith(STREAM_SUFFIX)) return;
    const added = this.tail.read(join(dir, basename(name)));
    if (added.length === 0) return;
    this.raw = newest([...this.raw, ...added]);
    this.emit();
  }
  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
/** The newest `MAX_STREAM_EVENTS` events, oldest first (stable for equal times). */
function newest(events: readonly StreamEvent[]): StreamEvent[] {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.at - b.event.at || a.index - b.index)
    .slice(-MAX_STREAM_EVENTS)
    .map((entry) => entry.event);
}
