// Extension host entry. Wires the episode watcher, the story engine, the
// shorts and their narrator, the Reels view in the Activity Bar, the channel
// page in the editor area, the status bar item and the manifest commands. The cross-window stream is pruned once.
// On the first activation in a trusted window before setup it reveals the
// view once; nothing is written before the user presses Save on the setup
// screen or picks a scope in the palette command.
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import * as vscode from "vscode";
import type { HostMessage } from "./shared/messages";
import { DemoMode } from "./host/demo/demo-mode";
import { demoFeed, guardDemoActions } from "./host/demo/demo-feed";
import { AudioCache } from "./host/tts/audio-cache";
import { ModelStore } from "./host/tts/model-store";
import { createNeuralSetup } from "./host/tts/neural-setup";
import { NeuralVoice } from "./host/tts/neural-voice";
import { spawnRunner, TtsClient } from "./host/tts/tts-client";
import { streamDir } from "./recorder/stream-store";
import { ChannelPanel } from "./host/channel/channel-panel";
import { ChatNarration, createChatRequests } from "./host/chat/chat-narration";
import { checkLanguageModels } from "./host/lm/lm-check";
import { runLm } from "./host/lm/lm-runner";
import { MAX_HIDDEN, MAX_STARRED, MarkStore } from "./host/channel/mark-store";
import { ShortDeletion } from "./host/channel/short-deletion";
import { WatchedStore } from "./host/channel/watched-store";
import { storedFolder, wireChannel } from "./host/wire-channel";
import { readEpisodeDiff, readTreeNumstat } from "./host/episode-diff";
import { EpisodeWatcher } from "./host/episode-watcher";
import { isFile, locateKiroCli } from "./host/narrator/cli-locate";
import { listModels } from "./host/narrator/cli-models";
import { createCliRunner } from "./host/narrator/cli-run";
import { detectCli, type CliStatus } from "./host/narrator/cli-status";
import { NarratorService } from "./host/narrator/narrator-service";
import { ShortStore } from "./host/narrator/short-store";
import { refreshRecorders } from "./host/recorder-refresh";
import { removeRecordingCommand, setupRecording, type RecordingContext } from "./host/recording-commands";
import { ReelsController, storyFeed } from "./host/reels-controller";
import { REELS_VIEW_ID, ReelsViewProvider } from "./host/reels-view";
import { onSettingsChange, readSettings, writeSettings } from "./host/settings-store";
import { SetupFlow } from "./host/setup-flow";
import { Shorts } from "./host/shorts";
import { StatusBarController } from "./host/status-bar";
import { folderActiveAt } from "./host/story/open-activity";
import { StoryEngine } from "./host/story/story-engine";
import { pruneStream } from "./host/stream-retention";
import { createViewActions, starredIds } from "./host/wire-actions";
export const COMMAND_IDS = [
  "kiroShorts.openPanel",
  "kiroShorts.setupRecording",
  "kiroShorts.removeRecording",
  "kiroShorts.openSettings",
  "kiroShorts.openChannel",
  "kiroShorts.demoMode",
] as const;
export type CommandId = (typeof COMMAND_IDS)[number];
/** Built-in command that VS Code creates for every contributed view. */
export const FOCUS_VIEW_COMMAND = `${REELS_VIEW_ID}.focus`;
/** Shown when Demo mode finds no demo pack in this install. */
export const DEMO_MISSING_TEXT = "Kiro Shorts: this install has no demo pack, so Demo mode has nothing to show. Install a build that bundles the demo shorts.";
export const ONBOARDING_REVEALED_KEY = "kiroShorts.onboarding.revealed";
function extensionVersion(context: vscode.ExtensionContext): string {
  const manifest = context.extension?.packageJSON as { version?: unknown } | undefined;
  return typeof manifest?.version === "string" ? manifest.version : "0.0.0";
}
function folderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}
/** Prunes the cross-window stream once; the global recorder keeps appending to it. */
function pruneStreamOnce(home: string): void {
  try {
    const dir = streamDir(home);
    if (existsSync(dir)) pruneStream(realpathSync.native(dir), Date.now());
  } catch {
    // Retention is best effort; the next activation tries again.
  }
}
/** Kiro CLI detection: fs lookup outside the workspace folders, then `--version` and `whoami`. */
function cliDetector(home: string): () => Promise<CliStatus> {
  const env = process.env;
  const locate = () =>
    locateKiroCli({ env, platform: process.platform, home, excludeDirs: folderPaths(), exists: isFile });
  return () => detectCli(locate, (path) => createCliRunner(path, env), env);
}
function narratorService(detect: () => Promise<CliStatus>): NarratorService {
  return new NarratorService({
    detect,
    makeRunner: (path) => createCliRunner(path, process.env),
    makeTempDir: () => mkdtempSync(join(tmpdir(), "kiro-shorts-narrator-")),
    removeDir: (path) => rmSync(path, { recursive: true, force: true }),
    lm: (modelId, prompt, timeoutMs) => runLm(modelId, prompt, timeoutMs),
  });
}
function storyEngine(watcher: EpisodeWatcher): StoryEngine {
  return new StoryEngine({
    episodes: () => watcher.entries(),
    numstat: readTreeNumstat,
    diff: readEpisodeDiff,
    now: Date.now,
    activeAt: folderActiveAt,
    trusted: () => vscode.workspace.isTrusted,
    timer: (callback, ms) => {
      const handle = setInterval(callback, ms);
      handle.unref?.();
      return { dispose: () => clearInterval(handle) };
    },
  });
}
export function activate(context: vscode.ExtensionContext): void {
  const rc: RecordingContext = { context, homeDir: homedir() };
  const watcher = new EpisodeWatcher();
  const view = new ReelsViewProvider(context.extensionUri);
  const status = new StatusBarController();
  const engine = storyEngine(watcher);
  const detect = cliDetector(rc.homeDir);
  const panel = new ChannelPanel(context.extensionUri);
  const store = new ShortStore(vscode.Uri.joinPath(context.globalStorageUri, "stories").fsPath);
  const postBoth = (message: HostMessage): Promise<unknown> => Promise.all([view.post(message), panel.post(message)]);
  const models = new ModelStore(context.globalStorageUri.fsPath);
  const ttsClient = new TtsClient(spawnRunner(vscode.Uri.joinPath(context.extensionUri, "tts", "runner.mjs").fsPath), () => models.dir());
  const neural = new NeuralVoice({
    settings: readSettings,
    modelInstalled: () => models.installed(),
    cache: new AudioCache(vscode.Uri.joinPath(context.globalStorageUri, "shorts-audio").fsPath),
    client: ttsClient,
    board: (id) => store.get(id),
    post: postBoth,
  });
  const demo = new DemoMode(vscode.Uri.joinPath(context.extensionUri, "demo-pack").fsPath, postBoth);
  let controller: ReelsController | undefined;
  const setup = new SetupFlow({
    rc,
    scope: () => controller?.scope() ?? "off",
    writeSettings,
    now: Date.now,
    detect,
    listModels: (cli) => (cli.path === null ? Promise.resolve([]) : listModels(createCliRunner(cli.path, process.env))),
    checkLm: () => checkLanguageModels(),
    changed: () => void controller?.refresh(),
    applyNeural: createNeuralSetup({ store: models, stop: () => neural.stop() }),
  });
  const channelDir = vscode.Uri.joinPath(context.globalStorageUri, "channel").fsPath;
  const watched = new WatchedStore(channelDir);
  const starred = new MarkStore(channelDir, "starred.json", MAX_STARRED);
  const hidden = new MarkStore(channelDir, "hidden.json", MAX_HIDDEN);
  const shorts = new Shorts({
    story: (id) => engine.story(id),
    store,
    narrator: narratorService(detect),
    settings: readSettings,
    setupDone: () => setup.done(),
    setupDoneAt: () => setup.doneAt(),
    trusted: () => vscode.workspace.isTrusted,
    folder: storedFolder,
    now: Date.now,
    // Both surfaces keep the latest short of every story they asked for.
    post: postBoth,
    hidden: () => hidden.ids(),
    stored: (board) => neural.schedule(board),
  });
  const deletion = new ShortDeletion({ store, hidden, forget: (id) => shorts.forget(id), now: Date.now });
  const actions = guardDemoActions(createViewActions({
    view,
    panel,
    watched,
    starred,
    deletion,
    channel: () => channel,
    chat: () => chat,
    now: Date.now,
  }), demo);
  const chat = new ChatNarration({ shorts, settings: readSettings, requests: createChatRequests(folderPaths) });
  const feed = demoFeed(storyFeed(engine, shorts), demo, neural, () => void vscode.window.showWarningMessage(DEMO_MISSING_TEXT));
  const settings = { read: readSettings, onChange: (listener: () => void) => onSettingsChange(() => listener()) };
  controller = new ReelsController({ rc, view, feed, setup, settings, status, actions, starred: () => starredIds(starred), demo: () => demo.active() });
  const ctrl = controller;
  const channel = wireChannel({ panel, engine, shorts, store, watched, starred, hidden, feed, settings, actions, state: () => ctrl.state(), demo });
  context.subscriptions.push(
    watcher,
    engine,
    view,
    view.register(),
    status,
    ctrl,
    panel,
    channel,
    chat,
    { dispose: () => ttsClient.dispose() },
    demo.onChange(() => (void ctrl.refresh(), void channel.postEntries())),
    watcher.onEpisode(() => void engine.refresh()),
    engine.onComplete((known) => void shorts.storyCompleted(known)),
  );
  watcher.start();
  void engine.start();
  pruneStreamOnce(rc.homeDir);
  const handlers: Record<CommandId, () => Promise<void>> = {
    "kiroShorts.openPanel": async () => {
      await vscode.commands.executeCommand(FOCUS_VIEW_COMMAND);
    },
    "kiroShorts.setupRecording": async () => {
      await setupRecording(rc);
      await ctrl.refresh();
    },
    "kiroShorts.removeRecording": async () => {
      await removeRecordingCommand(rc);
      await ctrl.refresh();
    },
    "kiroShorts.openSettings": async () => {
      await vscode.commands.executeCommand(FOCUS_VIEW_COMMAND);
      await ctrl.showSettings();
    },
    "kiroShorts.openChannel": async () => {
      channel.open();
    },
    "kiroShorts.demoMode": async () => {
      if (demo.active()) return demo.exit();
      if (!demo.enter()) void vscode.window.showWarningMessage(DEMO_MISSING_TEXT);
    },
  };
  for (const id of COMMAND_IDS) {
    context.subscriptions.push(vscode.commands.registerCommand(id, handlers[id]));
  }
  if (!vscode.workspace.isTrusted) return;
  if (!setup.done() && context.globalState.get(ONBOARDING_REVEALED_KEY) !== true) {
    void context.globalState.update(ONBOARDING_REVEALED_KEY, true);
    void Promise.resolve(vscode.commands.executeCommand(FOCUS_VIEW_COMMAND)).catch(() => {});
  }
  const bundled = vscode.Uri.joinPath(context.extensionUri, "dist", "recorder", "recorder.mjs").fsPath;
  void refreshRecorders(rc, folderPaths(), bundled, extensionVersion(context)).catch(() => {});
}
export function deactivate(): void {}
