// Writes and removes exactly two files per scope: the recorder script and our
// hook file (global scope also creates the stream folder, which removal keeps).
// Node fs only (no vscode), so tests run against temp directories.
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { ensureEpisodesDir } from "../recorder/episode-store";
import { GLOBAL_DESCRIPTION, buildHookFile, globalCommand, workspaceCommand } from "./hook-file";
import type { InstallTarget } from "./install-target";
/**
 * Copies the recorder first, so the hook never points at a missing script,
 * then writes the hook JSON. Workspace scope also prepares .kiro/episodes/.
 */
export function installRecording(target: InstallTarget, recorderSourcePath: string, workspaceRoot?: string): void {
  mkdirSync(dirname(target.scriptPath), { recursive: true });
  copyFileSync(recorderSourcePath, target.scriptPath);
  const hookFile =
    target.scope === "global"
      ? buildHookFile((trigger) => globalCommand(target.scriptPath, trigger), GLOBAL_DESCRIPTION)
      : buildHookFile(workspaceCommand);
  if (target.streamDir !== undefined) mkdirSync(target.streamDir, { recursive: true });
  mkdirSync(dirname(target.hookPath), { recursive: true });
  writeFileSync(target.hookPath, `${JSON.stringify(hookFile, null, 2)}\n`, "utf8");
  if (target.scope === "workspace" && workspaceRoot !== undefined) ensureEpisodesDir(workspaceRoot);
}
/** Deletes only our hook file and recorder script; recorded episodes stay. */
export function removeRecording(target: InstallTarget): void {
  rmSync(target.hookPath, { force: true });
  rmSync(target.scriptPath, { force: true });
}
export function isInstalled(target: InstallTarget): boolean {
  return existsSync(target.hookPath);
}
