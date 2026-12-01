// The channel's fullscreen fallback. VS Code 1.100 gives a webview iframe no
// `fullscreen` permission, so the page asks the host to maximize the editor
// group instead. The toggle command runs only when this IDE has it and the
// state would change, so restoring never un-maximizes a group the user
// maximized.
import * as vscode from "vscode";
export const MAXIMIZE_COMMAND = "workbench.action.toggleMaximizeEditorGroup";
export class EditorLayout {
  private maximized = false;
  /** True while this layout keeps the editor group maximized. */
  get isMaximized(): boolean {
    return this.maximized;
  }
  /** Maximizes (`on`) or restores the editor group; returns the new state. */
  async setMaximized(on: boolean): Promise<boolean> {
    if (on === this.maximized) return this.maximized;
    try {
      const commands = await vscode.commands.getCommands(true);
      if (!commands.includes(MAXIMIZE_COMMAND)) return this.maximized;
      await vscode.commands.executeCommand(MAXIMIZE_COMMAND);
      this.maximized = on;
    } catch {
      // The layout stays as it was.
    }
    return this.maximized;
  }
}
