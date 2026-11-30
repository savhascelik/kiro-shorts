import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { activate, activationId } from "../src/extension";
import { SETUP_PROMPTED_KEY } from "../src/host/recording-commands";
import { HOOK_FILE_NAME } from "../src/hooks/hook-file";
import { Uri, registeredCommands, resetStub, shownMessages, workspace } from "./vscode-stub";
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
function fakeContext(workspaceState = new FakeMemento()): {
  context: ExtensionContext;
  subscriptions: { dispose(): unknown }[];
} {
  const subscriptions: { dispose(): unknown }[] = [];
  const context = {
    subscriptions,
    workspaceState,
    globalState: new FakeMemento(),
    extensionUri: Uri.file(join(tmpdir(), "kiro-shorts-fake-extension")),
  };
  return { context: context as unknown as ExtensionContext, subscriptions };
}
const FIRST_RUN = /Set up episode recording now\?/;
describe("activate", () => {
  beforeEach(() => resetStub());
  it("registers exactly the manifest's command ids", () => {
    const { context, subscriptions } = fakeContext();
    activate(context);
    expect(MANIFEST_IDS).toHaveLength(4);
    expect([...registeredCommands].sort()).toEqual([...MANIFEST_IDS].sort());
    // One disposable per command plus the episode watcher.
    expect(subscriptions).toHaveLength(MANIFEST_IDS.length + 1);
  });
  it("disposes every registration through context.subscriptions", () => {
    const { context, subscriptions } = fakeContext();
    activate(context);
    for (const subscription of subscriptions) subscription.dispose();
    expect(registeredCommands).toEqual([]);
  });
  it("creates a new activation id on every activation", () => {
    activate(fakeContext().context);
    const first = activationId;
    activate(fakeContext().context);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(activationId).not.toBe(first);
  });
});
describe("first-run prompt", () => {
  let folder: string;
  beforeEach(() => {
    resetStub();
    folder = mkdtempSync(join(tmpdir(), "ks-ext-"));
    workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "ws", index: 0 }];
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const prompts = (): string[] => shownMessages.filter((message) => FIRST_RUN.test(message));
  it("shows once per workspace in a trusted folder without the hook file", async () => {
    const state = new FakeMemento();
    activate(fakeContext(state).context);
    await vi.waitFor(() => expect(prompts()).toHaveLength(1));
    expect(state.get(SETUP_PROMPTED_KEY)).toBe(true);
    activate(fakeContext(state).context);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(prompts()).toHaveLength(1);
  });
  it("stays silent in Restricted Mode or when the hook file exists", async () => {
    workspace.isTrusted = false;
    activate(fakeContext().context);
    workspace.isTrusted = true;
    mkdirSync(join(folder, ".kiro", "hooks"), { recursive: true });
    writeFileSync(join(folder, ".kiro", "hooks", HOOK_FILE_NAME), "{}\n");
    activate(fakeContext().context);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(prompts()).toEqual([]);
  });
});
