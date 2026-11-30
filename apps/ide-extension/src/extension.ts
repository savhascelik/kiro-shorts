// Extension host entry. Wires the episode and stream watchers, the Reels view in the
// Activity Bar, the status bar item and the three manifest commands. On the
// first activation in a trusted window without recording it reveals the view
// once; nothing is written before the user picks a scope there or in the
// palette command.
import { homedir } from "node:os";
import * as vscode from "vscode";
import { EpisodeWatcher } from "./host/episode-watcher";
import { refreshRecorders } from "./host/recorder-refresh";
import { removeRecordingCommand, setupRecording, type RecordingContext } from "./host/recording-commands";
import { ReelsController } from "./host/reels-controller";
import { REELS_VIEW_ID, ReelsViewProvider } from "./host/reels-view";
import { StatusBarController } from "./host/status-bar";
import { StreamWatcher } from "./host/stream-watcher";
export const COMMAND_IDS = ["kiroShorts.openPanel", "kiroShorts.setupRecording", "kiroShorts.removeRecording"] as const;
export type CommandId = (typeof COMMAND_IDS)[number];
/** Built-in command that VS Code creates for every contributed view. */
export const FOCUS_VIEW_COMMAND = `${REELS_VIEW_ID}.focus`;
export const ONBOARDING_REVEALED_KEY = "kiroShorts.onboarding.revealed";
function extensionVersion(context: vscode.ExtensionContext): string {
  const manifest = context.extension?.packageJSON as { version?: unknown } | undefined;
  return typeof manifest?.version === "string" ? manifest.version : "0.0.0";
}
function folderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}
export function activate(context: vscode.ExtensionContext): void {
  const rc: RecordingContext = { context, homeDir: homedir() };
  const watcher = new EpisodeWatcher();
  const view = new ReelsViewProvider(context.extensionUri);
  const status = new StatusBarController();
  const stream = new StreamWatcher(rc.homeDir);
  const controller = new ReelsController(rc, view, watcher, stream, status);
  context.subscriptions.push(watcher, stream, view, view.register(), status, controller);
  watcher.start();
  // Follows the cross-window stream when the global recorder is set up;
  // controller.refresh() starts it after a later global install.
  stream.start();
  const handlers: Record<CommandId, () => Promise<void>> = {
    "kiroShorts.openPanel": async () => {
      await vscode.commands.executeCommand(FOCUS_VIEW_COMMAND);
    },
    "kiroShorts.setupRecording": async () => {
      await setupRecording(rc);
      await controller.refresh();
    },
    "kiroShorts.removeRecording": async () => {
      await removeRecordingCommand(rc);
      await controller.refresh();
    },
  };
  for (const id of COMMAND_IDS) {
    context.subscriptions.push(vscode.commands.registerCommand(id, handlers[id]));
  }
  if (!vscode.workspace.isTrusted) return;
  if (controller.scope() === "off" && context.globalState.get(ONBOARDING_REVEALED_KEY) !== true) {
    void context.globalState.update(ONBOARDING_REVEALED_KEY, true);
    void Promise.resolve(vscode.commands.executeCommand(FOCUS_VIEW_COMMAND)).catch(() => {});
  }
  const bundled = vscode.Uri.joinPath(context.extensionUri, "dist", "recorder", "recorder.mjs").fsPath;
  void refreshRecorders(rc, folderPaths(), bundled, extensionVersion(context)).catch(() => {});
}
export function deactivate(): void {}
