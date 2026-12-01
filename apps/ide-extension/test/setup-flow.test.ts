// SetupFlow against a temp home and folder with the real installScope
// (checkNode mocked) and a fake Kiro CLI detection: no real kiro-cli runs.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget } from "../src/hooks/install-target";
import type { CliStatus } from "../src/host/narrator/cli-status";
import { checkNode } from "../src/host/node-check";
import { recordingScope } from "../src/host/recording-state";
import { SETUP_DONE_AT_KEY, SETUP_DONE_KEY, SetupFlow, records, type SetupFlowDeps } from "../src/host/setup-flow";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { Uri, resetStub, workspace } from "./vscode-stub";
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
    this.values.set(key, value);
  }
}
let base: string;
let home: string;
let work: string;
let globalState: FakeMemento;
let written: Settings[];
let clock: number;
let changes: number;
const listAll = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: "utf8" }).sort();
function flow(overrides: Partial<SetupFlowDeps> = {}): SetupFlow {
  const extension = join(base, "extension");
  const context = { globalState, extensionUri: Uri.file(extension) } as unknown as ExtensionContext;
  return new SetupFlow({
    rc: { context, homeDir: home },
    scope: () => recordingScope([work], home),
    writeSettings: async (settings) => void written.push(settings),
    now: () => clock,
    detect: async () => ({ cli: "signed-out", version: "2.27.0", path: "/bin/kiro-cli" }),
    listModels: async () => ["auto", "claude-sonnet-4.5"],
    checkLm: async () => ({ state: "none", models: [] }),
    changed: () => void (changes += 1),
    ...overrides,
  });
}
beforeEach(() => {
  resetStub();
  vi.mocked(checkNode).mockResolvedValue({ ok: true, version: "v20.19.0" });
  base = mkdtempSync(join(tmpdir(), "ks-setup-"));
  home = join(base, "home");
  work = join(base, "work");
  mkdirSync(join(base, "extension", "dist", "recorder"), { recursive: true });
  writeFileSync(join(base, "extension", "dist", "recorder", "recorder.mjs"), "process.exit(0);\n");
  mkdirSync(home);
  mkdirSync(work);
  workspace.workspaceFolders = [{ uri: Uri.file(work), name: "ws", index: 0 }];
  globalState = new FakeMemento();
  written = [];
  clock = 1000;
  changes = 0;
});
afterEach(() => rmSync(base, { recursive: true, force: true }));
describe("SetupFlow.saveSetup", () => {
  it("installs the global scope into the temp home only, writes the settings and marks setup done", async () => {
    const setup = flow();
    expect(setup.done()).toBe(false);
    const settings: Settings = { ...DEFAULT_SETTINGS, model: "template" };
    await setup.saveSetup(settings, "global");
    const target = globalTarget(home);
    expect(listAll(home).map((path) => join(home, path))).toEqual(
      expect.arrayContaining([target.hookPath, target.scriptPath, target.streamDir ?? ""]),
    );
    expect(listAll(work)).toEqual([]);
    expect(written).toEqual([settings]);
    expect([setup.done(), setup.doneAt(), setup.setupError]).toEqual([true, 1000, null]);
  });
  it("writes no hook without a scope", async () => {
    const setup = flow();
    await setup.saveSetup({ ...DEFAULT_SETTINGS }, null);
    expect(listAll(home)).toEqual([]);
    expect(listAll(work)).toEqual([]);
    expect(setup.done()).toBe(true);
  });
  it("installs nothing when the scope already records, and keeps the first doneAt", async () => {
    const install = vi.fn(async () => ({ ok: true as const }));
    const setup = flow({ install, scope: () => "both" });
    await setup.saveSetup({ ...DEFAULT_SETTINGS }, "workspace");
    clock = 9000;
    await setup.saveSetup({ ...DEFAULT_SETTINGS, shorts: "manual" }, "global");
    expect(install).not.toHaveBeenCalled();
    expect(globalState.get(SETUP_DONE_AT_KEY)).toBe(1000);
    expect(written).toHaveLength(2);
  });
  it("keeps setup open with the message when the install fails", async () => {
    workspace.isTrusted = false;
    const setup = flow();
    await setup.saveSetup({ ...DEFAULT_SETTINGS }, "global");
    expect(setup.setupError).toContain("Restricted Mode");
    expect(globalState.get(SETUP_DONE_KEY)).toBeUndefined();
    expect(listAll(home)).toEqual([]);
  });
  it("knows which recording scopes cover a choice", () => {
    expect(records("both", "global")).toBe(true);
    expect(records("global", "workspace")).toBe(false);
    expect(records("off", "global")).toBe(false);
  });
});
describe("SetupFlow.checkNarrator", () => {
  it("lists no models while signed out", async () => {
    const listModels = vi.fn(async () => ["auto"]);
    const setup = flow({ listModels });
    await setup.checkNarrator();
    expect(setup.narrator).toEqual({ cli: "signed-out", version: "2.27.0", models: [], lm: { state: "none", models: [] } });
    expect(listModels).not.toHaveBeenCalled();
    expect(changes).toBe(2);
  });
  it("lists the models when signed in, and shares a check already running", async () => {
    const detect = vi.fn(async (): Promise<CliStatus> => ({ cli: "ready", version: "2.27.0", path: "/bin/kiro-cli" }));
    const setup = flow({ detect });
    const first = setup.checkNarrator();
    expect(setup.narrator.cli).toBe("checking");
    await Promise.all([first, setup.checkNarrator()]);
    expect(detect).toHaveBeenCalledTimes(1);
    expect(setup.narrator).toMatchObject({ cli: "ready", version: "2.27.0", models: ["auto", "claude-sonnet-4.5"] });
  });
  it("lists the IDE language models next to the CLI check", async () => {
    const models = [{ id: "copilot-gpt-4o", label: "copilot GPT-4o" }];
    const checkLm = vi.fn(async () => ({ state: "available" as const, models }));
    const setup = flow({ checkLm });
    const running = setup.checkNarrator();
    expect(setup.narrator.lm).toEqual({ state: "checking", models: [] });
    await running;
    expect(checkLm).toHaveBeenCalledTimes(1);
    expect(setup.narrator.lm).toEqual({ state: "available", models });
    const failing = flow({ checkLm: async () => Promise.reject(new Error("x")) });
    await failing.checkNarrator();
    expect(failing.narrator.lm).toEqual({ state: "none", models: [] });
  });
  it("never checks in Restricted Mode", async () => {
    workspace.isTrusted = false;
    const detect = vi.fn(async (): Promise<CliStatus> => ({ cli: "ready", version: null, path: "/bin/kiro-cli" }));
    const checkLm = vi.fn(async () => ({ state: "none" as const, models: [] }));
    const setup = flow({ detect, checkLm });
    await setup.checkNarrator();
    expect(detect).not.toHaveBeenCalled();
    expect(checkLm).not.toHaveBeenCalled();
    expect(setup.narrator.cli).toBe("unchecked");
    expect(setup.narrator.lm.state).toBe("unchecked");
  });
});
