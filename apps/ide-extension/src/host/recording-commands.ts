// Setting up and removing episode recording. Setup asks exactly once: the
// Reels view's button or one Quick Pick whose items name every path they
// write. Removal keeps its Quick Pick plus modal, because it deletes files.
// File work is delegated to hooks/install-recording.
import * as vscode from "vscode";
import type { HookScope } from "../shared/episode";
import { installRecording, removeRecording } from "../hooks/install-recording";
import { globalTarget, workspaceTarget, type InstallTarget } from "../hooks/install-target";
import { episodesDir } from "../recorder/episode-store";
import { checkNode, MIN_NODE_MAJOR } from "./node-check";
export interface RecordingContext {
  context: vscode.ExtensionContext;
  homeDir: string;
}
export type InstallResult = { ok: true } | { ok: false; message: string };
export const RESTRICTED_MODE =
  "Kiro Shorts: episode recording needs a trusted workspace. This window is in Restricted Mode, where Kiro does not run hooks. Trust the workspace, then try again.";
export const NO_FOLDER = "Kiro Shorts: open a folder first. Workspace recording writes into the open folder.";
const noNode = (reason: string): string =>
  `Kiro Shorts: episode recording needs Node.js ${MIN_NODE_MAJOR} or later on PATH, because the Kiro hooks run the recorder with "node". Without it every hook fails and Kiro blocks your prompts, so no hooks were installed (${reason}). Install Node.js ${MIN_NODE_MAJOR}+, restart Kiro, then try again.`;
interface ScopeItem extends vscode.QuickPickItem {
  scope: HookScope;
}
function folderPath(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}
function targetFor(scope: HookScope, folder: string, homeDir: string): InstallTarget {
  return scope === "global" ? globalTarget(homeDir) : workspaceTarget(folder);
}
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
/** Every absolute path a setup of `scope` writes, in write order. */
export function setupPaths(scope: HookScope, folder: string | undefined, homeDir: string): string[] {
  if (scope === "global") {
    const target = globalTarget(homeDir);
    return [target.scriptPath, target.streamDir ?? "", target.hookPath].filter((path) => path !== "");
  }
  if (folder === undefined) return [];
  const target = workspaceTarget(folder);
  return [target.scriptPath, target.hookPath, episodesDir(folder)];
}
function scopeItems(homeDir: string, folder: string | undefined): ScopeItem[] {
  const workspacePaths = setupPaths("workspace", folder, homeDir);
  return [
    {
      label: "All Kiro windows (recommended)",
      description: "Hooks in ~/.kiro/hooks/",
      detail: `Writes ${setupPaths("global", folder, homeDir).join(", ")}; then .kiro/episodes/ (git-ignored, local) in each folder where Kiro runs, unless it has its own workspace hook`,
      scope: "global",
    },
    {
      label: "This workspace only",
      description: "Hooks in this folder's .kiro/hooks/",
      detail: workspacePaths.length > 0 ? `Writes ${workspacePaths.join(", ")}` : "Needs an open folder.",
      scope: "workspace",
    },
  ];
}
async function pickScope(rc: RecordingContext, placeHolder: string): Promise<HookScope | undefined> {
  const picked = await vscode.window.showQuickPick(scopeItems(rc.homeDir, folderPath()), { placeHolder });
  return picked?.scope;
}
function bundledRecorder(rc: RecordingContext): string {
  return vscode.Uri.joinPath(rc.context.extensionUri, "dist", "recorder", "recorder.mjs").fsPath;
}
/** Writes the files of `scope` after the trust and folder checks; the caller checked node. */
function writeScope(rc: RecordingContext, scope: HookScope): InstallResult {
  if (!vscode.workspace.isTrusted) return { ok: false, message: RESTRICTED_MODE };
  const folder = folderPath();
  if (scope === "workspace" && folder === undefined) return { ok: false, message: NO_FOLDER };
  try {
    installRecording(targetFor(scope, folder ?? "", rc.homeDir), bundledRecorder(rc), folder);
  } catch (error) {
    return { ok: false, message: `Kiro Shorts: setup failed: ${errorText(error)}` };
  }
  return { ok: true };
}
/** Installs `scope` without any dialog: the caller already has the user's consent. */
export async function installScope(rc: RecordingContext, scope: HookScope): Promise<InstallResult> {
  if (!vscode.workspace.isTrusted) return { ok: false, message: RESTRICTED_MODE };
  if (scope === "workspace" && folderPath() === undefined) return { ok: false, message: NO_FOLDER };
  const node = await checkNode();
  if (!node.ok) return { ok: false, message: noNode(node.reason) };
  return writeScope(rc, scope);
}
/** Palette command: one Quick Pick, and the pick is the consent. */
export async function setupRecording(rc: RecordingContext): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage(RESTRICTED_MODE);
    return;
  }
  const node = await checkNode();
  if (!node.ok) {
    void vscode.window.showWarningMessage(noNode(node.reason));
    return;
  }
  const scope = await pickScope(rc, "Record Kiro prompts as local episodes for:");
  if (scope === undefined) return;
  const result = writeScope(rc, scope);
  if (!result.ok) {
    void vscode.window.showWarningMessage(result.message);
    return;
  }
  const where = scope === "global" ? "all Kiro windows" : "this workspace";
  void vscode.window.showInformationMessage(`Kiro Shorts: episode recording is set up for ${where}.`);
}
export async function removeRecordingCommand(rc: RecordingContext): Promise<void> {
  const scope = await pickScope(rc, "Which Kiro Shorts episode hooks should be removed?");
  if (scope === undefined) return;
  const folder = folderPath();
  if (scope === "workspace" && folder === undefined) {
    void vscode.window.showWarningMessage(NO_FOLDER);
    return;
  }
  const target = targetFor(scope, folder ?? "", rc.homeDir);
  const detail = `Files:\n${target.hookPath}\n${target.scriptPath}`;
  const message = "Remove Kiro Shorts episode recording? Recorded episodes are kept.";
  const answer = await vscode.window.showWarningMessage(message, { modal: true, detail }, "Remove");
  if (answer !== "Remove") return;
  try {
    removeRecording(target);
  } catch (error) {
    void vscode.window.showErrorMessage(`Kiro Shorts: remove failed: ${errorText(error)}`);
    return;
  }
  void vscode.window.showInformationMessage(`Kiro Shorts: episode recording removed (${scope}).`);
}
