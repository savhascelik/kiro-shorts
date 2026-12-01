// Connects the Reels view, the story feed, the setup flow, the settings and
// the status bar. Answers `ready` with the state, the starred ids and the story cards (hidden stories left out), saves
// the one-screen setup (its Save button is the consent), runs the narrator
// check, opens and makes shorts, opens a story's files, tells the view about
// each new short (its New short cue), and counts the shorts that became ready
// while the view was hidden on the status bar and the view badge.
import * as vscode from "vscode";
import type { HookScope } from "../shared/episode";
import type { HostMessage, WebviewMessage } from "../shared/messages";
import type { Settings } from "../shared/settings";
import type { StoryCard } from "../shared/story";
import type { NarratorStatus, RecordingScope, ViewState } from "../shared/view-state";
import { globalTarget, workspaceTarget } from "../hooks/install-target";
import { episodesDir } from "../recorder/episode-store";
import type { RecordingContext } from "./recording-commands";
import { recordingScope } from "./recording-state";
import type { Shorts } from "./shorts";
import type { StoryEngine } from "./story/story-engine";
import { handleViewMessage, type ShortsFeed, type ViewActions } from "./view-messages";
/** The parts of the Reels view the controller uses. */
export interface ReelsViewPort {
  readonly isVisible: boolean;
  /** True once the current webview has posted `ready`. */
  readonly isReady: boolean;
  post(message: HostMessage): Promise<boolean>;
  /** The view's badge: the number of new shorts, 0 clears it. */
  setBadge(count: number): void;
  onMessage(listener: (message: WebviewMessage) => void): vscode.Disposable;
  onVisibilityChange(listener: (visible: boolean) => void): vscode.Disposable;
}
interface Subscription {
  dispose(): unknown;
}
/** The stories and their shorts, as the controller sees them. */
export interface StoryFeed extends ShortsFeed {
  /** The first story pass finished, so `cards()` is meaningful. */
  loaded(): boolean;
  cards(): StoryCard[];
  /** Cards changed. */
  onChange(listener: () => void): Subscription;
  /** The new short of story `id` is ready. */
  onReady(listener: (id: string) => void): Subscription;
}
export interface SetupPort {
  readonly setupError: string | null;
  readonly narrator: NarratorStatus;
  done(): boolean;
  saveSetup(settings: Settings, scope: HookScope | null): Promise<void>;
  checkNarrator(): Promise<void>;
}
export interface SettingsPort {
  read(): Settings;
  onChange(listener: () => void): Subscription;
}
export interface StatusSink {
  update(scope: RecordingScope, unseen: number): void;
}
export interface ControllerDeps {
  rc: RecordingContext;
  view: ReelsViewPort;
  feed: StoryFeed;
  setup: SetupPort;
  settings: SettingsPort;
  status: StatusSink;
  actions: ViewActions;
  /** Ids of the starred shorts, posted on `ready`. */
  starred(): string[];
  /** Whether Demo mode is on; default off. */
  demo?(): boolean;
}
/** The feed of `engine` with the shorts of `shorts`. */
export function storyFeed(engine: StoryEngine, shorts: Shorts): StoryFeed {
  return {
    loaded: () => engine.loaded,
    cards: () => {
      const hidden = shorts.hiddenIds();
      return engine.cards((known) => shorts.info(known)).filter((card) => !hidden.has(card.id));
    },
    root: (id) => engine.story(id)?.story.root,
    open: (id) => shorts.open(id),
    make: (id) => shorts.make(id),
    onChange: (listener) => {
      const stories = engine.onChange(listener);
      const writing = shorts.onChange(() => listener());
      return { dispose: () => (stories.dispose(), writing.dispose()) };
    },
    onReady: (listener) => shorts.onReady((id) => listener(id)),
  };
}
function folderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}
export class ReelsController implements vscode.Disposable {
  private readonly subscriptions: Subscription[] = [];
  private unseen = 0;
  /** The gear was pressed before the webview was ready. */
  private settingsPending = false;
  constructor(private readonly deps: ControllerDeps) {
    const { view, feed, settings } = deps;
    this.subscriptions.push(
      view.onMessage((message) => void this.receive(message)),
      view.onVisibilityChange((visible) => {
        if (!visible) return;
        this.markSeen();
        // Another window may have set up recording while this view was hidden.
        if (view.isReady) void this.refresh();
      }),
      feed.onChange(() => void this.postStories()),
      feed.onReady((id) => void this.shortReady(id)),
      settings.onChange(() => void this.refresh().then(() => this.postStories())),
    );
    deps.status.update(this.scope(), this.unseen);
  }
  /** Recording scope from the hook files on disk. */
  scope(): RecordingScope {
    return recordingScope(folderPaths(), this.deps.rc.homeDir);
  }
  /** The state the view renders right now. */
  state(): ViewState {
    const global = globalTarget(this.deps.rc.homeDir);
    const folder = folderPaths()[0];
    const workspace = folder === undefined ? null : workspaceTarget(folder);
    const { setup } = this.deps;
    return {
      recording: this.scope(),
      paths: {
        globalHook: global.hookPath,
        globalRecorder: global.scriptPath,
        streamDir: global.streamDir ?? "",
        workspaceHook: workspace?.hookPath ?? null,
        workspaceRecorder: workspace?.scriptPath ?? null,
        workspaceEpisodes: folder === undefined ? null : episodesDir(folder),
      },
      canRecordWorkspace: workspace !== null && vscode.workspace.isTrusted,
      restricted: !vscode.workspace.isTrusted,
      setupDone: setup.done(),
      settings: this.deps.settings.read(),
      narrator: setup.narrator,
      setupError: setup.setupError,
      demo: this.deps.demo?.() ?? false,
    };
  }
  /** Re-reads the recording scope, updates the status bar and posts the state. */
  async refresh(): Promise<void> {
    const state = this.state();
    this.deps.status.update(state.recording, this.unseen);
    await this.deps.view.post({ type: "state", state });
  }
  /** Opens the setup screen in the view (the view title's gear). */
  async showSettings(): Promise<void> {
    if (!this.deps.view.isReady) {
      this.settingsPending = true;
      return;
    }
    await this.deps.view.post({ type: "showSettings" });
  }
  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
  }
  private async receive(message: WebviewMessage): Promise<void> {
    const { feed, setup } = this.deps;
    if (await handleViewMessage(message, feed, this.deps.actions, "feed")) return;
    switch (message.type) {
      case "ready":
        await this.refresh();
        await this.deps.view.post({ type: "starred", ids: this.deps.starred() });
        await this.postStories();
        if (this.settingsPending) {
          this.settingsPending = false;
          await this.deps.view.post({ type: "showSettings" });
        }
        return;
      case "saveSetup":
        await setup.saveSetup(message.settings, message.scope);
        await this.refresh();
        await this.postStories();
        return;
      case "checkNarrator":
        await setup.checkNarrator();
        return;
    }
  }
  private async postStories(): Promise<void> {
    // `ready` posts the cards itself; before it the post would be dropped.
    // Before the first story pass the view shows that it is still reading;
    // the pass's change event posts the cards.
    if (!this.deps.view.isReady || !this.deps.feed.loaded()) return;
    await this.deps.view.post({ type: "stories", stories: this.deps.feed.cards() });
  }
  private async shortReady(id: string): Promise<void> {
    const { view } = this.deps;
    if (!view.isVisible) {
      this.unseen += 1;
      this.deps.status.update(this.scope(), this.unseen);
      view.setBadge(this.unseen);
    }
    // The view keeps its context while hidden, so the cue is there when it is shown.
    if (view.isReady) await view.post({ type: "newShort", id });
  }
  private markSeen(): void {
    if (this.unseen === 0) return;
    this.unseen = 0;
    this.deps.status.update(this.scope(), this.unseen);
    this.deps.view.setBadge(0);
  }
}
