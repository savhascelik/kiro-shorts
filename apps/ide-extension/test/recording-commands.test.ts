// Setup and removal with the vscode stub, a temp workspace and a temp fake
// home: never the real ~/.kiro. The Node check is mocked per test.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget, workspaceTarget } from "../src/hooks/install-target";
import { checkNode } from "../src/host/node-check";
import {
  NO_FOLDER,
  RESTRICTED_MODE,
  installScope,
  removeRecordingCommand,
  setupRecording,
  type RecordingContext,
} from "../src/host/recording-commands";
import { episodesDir } from "../src/recorder/episode-store";
import {
  Uri,
  dialogAnswers,
  resetStub,
  shownModals,
  shownQuickPicks,
  shownWarnings,
  workspace,
} from "./vscode-stub";

vi.mock("../src/host/node-check", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/host/node-check")>()),
  checkNode: vi.fn(),
}));

let base: string;
let folder: string;
let home: string;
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
  const context = { extensionUri: Uri.file(extension), subscriptions: [] };
  rc = { context: context as unknown as ExtensionContext, homeDir: home };
});
afterEach(() => {
  vi.mocked(checkNode).mockReset();
  rmSync(base, { recursive: true, force: true });
});

const nothingInstalled = (): void => {
  expect(existsSync(workspaceTarget(folder).hookPath)).toBe(false);
  expect(existsSync(globalTarget(home).hookPath)).toBe(false);
  expect(existsSync(join(home, ".kiro"))).toBe(false);
};
const quickPickDetails = (): string[] =>
  (shownQuickPicks[0]?.items ?? []).map((item) => String((item as { detail?: string }).detail));

describe("setupRecording refusals", () => {
  it("refuses in Restricted Mode before any Quick Pick", async () => {
    workspace.isTrusted = false;
    dialogAnswers.quickPick.push(0);
    await setupRecording(rc);
    expect(shownWarnings).toEqual([RESTRICTED_MODE]);
    expect(shownQuickPicks).toEqual([]);
    nothingInstalled();
  });

  it("refuses the workspace pick without an open folder", async () => {
    workspace.workspaceFolders = undefined;
    dialogAnswers.quickPick.push(1);
    await setupRecording(rc);
    expect(shownWarnings).toEqual([NO_FOLDER]);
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

  it("writes nothing when the Quick Pick is dismissed", async () => {
    await setupRecording(rc);
    expect(shownQuickPicks).toHaveLength(1);
    nothingInstalled();
  });
});

describe("setupRecording installs after one Quick Pick", () => {
  it("offers all Kiro windows first and names every path each choice writes", async () => {
    await setupRecording(rc);
    const items = (shownQuickPicks[0]?.items ?? []) as { label: string }[];
    expect(items.map((item) => item.label)).toEqual(["All Kiro windows (recommended)", "This workspace only"]);
    const global = globalTarget(home);
    const local = workspaceTarget(folder);
    const [globalDetail = "", workspaceDetail = ""] = quickPickDetails();
    for (const path of [global.hookPath, global.scriptPath, global.streamDir ?? "-"]) {
      expect(globalDetail).toContain(path);
    }
    for (const path of [local.hookPath, local.scriptPath, episodesDir(folder)]) expect(workspaceDetail).toContain(path);
  });

  it("writes the global hook, recorder and stream folder under the temp home with no modal", async () => {
    dialogAnswers.quickPick.push(0);
    await setupRecording(rc);
    const target = globalTarget(home);
    expect(shownQuickPicks).toHaveLength(1);
    expect(shownModals).toEqual([]);
    expect(shownWarnings).toEqual([]);
    expect(existsSync(target.hookPath)).toBe(true);
    expect(existsSync(target.scriptPath)).toBe(true);
    expect(existsSync(target.streamDir ?? "")).toBe(true);
    expect(existsSync(workspaceTarget(folder).hookPath)).toBe(false);
  });

  it("writes the workspace hook, recorder and episodes folder for the workspace pick", async () => {
    dialogAnswers.quickPick.push(1);
    await setupRecording(rc);
    const target = workspaceTarget(folder);
    expect(shownModals).toEqual([]);
    expect(existsSync(target.hookPath)).toBe(true);
    expect(existsSync(target.scriptPath)).toBe(true);
    expect(existsSync(episodesDir(folder))).toBe(true);
    expect(existsSync(join(home, ".kiro"))).toBe(false);
  });
});

describe("installScope", () => {
  it("installs without any dialog", async () => {
    expect(await installScope(rc, "global")).toEqual({ ok: true });
    expect(existsSync(globalTarget(home).hookPath)).toBe(true);
    expect(shownQuickPicks).toEqual([]);
    expect(shownWarnings).toEqual([]);
  });

  it("returns the refusal messages instead of showing them", async () => {
    workspace.isTrusted = false;
    expect(await installScope(rc, "global")).toEqual({ ok: false, message: RESTRICTED_MODE });
    workspace.isTrusted = true;
    workspace.workspaceFolders = undefined;
    expect(await installScope(rc, "workspace")).toEqual({ ok: false, message: NO_FOLDER });
    vi.mocked(checkNode).mockResolvedValue({ ok: false, reason: "found Node.js v18.20.4" });
    const result = await installScope(rc, "global");
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.message).toContain("found Node.js v18.20.4");
    expect(shownWarnings).toEqual([]);
    nothingInstalled();
  });

  it("allows the global scope without an open folder", async () => {
    workspace.workspaceFolders = undefined;
    expect(await installScope(rc, "global")).toEqual({ ok: true });
    expect(existsSync(globalTarget(home).scriptPath)).toBe(true);
  });
});

describe("removeRecordingCommand", () => {
  it("deletes the hook files only after the modal confirmation", async () => {
    await installScope(rc, "global");
    dialogAnswers.quickPick.push(0);
    await removeRecordingCommand(rc);
    expect(shownModals).toHaveLength(1);
    expect(existsSync(globalTarget(home).hookPath)).toBe(true);
    dialogAnswers.quickPick.push(0);
    dialogAnswers.warning.push("Remove");
    await removeRecordingCommand(rc);
    expect(existsSync(globalTarget(home).hookPath)).toBe(false);
    expect(existsSync(globalTarget(home).streamDir ?? "")).toBe(true);
  });
});
