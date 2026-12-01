// Connects the Reels view, the episode watcher, the central stream and the
// status bar. Answers `ready` with the state, the episode list and the
// stream, runs `setup` from the onboarding card (the button press is the
// consent), remembers a dismissed onboarding card, counts episodes that
// arrive while the view is hidden, builds episode reels on demand, opens
// changed files, and finds the episode of a finished cross-window run.
import * as vscode from "vscode";
import type { Episode } from "../shared/episode";
import type { EpisodeReel } from "../shared/episode-reel";
import { MAX_POSTED_EPISODES, type HostMessage, type WebviewMessage } from "../shared/messages";
import type { StreamEvent, UiStreamEvent } from "../shared/stream";
import type { OnboardingMode, RecordingScope, ViewState } from "../shared/view-state";
import { globalTarget, workspaceTarget } from "../hooks/install-target";
import { episodesDir } from "../recorder/episode-store";
import { readEpisodeDiff } from "./episode-diff";
import { findRunEpisode } from "./episode-library";
import { buildEpisodeReel } from "./episode-reel";
import { openEpisodeFile } from "./open-file";
import { installScope, type RecordingContext } from "./recording-commands";
import { recordingScope } from "./recording-state";
import { redactEpisodeForUi } from "./redact-episode";
export const ONBOARDING_DISMISSED_KEY = "kiroShorts.onboarding.dismissed";
/** The parts of the Reels view the controller uses. */
export interface ReelsViewPort {
  readonly isVisible: boolean;
  /** True once the current webview has posted `ready`. */
  readonly isReady: boolean;
  post(message: HostMessage): Promise<boolean>;
  onMessage(listener: (message: WebviewMessage) => void): vscode.Disposable;
  onVisibilityChange(listener: (visible: boolean) => void): vscode.Disposable;
}
export interface EpisodeSource {
  episodes(): Episode[];
  /** The workspace folder an episode was read from. */
  rootOf(id: string): string | undefined;
  onEpisode(listener: (episode: Episode) => void): vscode.Disposable;
}
/** The parts of the stream watcher the controller uses. */
export interface StreamSource {
  /** Starts following the stream when its folder exists; idempotent. */
  start(): boolean;
  enabled(): boolean;
  events(): UiStreamEvent[];
  findStop(sessionId: string, at: number): StreamEvent | undefined;
  onChange(listener: () => void): vscode.Disposable;
}
export interface StatusSink {
  update(scope: RecordingScope, unseen: number): void;
}
interface KnownEpisode {
  episode: Episode;
  root: string;
}
function folderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}
async function buildReel({ episode, root }: KnownEpisode): Promise<EpisodeReel | null> {
  if (episode.treeStart === null || episode.treeEnd === null) return null;
  const diff = await readEpisodeDiff(root, episode.treeStart, episode.treeEnd);
  return diff === null ? null : buildEpisodeReel(episode, diff);
}
export class ReelsController implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  /** Episodes of cross-window runs, opened through `openRun`. */
  private readonly runEpisodes = new Map<string, KnownEpisode>();
  private readonly reels = new Map<string, Promise<EpisodeReel | null>>();
  private unseen = 0;
  private setupError: string | null = null;
  constructor(
    private readonly rc: RecordingContext,
    private readonly view: ReelsViewPort,
    private readonly source: EpisodeSource,
    private readonly stream: StreamSource,
    private readonly status: StatusSink,
  ) {
    this.subscriptions.push(
      view.onMessage((message) => void this.receive(message)),
      view.onVisibilityChange((visible) => {
        if (!visible) return;
        this.markSeen();
        // Another window may have set up recording while this view was hidden.
        if (view.isReady) void this.refresh();
      }),
      source.onEpisode(() => this.onNewEpisode()),
      stream.onChange(() => void this.postStream()),
    );
    this.status.update(this.scope(), this.unseen);
  }
  /** Recording scope from the hook files on disk. */
  scope(): RecordingScope {
    return recordingScope(folderPaths(), this.rc.homeDir);
  }
  /** The state the view renders right now. */
  state(): ViewState {
    const recording = this.scope();
    const global = globalTarget(this.rc.homeDir);
    const folder = folderPaths()[0];
    const workspace = folder === undefined ? null : workspaceTarget(folder);
    return {
      recording,
      onboarding: this.onboarding(recording),
      paths: {
        globalHook: global.hookPath,
        globalRecorder: global.scriptPath,
        streamDir: global.streamDir ?? "",
        workspaceHook: workspace?.hookPath ?? null,
        workspaceRecorder: workspace?.scriptPath ?? null,
        workspaceEpisodes: folder === undefined ? null : episodesDir(folder),
      },
      canRecordWorkspace: workspace !== null && vscode.workspace.isTrusted,
      setupError: this.setupError,
    };
  }
  /**
   * Re-reads the recording scope, starts the stream when a global install
   * created its folder, updates the status bar and posts the state.
   */
  async refresh(): Promise<void> {
    this.stream.start();
    const state = this.state();
    this.status.update(state.recording, this.unseen);
    await this.view.post({ type: "state", state });
  }
  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
  }
  private onboarding(recording: RecordingScope): OnboardingMode {
    if (recording !== "off") return "hidden";
    return this.rc.context.globalState.get(ONBOARDING_DISMISSED_KEY) === true ? "compact" : "full";
  }
  private async receive(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        await this.refresh();
        await this.postEpisodes();
        await this.postStream();
        return;
      case "setup": {
        const result = await installScope(this.rc, message.scope);
        this.setupError = result.ok ? null : result.message;
        await this.refresh();
        return;
      }
      case "dismissOnboarding":
        await this.rc.context.globalState.update(ONBOARDING_DISMISSED_KEY, true);
        await this.refresh();
        return;
      case "showAllWindows":
        // Starts the stream when another window created its folder since activation.
        await this.refresh();
        return;
      case "openEpisode":
        await this.openEpisode(message.id);
        return;
      case "openFile": {
        const known = this.lookup(message.episodeId);
        if (known !== undefined) await openEpisodeFile(known.root, message.path, message.line);
        return;
      }
      case "openRun":
        await this.openRun(message.sessionId, message.at);
        return;
    }
  }
  /** An episode of this window's folders or of an opened run, with its folder. */
  private lookup(id: string): KnownEpisode | undefined {
    const root = this.source.rootOf(id);
    const episode = root === undefined ? undefined : this.source.episodes().find((entry) => entry.id === id);
    if (root !== undefined && episode !== undefined) return { episode, root };
    return this.runEpisodes.get(id);
  }
  private async openEpisode(id: string): Promise<void> {
    const known = this.lookup(id);
    if (known === undefined) return;
    if (!vscode.workspace.isTrusted && this.source.rootOf(id) !== undefined) {
      // Restricted Mode: no git in this window's folders, which a clone can ship
      // with episode files, a git.exe or diff drivers. Not cached, so trusting
      // the window later shows the code.
      await this.view.post({ type: "episodeReel", id, reel: null });
      return;
    }
    let reel = this.reels.get(id);
    if (reel === undefined) {
      reel = buildReel(known).catch(() => null);
      this.reels.set(id, reel);
    }
    await this.view.post({ type: "episodeReel", id, reel: await reel });
  }
  private async openRun(sessionId: string, at: number): Promise<void> {
    const stop = this.stream.findStop(sessionId, at);
    let episode: Episode | null = null;
    if (stop !== undefined) {
      const found = findRunEpisode(stop.cwd, stop.sessionId, stop.at, stop.episodeId);
      if (found !== null) {
        episode = redactEpisodeForUi(found);
        this.runEpisodes.set(episode.id, { episode, root: stop.cwd });
      }
    }
    await this.view.post({ type: "runEpisode", sessionId, at, episode });
  }
  private async postEpisodes(): Promise<void> {
    await this.view.post({ type: "episodes", episodes: this.source.episodes().slice(0, MAX_POSTED_EPISODES) });
  }
  private async postStream(): Promise<void> {
    // `ready` posts the stream itself; before it the post would be dropped.
    if (!this.view.isReady) return;
    await this.view.post({ type: "stream", events: this.stream.events(), enabled: this.stream.enabled() });
  }
  private onNewEpisode(): void {
    if (!this.view.isVisible) {
      this.unseen += 1;
      this.status.update(this.scope(), this.unseen);
    }
    void this.postEpisodes();
  }
  private markSeen(): void {
    if (this.unseen === 0) return;
    this.unseen = 0;
    this.status.update(this.scope(), this.unseen);
  }
}
