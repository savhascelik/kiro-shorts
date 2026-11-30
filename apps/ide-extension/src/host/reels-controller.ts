// Connects the Reels view, the episode watcher and the status bar. Answers
// `ready` with the state and the episode list, runs `setup` from the
// onboarding card (the button press is the consent), remembers a dismissed
// onboarding card, and counts episodes that arrive while the view is hidden.
import * as vscode from "vscode";
import type { Episode } from "../shared/episode";
import { MAX_POSTED_EPISODES, type HostMessage, type WebviewMessage } from "../shared/messages";
import type { OnboardingMode, RecordingScope, ViewState } from "../shared/view-state";
import { globalTarget, workspaceTarget } from "../hooks/install-target";
import { installScope, type RecordingContext } from "./recording-commands";
import { recordingScope } from "./recording-state";
export const ONBOARDING_DISMISSED_KEY = "kiroShorts.onboarding.dismissed";
/** The parts of the Reels view the controller uses. */
export interface ReelsViewPort {
  readonly isVisible: boolean;
  post(message: HostMessage): Promise<boolean>;
  onMessage(listener: (message: WebviewMessage) => void): vscode.Disposable;
  onVisibilityChange(listener: (visible: boolean) => void): vscode.Disposable;
}
export interface EpisodeSource {
  episodes(): Episode[];
  onEpisode(listener: (episode: Episode) => void): vscode.Disposable;
}
export interface StatusSink {
  update(scope: RecordingScope, unseen: number): void;
}
function folderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}
export class ReelsController implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  private unseen = 0;
  private setupError: string | null = null;
  constructor(
    private readonly rc: RecordingContext,
    private readonly view: ReelsViewPort,
    private readonly source: EpisodeSource,
    private readonly status: StatusSink,
  ) {
    this.subscriptions.push(
      view.onMessage((message) => void this.receive(message)),
      view.onVisibilityChange((visible) => {
        if (visible) this.markSeen();
      }),
      source.onEpisode(() => this.onNewEpisode()),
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
      },
      canRecordWorkspace: workspace !== null && vscode.workspace.isTrusted,
      setupError: this.setupError,
    };
  }
  /** Re-reads the recording scope, updates the status bar and posts the state. */
  async refresh(): Promise<void> {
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
    }
  }
  private async postEpisodes(): Promise<void> {
    await this.view.post({ type: "episodes", episodes: this.source.episodes().slice(0, MAX_POSTED_EPISODES) });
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
