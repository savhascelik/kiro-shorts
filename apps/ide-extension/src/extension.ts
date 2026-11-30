// Extension host entry. Registers every command declared in the manifest's
// `contributes.commands`; later items replace the placeholder handlers.
import * as vscode from "vscode";

export const COMMAND_IDS = [
  "kiroShorts.openPanel",
  "kiroShorts.setupRecording",
  "kiroShorts.removeRecording",
  "kiroShorts.runSpikeChecks",
] as const;

export type CommandId = (typeof COMMAND_IDS)[number];

const NOT_AVAILABLE = "Not available yet in this build.";

export function activate(context: vscode.ExtensionContext): void {
  for (const id of COMMAND_IDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () => {
        void vscode.window.showInformationMessage(NOT_AVAILABLE);
      }),
    );
  }
}

export function deactivate(): void {}
