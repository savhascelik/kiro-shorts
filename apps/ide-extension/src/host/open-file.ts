// Click-to-open: a changed-file row or a gutter line number in the webview
// opens that file of the episode's workspace folder at the line. The path
// comes from the webview, so it is validated against the folder first.
import { statSync } from "node:fs";
import { isAbsolute, posix, relative, resolve, win32 } from "node:path";
import * as vscode from "vscode";
/**
 * The absolute path of `path` inside `root`, or null when it is absolute,
 * has a `..` segment or a NUL, resolves outside `root`, or is not an
 * existing file.
 */
export function resolveEpisodeFile(root: string, path: string): string | null {
  if (path === "" || path.includes("\0")) return null;
  if (isAbsolute(path) || posix.isAbsolute(path) || win32.isAbsolute(path)) return null;
  if (path.split(/[\\/]/).includes("..")) return null;
  const abs = resolve(root, path);
  const rel = relative(root, abs);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
  try {
    return statSync(abs).isFile() ? abs : null;
  } catch {
    return null;
  }
}
/** Opens `path` of `root` in the editor at 1-based `line` (top when null). */
export async function openEpisodeFile(root: string, path: string, line: number | null): Promise<void> {
  const abs = resolveEpisodeFile(root, path);
  if (abs === null) {
    void vscode.window.showInformationMessage(`Kiro Shorts: ${path} no longer exists.`);
    return;
  }
  const options: vscode.TextDocumentShowOptions = { preview: true };
  if (line !== null && line >= 1) options.selection = new vscode.Range(line - 1, 0, line - 1, 0);
  try {
    await vscode.window.showTextDocument(vscode.Uri.file(abs), options);
  } catch {
    // The editor refused the file (for example a binary file); nothing to report.
  }
}
