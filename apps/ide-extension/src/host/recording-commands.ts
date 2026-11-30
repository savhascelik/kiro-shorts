// "Set Up Episode Recording" / "Remove Episode Recording" commands and the
// one-time first-run prompt. File work is delegated to hooks/install-recording.
import * as vscode from "vscode";
import type { HookScope } from "../shared/episode";
import { installRecording, isInstalled, removeRecording } from "../hooks/install-recording";
import { globalTarget, workspaceTarget, type InstallTarget } from "../hooks/install-target";
import { checkNode, MIN_NODE_MAJOR } from "./node-check";
export const SETUP_PROMPTED_KEY = "kiroShorts.setupPrompted";
export const INSTALL_STATE_KEYS: Record<HookScope, string> = {
  workspace: "kiroShorts.install.workspace",
  global: "kiroShorts.install.global",
};
export interface InstallState {
  installedAt: number;
  activationId: string;
}
export interface RecordingContext {
  context: vscode.ExtensionContext;
  activationId: string;
  homeDir: string;
}
const RESTRICTED_MODE =
  "Kiro Shorts: episode recording needs a trusted workspace. This window is in Restricted Mode, where Kiro does not run hooks. Trust the workspace, then run the command again.";
const NO_FOLDER = "Kiro Shorts: open a folder first. Episodes are recorded per workspace folder.";
const noNode = (reason: string): string =>
  `Kiro Shorts: episode recording needs Node.js ${MIN_NODE_MAJOR} or later on PATH, because the Kiro hooks run the recorder with "node". Without it every hook fails and Kiro blocks your prompts, so no hooks were installed (${reason}). Install Node.js ${MIN_NODE_MAJOR}+, restart Kiro, then run the command again.`;
const FIRST_RUN =
  "Kiro Shorts can record each Kiro prompt in this workspace as a local episode. Set up episode recording now?";
interface ScopeItem extends vscode.QuickPickItem {
  scope: HookScope;
}
const SCOPE_ITEMS: ScopeItem[] = [
  {
    label: "Workspace (recommended)",
    description: "Hooks in this folder's .kiro/hooks/",
    scope: "workspace",
  },
  { label: "Global (experimental)", description: "Hooks in ~/.kiro/hooks/ for every workspace", scope: "global" },
];
function folderPath(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}
function targetFor(scope: HookScope, folder: string, homeDir: string): InstallTarget {
  return scope === "global" ? globalTarget(homeDir) : workspaceTarget(folder);
}
function stateFor(context: vscode.ExtensionContext, scope: HookScope): vscode.Memento {
  return scope === "global" ? context.globalState : context.workspaceState;
}
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
async function pickScope(placeHolder: string): Promise<HookScope | undefined> {
  const picked = await vscode.window.showQuickPick(SCOPE_ITEMS, { placeHolder });
  return picked?.scope;
}
async function confirm(message: string, target: InstallTarget, action: string): Promise<boolean> {
  const detail = `Files:\n${target.hookPath}\n${target.scriptPath}`;
  const answer = await vscode.window.showWarningMessage(message, { modal: true, detail }, action);
  return answer === action;
}
export async function setupRecording(rc: RecordingContext): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage(RESTRICTED_MODE);
    return;
  }
  const folder = folderPath();
  if (folder === undefined) {
    void vscode.window.showWarningMessage(NO_FOLDER);
    return;
  }
  const node = await checkNode();
  if (!node.ok) {
    void vscode.window.showWarningMessage(noNode(node.reason));
    return;
  }
  const scope = await pickScope("Where should Kiro Shorts install its episode hooks?");
  if (scope === undefined) return;
  const target = targetFor(scope, folder, rc.homeDir);
  if (scope === "global") {
    const ok = await confirm("Install Kiro Shorts hooks for every workspace?", target, "Install");
    if (!ok) return;
  }
  const source = vscode.Uri.joinPath(rc.context.extensionUri, "dist", "recorder", "recorder.mjs").fsPath;
  try {
    installRecording(target, source, scope === "workspace" ? folder : undefined);
  } catch (error) {
    void vscode.window.showErrorMessage(`Kiro Shorts: setup failed: ${errorText(error)}`);
    return;
  }
  const state: InstallState = { installedAt: Date.now(), activationId: rc.activationId };
  await stateFor(rc.context, scope).update(INSTALL_STATE_KEYS[scope], state);
  void vscode.window.showInformationMessage(`Kiro Shorts: episode recording is set up (${scope}): ${target.hookPath}`);
}
export async function removeRecordingCommand(rc: RecordingContext): Promise<void> {
  const scope = await pickScope("Which Kiro Shorts episode hooks should be removed?");
  if (scope === undefined) return;
  const folder = folderPath();
  if (scope === "workspace" && folder === undefined) {
    void vscode.window.showWarningMessage(NO_FOLDER);
    return;
  }
  const target = targetFor(scope, folder ?? "", rc.homeDir);
  if (!(await confirm("Remove Kiro Shorts episode recording? Recorded episodes are kept.", target, "Remove"))) {
    return;
  }
  try {
    removeRecording(target);
  } catch (error) {
    void vscode.window.showErrorMessage(`Kiro Shorts: remove failed: ${errorText(error)}`);
    return;
  }
  await stateFor(rc.context, scope).update(INSTALL_STATE_KEYS[scope], undefined);
  void vscode.window.showInformationMessage(`Kiro Shorts: episode recording removed (${scope}).`);
}
/** Asks once per workspace, only when trusted, a folder is open and no hook file exists. */
export async function maybePromptSetup(rc: RecordingContext): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = folderPath();
  if (folder === undefined || isInstalled(workspaceTarget(folder))) return;
  const memento = rc.context.workspaceState;
  if (memento.get(SETUP_PROMPTED_KEY) !== undefined) return;
  await memento.update(SETUP_PROMPTED_KEY, true);
  const answer = await vscode.window.showInformationMessage(FIRST_RUN, "Set Up", "Not Now");
  if (answer === "Set Up") await setupRecording(rc);
}
