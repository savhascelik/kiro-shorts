// setupRecording with the vscode stub, a temp workspace and a temp fake home:
// never the real ~/.kiro. The Node check is mocked per test.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget, workspaceTarget } from "../src/hooks/install-target";
import { checkNode } from "../src/host/node-check";
import { INSTALL_STATE_KEYS, setupRecording, type RecordingContext } from "../src/host/recording-commands";
import { Uri, dialogAnswers, resetStub, shownWarnings, workspace } from "./vscode-stub";

vi.mock("../src/host/node-check", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/host/node-check")>()),
  checkNode: vi.fn(),
}));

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
let home: string;
let workspaceState: FakeMemento;
let globalState: FakeMemento;
let rc: RecordingContext;

beforeEach(() => {
  resetStub();
  vi.mocked(checkNode).mockResolvedValue({ ok: true, version: "v20.19.0" });
  base = mkdtempSync(join(tmpdir(), "ks-setup-"));
  folder = join(base, "work");
  home = join(base, "home");
  const extension = join(base, "extension");
  mkdirSync(folder);
  mkdirSync(home);
  mkdirSync(join(extension, "dist", "recorder"), { recursive: true });
  writeFileSync(join(extension, "dist", "recorder", "recorder.mjs"), "process.exit(0);\n");
  workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "ws", index: 0 }];
  workspaceState = new FakeMemento();
  globalState = new FakeMemento();
  const context = { workspaceState, globalState, extensionUri: Uri.file(extension), subscriptions: [] };
  rc = { context: context as unknown as ExtensionContext, activationId: "act-1", homeDir: home };
});
afterEach(() => {
  vi.mocked(checkNode).mockReset();
  rmSync(base, { recursive: true, force: true });
});

const nothingInstalled = (): void => {
  expect(existsSync(workspaceTarget(folder).hookPath)).toBe(false);
  expect(existsSync(globalTarget(home).hookPath)).toBe(false);
  expect(workspaceState.values.size + globalState.values.size).toBe(0);
};

describe("setupRecording refusals", () => {
  it("refuses in Restricted Mode", async () => {
    workspace.isTrusted = false;
    dialogAnswers.quickPick.push(0);
    await setupRecording(rc);
    expect(shownWarnings).toHaveLength(1);
    expect(shownWarnings[0]).toContain("Restricted Mode");
    nothingInstalled();
  });

  it("refuses without an open folder", async () => {
    workspace.workspaceFolders = undefined;
    dialogAnswers.quickPick.push(0);
    await setupRecording(rc);
    expect(shownWarnings).toEqual([expect.stringContaining("open a folder first")]);
    nothingInstalled();
  });

  it("refuses when node is missing or older than 20, before asking for a scope", async () => {
    for (const reason of ['could not run "node --version" (spawn node ENOENT)', "found Node.js v18.20.4"]) {
      shownWarnings.length = 0;
      vi.mocked(checkNode).mockResolvedValue({ ok: false, reason });
      dialogAnswers.quickPick.push(0);
      await setupRecording(rc);
      expect(shownWarnings).toHaveLength(1);
      expect(shownWarnings[0]).toContain("needs Node.js 20 or later on PATH");
      expect(shownWarnings[0]).toContain(reason);
      expect(dialogAnswers.quickPick).toEqual([0]);
      dialogAnswers.quickPick.length = 0;
      nothingInstalled();
    }
  });
});

describe("setupRecording installs", () => {
  it("installs workspace hooks and records the install state", async () => {
    dialogAnswers.quickPick.push(0);
    await setupRecording(rc);
    const target = workspaceTarget(folder);
    expect(existsSync(target.hookPath)).toBe(true);
    expect(existsSync(target.scriptPath)).toBe(true);
    expect(workspaceState.get(INSTALL_STATE_KEYS.workspace)).toMatchObject({ activationId: "act-1" });
    expect(globalState.values.size).toBe(0);
  });

  it("writes global hooks only after the modal confirmation", async () => {
    dialogAnswers.quickPick.push(1);
    await setupRecording(rc);
    expect(shownWarnings).toEqual(["Install Kiro Shorts hooks for every workspace?"]);
    nothingInstalled();

    dialogAnswers.quickPick.push(1);
    dialogAnswers.warning.push("Install");
    await setupRecording(rc);
    const target = globalTarget(home);
    expect(existsSync(target.hookPath)).toBe(true);
    expect(existsSync(target.scriptPath)).toBe(true);
    expect(globalState.get(INSTALL_STATE_KEYS.global)).toMatchObject({ activationId: "act-1" });
    expect(workspaceState.values.size).toBe(0);
    expect(existsSync(workspaceTarget(folder).hookPath)).toBe(false);
  });
});
