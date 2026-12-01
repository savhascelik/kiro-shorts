// activate() with the vscode stub, a temp workspace folder and a temp home
// (node:os homedir is mocked), so the real ~/.kiro is never read or written.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { COMMAND_IDS, FOCUS_VIEW_COMMAND, ONBOARDING_REVEALED_KEY, activate } from "../src/extension";
import { globalTarget } from "../src/hooks/install-target";
import { REELS_VIEW_ID } from "../src/host/reels-view";
import { SETUP_DONE_KEY } from "../src/host/setup-flow";
import { OTHER_FOLDER, recordOf } from "./fixtures/stored-short";
import { STORYBOARD } from "./webview/story-fixtures";
import {
  Uri,
  commandHandlers,
  configValues,
  executedCommands,
  registeredCommands,
  resetStub,
  resolveFakeView,
  statusBarItems,
  ViewColumn,
  webviewPanels,
  webviewViewProviders,
  workspace,
} from "./vscode-stub";

const paths = vi.hoisted(() => ({ home: "" }));
vi.mock("node:os", async (importOriginal) => {
  const os = await importOriginal<typeof import("node:os")>();
  return { ...os, homedir: () => paths.home };
});

interface Manifest {
  contributes?: { commands?: { command: string; title: string }[] };
}
const MANIFEST = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;
const MANIFEST_IDS = (MANIFEST.contributes?.commands ?? []).map((entry) => entry.command);
class FakeMemento {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  async update(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.values.delete(key);
    else this.values.set(key, value);
  }
}
let base: string;
let folder: string;
function fakeContext(globalState = new FakeMemento()): {
  context: ExtensionContext;
  subscriptions: { dispose(): unknown }[];
} {
  const subscriptions: { dispose(): unknown }[] = [];
  const context = {
    subscriptions,
    workspaceState: new FakeMemento(),
    globalState,
    extensionUri: Uri.file(join(base, "extension")),
    extension: { packageJSON: { version: "0.3.0" } },
    globalStorageUri: Uri.file(join(base, "storage")),
  };
  return { context: context as unknown as ExtensionContext, subscriptions };
}
/** Every file and folder under `dir`, relative. */
function listAll(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).sort();
}
const focusCalls = (): number => executedCommands.filter((call) => call.id === FOCUS_VIEW_COMMAND).length;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));
beforeEach(() => {
  resetStub();
  base = mkdtempSync(join(tmpdir(), "ks-ext-"));
  folder = join(base, "work");
  paths.home = join(base, "home");
  mkdirSync(folder);
  mkdirSync(paths.home);
  workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "ws", index: 0 }];
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("activate", () => {
  it("registers exactly the five manifest commands, the view and the status bar item", () => {
    activate(fakeContext().context);
    expect(MANIFEST_IDS).toHaveLength(5);
    expect([...COMMAND_IDS].sort()).toEqual([...MANIFEST_IDS].sort());
    expect([...registeredCommands].sort()).toEqual([...MANIFEST_IDS].sort());
    expect(webviewViewProviders.get(REELS_VIEW_ID)?.options).toEqual({
      webviewOptions: { retainContextWhenHidden: true },
    });
    expect(statusBarItems).toHaveLength(1);
    expect(statusBarItems[0]?.text).toBe("$(circle-slash) Shorts");
    expect(statusBarItems[0]?.command).toBe("kiroShorts.openPanel");
  });

  it("disposes every registration through context.subscriptions", () => {
    const { context, subscriptions } = fakeContext();
    activate(context);
    for (const subscription of subscriptions) subscription.dispose();
    expect(registeredCommands).toEqual([]);
    expect(webviewViewProviders.size).toBe(0);
    expect(statusBarItems[0]?.disposed).toBe(true);
  });

  it("opens the Reels view from the Open Reels command", async () => {
    activate(fakeContext().context);
    executedCommands.length = 0;
    await commandHandlers.get("kiroShorts.openPanel")?.();
    expect(executedCommands.map((call) => call.id)).toEqual([FOCUS_VIEW_COMMAND]);
  });

  it("opens the setup screen from the gear, also when the view gets ready later", async () => {
    activate(fakeContext().context);
    await settle();
    executedCommands.length = 0;
    await commandHandlers.get("kiroShorts.openSettings")?.();
    expect(executedCommands.map((call) => call.id)).toEqual([FOCUS_VIEW_COMMAND]);
    const fake = resolveFakeView(REELS_VIEW_ID);
    fake.send({ type: "ready" });
    await settle();
    expect(fake.posts.map((message) => (message as { type: string }).type)).toEqual(["state", "starred", "stories", "showSettings"]);
    await commandHandlers.get("kiroShorts.openSettings")?.();
    expect(fake.posts.at(-1)).toEqual({ type: "showSettings" });
  });

  it("opens one channel panel in the editor area; a second call reveals it", async () => {
    activate(fakeContext().context);
    await commandHandlers.get("kiroShorts.openChannel")?.();
    await commandHandlers.get("kiroShorts.openChannel")?.();
    expect(webviewPanels).toHaveLength(1);
    const panel = webviewPanels[0];
    expect([panel?.viewType, panel?.title, panel?.column, panel?.reveals]).toEqual([
      "kiroShorts.channel",
      "Kiro Shorts Channel",
      ViewColumn.Active,
      1,
    ]);
    expect(panel?.options).toEqual({
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [Uri.joinPath(Uri.file(join(base, "extension")), "dist", "webview")],
    });
    expect(panel?.webview.html).toContain('data-surface="channel"');
    panel?.send({ type: "ready" });
    await settle();
    expect(panel?.posts.map((message) => (message as { type: string }).type)).toEqual(["state", "starred", "channel"]);
    panel?.send({ type: "openSettings" });
    await settle();
    expect(executedCommands.map((call) => call.id)).toContain("kiroShorts.openSettings");
    panel?.dispose();
    await commandHandlers.get("kiroShorts.openChannel")?.();
    expect(webviewPanels).toHaveLength(2);
  });

  it("stars a short for both surfaces and deletes and restores only its cache file", async () => {
    const stories = join(base, "storage", "stories");
    mkdirSync(stories, { recursive: true });
    const record = recordOf(STORYBOARD, { folder: OTHER_FOLDER });
    writeFileSync(join(stories, `${STORYBOARD.storyId}.json`), JSON.stringify(record));
    writeFileSync(join(folder, "a.ts"), "export const a = 1;\n");
    activate(fakeContext().context);
    await settle();
    const view = resolveFakeView(REELS_VIEW_ID);
    view.send({ type: "ready" });
    await commandHandlers.get("kiroShorts.openChannel")?.();
    const panel = webviewPanels[0];
    panel?.send({ type: "ready" });
    await settle();
    const ids = (posts: unknown[]) => posts.filter((m) => (m as { type: string }).type === "channel").map((m) => (m as { entries: { card: { id: string } }[] }).entries.map((e) => e.card.id));
    expect(ids(panel?.posts ?? []).at(-1)).toEqual([STORYBOARD.storyId]);
    view.send({ type: "star", id: STORYBOARD.storyId, on: true });
    await settle();
    const starred = { type: "starred", ids: [STORYBOARD.storyId] };
    expect([view.posts.at(-1), panel?.posts.filter((m) => (m as { type: string }).type === "starred").at(-1)]).toEqual([starred, starred]);
    expect(Object.keys(JSON.parse(readFileSync(join(base, "storage", "channel", "starred.json"), "utf8")).ids)).toEqual([STORYBOARD.storyId]);
    const workspaceBefore = readFileSync(join(folder, "a.ts"), "utf8");
    panel?.send({ type: "deleteShort", id: STORYBOARD.storyId });
    await settle();
    expect(readdirSync(stories)).toEqual([]);
    expect(readFileSync(join(folder, "a.ts"), "utf8")).toBe(workspaceBefore);
    expect(listAll(folder)).toEqual(["a.ts"]);
    expect(Object.keys(JSON.parse(readFileSync(join(base, "storage", "channel", "hidden.json"), "utf8")).ids)).toEqual([STORYBOARD.storyId]);
    expect(ids(panel?.posts ?? []).at(-1)).toEqual([]);
    panel?.send({ type: "openStory", id: STORYBOARD.storyId });
    await settle();
    expect(panel?.posts.at(-1)).toEqual({ type: "short", storyId: STORYBOARD.storyId, short: null, writing: false });
    panel?.send({ type: "undoDelete", id: STORYBOARD.storyId });
    await settle();
    expect(JSON.parse(readFileSync(join(stories, `${STORYBOARD.storyId}.json`), "utf8"))).toEqual(record);
    expect(ids(panel?.posts ?? []).at(-1)).toEqual([STORYBOARD.storyId]);
  });

  it("opens the channel beside the active editor when the setting says so", async () => {
    configValues.set("kiroShorts.channel.location", "beside");
    activate(fakeContext().context);
    await commandHandlers.get("kiroShorts.openChannel")?.();
    expect(webviewPanels[0]?.column).toBe(ViewColumn.Beside);
  });

  it("prunes the cross-window stream once on activation", () => {
    const dir = globalTarget(paths.home).streamDir ?? "";
    mkdirSync(dir, { recursive: true });
    const old = join(dir, "old.jsonl");
    writeFileSync(old, "{}\n");
    const longAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    utimesSync(old, longAgo, longAgo);
    writeFileSync(join(dir, "new.jsonl"), "{}\n");
    activate(fakeContext().context);
    expect(readdirSync(dir)).toEqual(["new.jsonl"]);
  });
});

describe("first activation", () => {
  it("reveals the view once when nothing records, and writes no file", async () => {
    const globalState = new FakeMemento();
    activate(fakeContext(globalState).context);
    await settle();
    expect(focusCalls()).toBe(1);
    expect(globalState.get(ONBOARDING_REVEALED_KEY)).toBe(true);
    activate(fakeContext(globalState).context);
    await settle();
    expect(focusCalls()).toBe(1);
    expect(listAll(folder)).toEqual([]);
    expect(listAll(paths.home)).toEqual([]);
  });

  it("reveals nothing in Restricted Mode", async () => {
    workspace.isTrusted = false;
    const globalState = new FakeMemento();
    activate(fakeContext(globalState).context);
    await settle();
    expect(focusCalls()).toBe(0);
    expect(globalState.get(ONBOARDING_REVEALED_KEY)).toBeUndefined();
  });

  it("reveals nothing once setup is done", async () => {
    const hook = globalTarget(paths.home).hookPath;
    mkdirSync(join(hook, ".."), { recursive: true });
    writeFileSync(hook, "{}\n");
    const globalState = new FakeMemento();
    await globalState.update(SETUP_DONE_KEY, true);
    activate(fakeContext(globalState).context);
    await settle();
    expect(focusCalls()).toBe(0);
    expect(statusBarItems[0]?.text).toBe("$(record) Shorts");
  });

  it("reveals the setup screen once even when recording was set up in v0.1", async () => {
    const hook = globalTarget(paths.home).hookPath;
    mkdirSync(join(hook, ".."), { recursive: true });
    writeFileSync(hook, "{}\n");
    activate(fakeContext().context);
    await settle();
    expect(focusCalls()).toBe(1);
  });
});
