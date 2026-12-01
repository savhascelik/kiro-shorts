// The channel's fullscreen. A webview iframe has no `fullscreen` permission
// (Kiro IDE 1.145 and VS Code), so the page asks the host for Zen mode, which
// goes window-fullscreen and hides the side bar, panel and status bar. With
// more than one editor group the channel's group is also maximized. Exit
// undoes only what this layout did, in reverse order. `exitZenMode` is a
// no-op outside Zen mode, so a user who already left with Escape is safe.
// A command runs only when this IDE lists it.
import * as vscode from "vscode";
export const ZEN_COMMAND = "workbench.action.toggleZenMode";
export const EXIT_ZEN_COMMAND = "workbench.action.exitZenMode";
export const MAXIMIZE_COMMAND = "workbench.action.toggleMaximizeEditorGroup";
/** Number of editor groups; 1 where the IDE has no tab groups API. */
function editorGroups(): number {
  try {
    return vscode.window.tabGroups.all.length;
  } catch {
    return 1;
  }
}
export class EditorLayout {
  private zen = false;
  private maximized = false;
  constructor(private readonly groups: () => number = editorGroups) {}
  /** True while this layout keeps Zen mode or the maximized group on. */
  get isFullscreen(): boolean {
    return this.zen || this.maximized;
  }
  /** Enters (`on`) or leaves the fullscreen layout; returns whether it is on. */
  async setFullscreen(on: boolean): Promise<boolean> {
    if (on === this.isFullscreen) return this.isFullscreen;
    try {
      const listed = new Set(await vscode.commands.getCommands(true));
      if (on) await this.enter(listed);
      else await this.leave(listed);
    } catch {
      // The layout keeps what it reached.
    }
    return this.isFullscreen;
  }
  private async enter(listed: ReadonlySet<string>): Promise<void> {
    if (listed.has(ZEN_COMMAND)) {
      await vscode.commands.executeCommand(ZEN_COMMAND);
      this.zen = true;
    }
    if (this.groups() > 1 && listed.has(MAXIMIZE_COMMAND)) {
      await vscode.commands.executeCommand(MAXIMIZE_COMMAND);
      this.maximized = true;
    }
  }
  private async leave(listed: ReadonlySet<string>): Promise<void> {
    if (this.maximized) {
      this.maximized = false;
      await vscode.commands.executeCommand(MAXIMIZE_COMMAND);
    }
    if (this.zen) {
      this.zen = false;
      await vscode.commands.executeCommand(listed.has(EXIT_ZEN_COMMAND) ? EXIT_ZEN_COMMAND : ZEN_COMMAND);
    }
  }
}
