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

export class Position {
  constructor(
    readonly line: number,
    readonly character: number,
  ) {}
}

export class Range {
  readonly start: Position;
  readonly end: Position;
  constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
    this.start = new Position(startLine, startCharacter);
    this.end = new Position(endLine, endCharacter);
  }
}

export enum StatusBarAlignment {
  Left = 1,
  Right = 2,
}

export enum ViewColumn {
  Active = -1,
  Beside = -2,
  One = 1,
}

export enum ConfigurationTarget {
  Global = 1,
  Workspace = 2,
  WorkspaceFolder = 3,
}

type Folder = { uri: Uri; name: string; index: number };
type Handler = (...args: unknown[]) => unknown;

/** Command ids passed to `commands.registerCommand`, in registration order. */
export const registeredCommands: string[] = [];
/** Handlers of the registered commands, by id. */
export const commandHandlers = new Map<string, Handler>();
/** Calls of `commands.executeCommand`, in order. */
export const executedCommands: { id: string; args: unknown[] }[] = [];
/** Information messages shown through `window.showInformationMessage`. */
export const shownMessages: string[] = [];
/** Messages shown through `window.showWarningMessage` and `window.showErrorMessage`. */
export const shownWarnings: string[] = [];
export const shownErrors: string[] = [];
/** Modal warnings (`{ modal: true }`), a subset of `shownWarnings`. */
export const shownModals: string[] = [];
/** Calls of `window.showTextDocument`, in order. */
export const shownDocuments: { uri: Uri; options: { selection?: Range; preview?: boolean } | undefined }[] = [];
/** Quick Picks shown, with their items. */
export const shownQuickPicks: { items: readonly unknown[]; options: unknown }[] = [];
/** Queued dialog answers, used in order: an item index for Quick Picks, an action for warnings and info messages. */
export const dialogAnswers = { quickPick: [] as number[], warning: [] as string[], info: [] as string[] };
/** Watchers created through `workspace.createFileSystemWatcher`, with their emitters. */
export const fileWatchers: { created: EventEmitter<Uri>; changed: EventEmitter<Uri> }[] = [];
/** Status bar items created through `window.createStatusBarItem`. */
export const statusBarItems: FakeStatusBarItem[] = [];
/** Providers passed to `window.registerWebviewViewProvider`, by view id. */
export const webviewViewProviders = new Map<string, { provider: unknown; options: unknown }>();
/** Fires `workspace.onDidChangeWorkspaceFolders`. */
export const workspaceFolderChanges = new EventEmitter<{ added: Folder[]; removed: Folder[] }>();
/** Configuration values by full key (`section.key`), read by `workspace.getConfiguration`. */
export const configValues = new Map<string, unknown>();
/** Calls of a configuration's `update`, in order. */
export const configUpdates: { key: string; value: unknown; target: unknown }[] = [];
/** Fires `workspace.onDidChangeConfiguration`. */
export const configurationChanges = new EventEmitter<{ affectsConfiguration(section: string): boolean }>();
/** Built-in command ids that `commands.getCommands` lists besides the registered ones. */
export const builtinCommands: string[] = [];
/** Panels created through `window.createWebviewPanel`, in order. */
export const webviewPanels: FakeWebviewPanel[] = [];

/** A fake WebviewPanel; tests drive it with `send`, `setVisible` and `dispose`. */
export interface FakeWebviewPanel {
  viewType: string;
  title: string;
  column: unknown;
  options: unknown;
  visible: boolean;
  reveals: number;
  disposed: boolean;
  posts: unknown[];
  webview: {
    html: string;
    cspSource: string;
    asWebviewUri(uri: Uri): Uri;
    postMessage(message: unknown): Promise<boolean>;
    onDidReceiveMessage: (listener: Listener<unknown>) => Disposable;
  };
  reveal(): void;
  onDidDispose: (listener: Listener<void>) => Disposable;
  onDidChangeViewState: (listener: Listener<void>) => Disposable;
  dispose(): void;
  send(message: unknown): void;
  setVisible(visible: boolean): void;
}

function fakePanel(viewType: string, title: string, column: unknown, options: unknown): FakeWebviewPanel {
  const received = new EventEmitter<unknown>();
  const viewState = new EventEmitter<void>();
  const disposed = new EventEmitter<void>();
  const panel: FakeWebviewPanel = {
    viewType,
    title,
    column,
    options,
    visible: true,
    reveals: 0,
    disposed: false,
    posts: [],
    webview: {
      html: "",
      cspSource: "vscode-webview://stub",
      asWebviewUri: (uri: Uri) => uri,
      postMessage: async (message: unknown) => {
        panel.posts.push(message);
        return true;
      },
      onDidReceiveMessage: received.event,
    },
    reveal: () => {
      panel.reveals += 1;
    },
    onDidDispose: disposed.event,
    onDidChangeViewState: viewState.event,
    dispose: () => {
      if (panel.disposed) return;
      panel.disposed = true;
      disposed.fire();
    },
    send: (message: unknown) => received.fire(message),
    setVisible: (visible: boolean) => {
      panel.visible = visible;
      viewState.fire();
    },
  };
  return panel;
}

export interface FakeStatusBarItem {
  id: string;
  alignment: StatusBarAlignment;
  name: string | undefined;
  text: string;
  tooltip: string | undefined;
  command: string | undefined;
  shown: boolean;
  disposed: boolean;
  show(): void;
  hide(): void;
  dispose(): void;
}

export function resetStub(): void {
  registeredCommands.length = 0;
  commandHandlers.clear();
  executedCommands.length = 0;
  shownMessages.length = 0;
  shownWarnings.length = 0;
  shownErrors.length = 0;
  shownModals.length = 0;
  shownDocuments.length = 0;
  shownQuickPicks.length = 0;
  dialogAnswers.quickPick.length = 0;
  dialogAnswers.warning.length = 0;
  dialogAnswers.info.length = 0;
  fileWatchers.length = 0;
  statusBarItems.length = 0;
  webviewViewProviders.clear();
  workspaceFolderChanges.dispose();
  configValues.clear();
  configUpdates.length = 0;
  configurationChanges.dispose();
  builtinCommands.length = 0;
  webviewPanels.length = 0;
  clipboardWrites.length = 0;
  lmConfig.supported = true;
  lmConfig.fail = false;
  lmConfig.models = [];
  workspace.workspaceFolders = undefined;
  workspace.isTrusted = true;
}

export const commands = {
  registerCommand(id: string, handler: Handler): Disposable {
    registeredCommands.push(id);
    commandHandlers.set(id, handler);
    return new Disposable(() => {
      const index = registeredCommands.indexOf(id);
      if (index >= 0) registeredCommands.splice(index, 1);
      commandHandlers.delete(id);
    });
  },
  async executeCommand(id: string, ...args: unknown[]): Promise<unknown> {
    executedCommands.push({ id, args });
    return commandHandlers.get(id)?.(...args);
  },
  async getCommands(_filterInternal?: boolean): Promise<string[]> {
    return [...registeredCommands, ...builtinCommands];
  },
};

/** A fake WebviewView resolved through the registered provider of `viewId`. */
export function resolveFakeView(viewId: string, visible = true) {
  const entry = webviewViewProviders.get(viewId);
  if (entry === undefined) throw new Error(`no provider for ${viewId}`);
  const received = new EventEmitter<unknown>();
  const visibility = new EventEmitter<void>();
  const disposed = new EventEmitter<void>();
  const posts: unknown[] = [];
  const view = {
    visible,
    webview: {
      html: "",
      options: {} as unknown,
      cspSource: "vscode-webview://stub",
      asWebviewUri: (uri: Uri) => uri,
      postMessage: async (message: unknown) => {
        posts.push(message);
        return true;
      },
      onDidReceiveMessage: received.event,
    },
    onDidChangeVisibility: visibility.event,
    onDidDispose: disposed.event,
  };
  (entry.provider as { resolveWebviewView(view: unknown): void }).resolveWebviewView(view);
  return {
    view,
    posts,
    send: (message: unknown) => received.fire(message),
    setVisible: (value: boolean) => {
      view.visible = value;
      visibility.fire();
    },
    dispose: () => disposed.fire(),
  };
}

export enum ProgressLocation {
  Notification = 15,
}
/** Titles of the progress notifications, and the reports each one received. */
export const progressTitles: string[] = [];
export const progressReports: { increment?: number; message?: string }[] = [];
export const window = {
  async withProgress<T>(
    options: { title?: string },
    task: (progress: { report(value: { increment?: number; message?: string }): void }, token: { onCancellationRequested(listener: () => void): unknown }) => Promise<T>,
  ): Promise<T> {
    progressTitles.push(options.title ?? "");
    return task({ report: (value) => void progressReports.push(value) }, { onCancellationRequested: () => undefined });
  },
  async showInformationMessage(message: string, ..._items: unknown[]): Promise<string | undefined> {
    shownMessages.push(message);
    return dialogAnswers.info.shift();
  },
  async showWarningMessage(message: string, ...items: unknown[]): Promise<string | undefined> {
    shownWarnings.push(message);
    const options = items[0];
    if (typeof options === "object" && options !== null && (options as { modal?: unknown }).modal === true) {
      shownModals.push(message);
    }
    return dialogAnswers.warning.shift();
  },
  async showErrorMessage(message: string, ..._items: unknown[]): Promise<undefined> {
    shownErrors.push(message);
    return undefined;
  },
  async showQuickPick(items: readonly unknown[], options?: unknown): Promise<unknown> {
    shownQuickPicks.push({ items, options });
    const index = dialogAnswers.quickPick.shift();
    return index === undefined ? undefined : items[index];
  },
  async showTextDocument(uri: Uri, options?: { selection?: Range; preview?: boolean }): Promise<unknown> {
    shownDocuments.push({ uri, options });
    return {};
  },
  createStatusBarItem(id: string, alignment: StatusBarAlignment, _priority?: number): FakeStatusBarItem {
    const item: FakeStatusBarItem = {
      id,
      alignment,
      name: undefined,
      text: "",
      tooltip: undefined,
      command: undefined,
      shown: false,
      disposed: false,
      show: () => {
        item.shown = true;
      },
      hide: () => {
        item.shown = false;
      },
      dispose: () => {
        item.disposed = true;
      },
    };
    statusBarItems.push(item);
    return item;
  },
  registerWebviewViewProvider(viewId: string, provider: unknown, options?: unknown): Disposable {
    webviewViewProviders.set(viewId, { provider, options });
    return new Disposable(() => webviewViewProviders.delete(viewId));
  },
  createWebviewPanel(viewType: string, title: string, column: unknown, options?: unknown): FakeWebviewPanel {
    const panel = fakePanel(viewType, title, column, options);
    webviewPanels.push(panel);
    return panel;
  },
};

export const workspace = {
  workspaceFolders: undefined as Folder[] | undefined,
  isTrusted: true as boolean,
  onDidChangeWorkspaceFolders: workspaceFolderChanges.event,
  onDidChangeConfiguration: configurationChanges.event,
  getConfiguration(section?: string) {
    const full = (key: string): string => (section === undefined || section === "" ? key : `${section}.${key}`);
    return {
      get<T>(key: string, fallback?: T): T | undefined {
        const name = full(key);
        return configValues.has(name) ? (configValues.get(name) as T) : fallback;
      },
      async update(key: string, value: unknown, target?: unknown): Promise<void> {
        const name = full(key);
        configValues.set(name, value);
        configUpdates.push({ key: name, value, target });
        configurationChanges.fire({
          affectsConfiguration: (prefix: string) => name === prefix || name.startsWith(`${prefix}.`),
        });
      },
    };
  },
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

/** Text written through `env.clipboard.writeText`, in order. */
export const clipboardWrites: string[] = [];

export const env = {
  appName: "Kiro",
  clipboard: {
    async writeText(text: string): Promise<void> {
      clipboardWrites.push(text);
    },
    async readText(): Promise<string> {
      return clipboardWrites.at(-1) ?? "";
    },
  },
};

export class CancellationTokenSource {
  private readonly cancelled = new EventEmitter<void>();
  readonly token = {
    isCancellationRequested: false,
    onCancellationRequested: this.cancelled.event,
  };
  cancel(): void {
    if (this.token.isCancellationRequested) return;
    this.token.isCancellationRequested = true;
    this.cancelled.fire();
  }
  dispose(): void {
    this.cancelled.dispose();
  }
}

export enum LanguageModelChatMessageRole {
  User = 1,
  Assistant = 2,
}

export class LanguageModelChatMessage {
  constructor(
    readonly role: LanguageModelChatMessageRole,
    readonly content: string,
  ) {}
  static User(content: string): LanguageModelChatMessage {
    return new LanguageModelChatMessage(LanguageModelChatMessageRole.User, content);
  }
}

/** A fake IDE language model; `reply` chunks are streamed, `hang` never answers, `fail` rejects. */
export interface FakeLmModel {
  id: string;
  vendor: string;
  name: string;
  reply: string[];
  hang?: boolean;
  fail?: boolean;
  /** Each request: its messages, options and whether its token was cancelled at the end. */
  requests: { messages: LanguageModelChatMessage[]; options: unknown; token: { isCancellationRequested: boolean } }[];
}
/** Models `lm.selectChatModels` returns; `supported: false` removes the function, `fail` makes it reject. */
export const lmConfig = { supported: true, fail: false, models: [] as FakeLmModel[] };

async function* stream(chunks: readonly string[]): AsyncIterable<string> {
  for (const chunk of chunks) yield chunk;
}
function chatOf(model: FakeLmModel) {
  return {
    id: model.id,
    vendor: model.vendor,
    name: model.name,
    async sendRequest(messages: LanguageModelChatMessage[], options: unknown, token: { isCancellationRequested: boolean }) {
      model.requests.push({ messages, options, token });
      if (model.fail) throw new Error("model failed");
      if (model.hang) await new Promise(() => undefined);
      return { text: stream(model.reply) };
    },
  };
}
async function selectChatModels(selector: { id?: string } = {}) {
  if (lmConfig.fail) throw new Error("no access");
  return lmConfig.models.filter((model) => selector.id === undefined || model.id === selector.id).map(chatOf);
}
export const lm = {
  get selectChatModels() {
    return lmConfig.supported ? selectChatModels : undefined;
  },
};

export const version = "1.145.0";
