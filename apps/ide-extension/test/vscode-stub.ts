// Minimal fake of the `vscode` module for Vitest (aliased in vitest.config.ts).
// It covers only what the extension uses; grow it as the host code grows.
type Listener<T> = (value: T) => void;

export class Disposable {
  constructor(private readonly onDispose: () => void = () => {}) {}
  dispose(): void {
    this.onDispose();
  }
}

export class EventEmitter<T> {
  private listeners: Listener<T>[] = [];
  readonly event = (listener: Listener<T>): Disposable => {
    this.listeners.push(listener);
    return new Disposable(() => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    });
  };
  fire(value: T): void {
    for (const listener of [...this.listeners]) listener(value);
  }
  dispose(): void {
    this.listeners = [];
  }
}

export class Uri {
  private constructor(readonly fsPath: string) {}
  get path(): string {
    return this.fsPath.replace(/\\/g, "/");
  }
  static file(path: string): Uri {
    return new Uri(path);
  }
  static joinPath(base: Uri, ...segments: string[]): Uri {
    return new Uri([base.fsPath, ...segments].join("/"));
  }
  toString(): string {
    return `file://${this.path}`;
  }
}

export class RelativePattern {
  constructor(
    readonly base: unknown,
    readonly pattern: string,
  ) {}
}

export enum ViewColumn {
  Active = -1,
  Beside = -2,
  One = 1,
  Two = 2,
}

/** Command ids passed to `commands.registerCommand`, in registration order. */
export const registeredCommands: string[] = [];
/** Information messages shown through `window.showInformationMessage`. */
export const shownMessages: string[] = [];
/** Messages shown through `window.showWarningMessage` and `window.showErrorMessage`. */
export const shownWarnings: string[] = [];
export const shownErrors: string[] = [];
/** Queued dialog answers, used in order: an item index for Quick Picks, an action for warnings. */
export const dialogAnswers = { quickPick: [] as number[], warning: [] as string[] };
/** Watchers created through `workspace.createFileSystemWatcher`, with their emitters. */
export const fileWatchers: { created: EventEmitter<Uri>; changed: EventEmitter<Uri> }[] = [];

export function resetStub(): void {
  registeredCommands.length = 0;
  shownMessages.length = 0;
  shownWarnings.length = 0;
  shownErrors.length = 0;
  dialogAnswers.quickPick.length = 0;
  dialogAnswers.warning.length = 0;
  fileWatchers.length = 0;
  workspace.workspaceFolders = undefined;
  workspace.isTrusted = true;
}

export const commands = {
  registerCommand(id: string, _handler: (...args: unknown[]) => unknown): Disposable {
    registeredCommands.push(id);
    return new Disposable(() => {
      const index = registeredCommands.indexOf(id);
      if (index >= 0) registeredCommands.splice(index, 1);
    });
  },
};

export const window = {
  async showInformationMessage(message: string, ..._items: unknown[]): Promise<undefined> {
    shownMessages.push(message);
    return undefined;
  },
  async showWarningMessage(message: string, ..._items: unknown[]): Promise<string | undefined> {
    shownWarnings.push(message);
    return dialogAnswers.warning.shift();
  },
  async showErrorMessage(message: string, ..._items: unknown[]): Promise<undefined> {
    shownErrors.push(message);
    return undefined;
  },
  async showQuickPick(items: readonly unknown[], _options?: unknown): Promise<unknown> {
    const index = dialogAnswers.quickPick.shift();
    return index === undefined ? undefined : items[index];
  },
  createOutputChannel(name: string) {
    const lines: string[] = [];
    return { name, lines, appendLine: (line: string) => lines.push(line), show: () => {}, dispose: () => {} };
  },
  createWebviewPanel(viewType: string, title: string, _column: unknown, _options?: unknown) {
    const onDidDispose = new EventEmitter<void>();
    const onDidReceiveMessage = new EventEmitter<unknown>();
    return {
      viewType,
      title,
      webview: {
        html: "",
        cspSource: "vscode-webview://stub",
        asWebviewUri: (uri: Uri) => uri,
        postMessage: async (_message: unknown) => true,
        onDidReceiveMessage: onDidReceiveMessage.event,
      },
      onDidDispose: onDidDispose.event,
      reveal: () => {},
      dispose: () => onDidDispose.fire(),
    };
  },
};

export const workspace = {
  workspaceFolders: undefined as { uri: Uri; name: string; index: number }[] | undefined,
  isTrusted: true as boolean,
  fs: {
    async readFile(_uri: Uri): Promise<Uint8Array> {
      return new Uint8Array();
    },
    async writeFile(_uri: Uri, _content: Uint8Array): Promise<void> {},
    async stat(_uri: Uri): Promise<{ type: number }> {
      throw new Error("not found");
    },
  },
  createFileSystemWatcher(_pattern: unknown) {
    const created = new EventEmitter<Uri>();
    const changed = new EventEmitter<Uri>();
    const deleted = new EventEmitter<Uri>();
    fileWatchers.push({ created, changed });
    return {
      onDidCreate: created.event,
      onDidChange: changed.event,
      onDidDelete: deleted.event,
      dispose: () => {},
    };
  },
};

export const env = { appName: "Kiro" };

export const version = "1.145.0";
