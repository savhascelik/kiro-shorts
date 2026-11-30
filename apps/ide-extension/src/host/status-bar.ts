// The right-aligned status bar item: recording state, the count of new
// episodes that arrived while the view was hidden, and a click that focuses
// the Reels view.
import * as vscode from "vscode";
import type { RecordingScope } from "../shared/view-state";
export const STATUS_BAR_COMMAND = "kiroShorts.openPanel";
const TOOLTIPS: Record<RecordingScope, string> = {
  off: "Kiro Shorts: recording is off. Click to open Reels and set it up.",
  workspace: "Kiro Shorts: recording this workspace. Click to open Reels.",
  global: "Kiro Shorts: recording all Kiro windows. Click to open Reels.",
  both: "Kiro Shorts: recording all Kiro windows and this workspace. Click to open Reels.",
};
/** Status bar text for a scope and the unseen episode count. */
export function statusText(scope: RecordingScope, unseen: number): string {
  if (scope === "off") return "$(circle-slash) Shorts";
  return unseen > 0 ? `$(record) Shorts +${unseen}` : "$(record) Shorts";
}
export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  constructor(item?: vscode.StatusBarItem) {
    this.item = item ?? vscode.window.createStatusBarItem("kiroShorts.status", vscode.StatusBarAlignment.Right, 100);
    this.item.name = "Kiro Shorts";
    this.item.command = STATUS_BAR_COMMAND;
  }
  update(scope: RecordingScope, unseen: number): void {
    this.item.text = statusText(scope, unseen);
    this.item.tooltip = TOOLTIPS[scope];
    this.item.show();
  }
  dispose(): void {
    this.item.dispose();
  }
}
