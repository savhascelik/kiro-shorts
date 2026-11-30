// Extension host entry. Registers every command declared in the manifest's
// `contributes.commands`; later items replace the remaining placeholders.
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import * as vscode from "vscode";
import { EpisodeWatcher } from "./host/episode-watcher";
import { KiroShortsPanel } from "./host/panel";
import {
  maybePromptSetup,
  removeRecordingCommand,
  setupRecording,
  type RecordingContext,
} from "./host/recording-commands";
export const COMMAND_IDS = [
  "kiroShorts.openPanel",
  "kiroShorts.setupRecording",
  "kiroShorts.removeRecording",
  "kiroShorts.runSpikeChecks",
] as const;
export type CommandId = (typeof COMMAND_IDS)[number];
const NOT_AVAILABLE = "Not available yet in this build.";
/** Random id of the current activation; a new id means the host reloaded. */
export let activationId = "";
export function activate(context: vscode.ExtensionContext): void {
  activationId = randomUUID();
  const rc: RecordingContext = { context, activationId, homeDir: homedir() };
  const watcher = new EpisodeWatcher(context.workspaceState);
  context.subscriptions.push(watcher);
  watcher.start();
  const showPanel = (): KiroShortsPanel => {
    const { panel, created } = KiroShortsPanel.createOrShow(context.extensionUri);
    if (created) watcher.attach(panel);
    return panel;
  };
  const handlers: Partial<Record<CommandId, () => Promise<void>>> = {
    "kiroShorts.openPanel": async () => {
      showPanel();
    },
    "kiroShorts.setupRecording": () => setupRecording(rc),
    "kiroShorts.removeRecording": () => removeRecordingCommand(rc),
  };
  for (const id of COMMAND_IDS) {
    const handler = handlers[id];
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () => {
        if (handler !== undefined) return handler();
        void vscode.window.showInformationMessage(NOT_AVAILABLE);
        return undefined;
      }),
    );
  }
  void maybePromptSetup(rc).catch(() => {});
}
export function deactivate(): void {}
