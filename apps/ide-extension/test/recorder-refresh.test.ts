// refreshRecorders with a temp workspace and a temp home: never the real ~/.kiro.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget, workspaceTarget } from "../src/hooks/install-target";
import { RECORDER_OFFER_KEY, refreshRecorders } from "../src/host/recorder-refresh";
import type { RecordingContext } from "../src/host/recording-commands";
import { dialogAnswers, resetStub, shownMessages } from "./vscode-stub";

class FakeMemento {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  async update(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
  }
}

const BUNDLED = "// recorder v0.1.0\n";
const OLD = "// recorder v0.0.1\n";
let base: string;
let folder: string;
let bundled: string;
let globalState: FakeMemento;
let rc: RecordingContext;

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const read = (path: string): string => readFileSync(path, "utf8");
const globalScript = (): string => globalTarget(rc.homeDir).scriptPath;

beforeEach(() => {
  resetStub();
  base = mkdtempSync(join(tmpdir(), "ks-refresh-"));
  folder = join(base, "work");
  bundled = join(base, "extension", "dist", "recorder", "recorder.mjs");
  write(bundled, BUNDLED);
  mkdirSync(folder);
  globalState = new FakeMemento();
  const context = { globalState };
  rc = { context: context as unknown as ExtensionContext, homeDir: join(base, "home") };
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("refreshRecorders", () => {
  it("re-copies a differing workspace copy without asking", async () => {
    const script = workspaceTarget(folder).scriptPath;
    write(script, OLD);
    await refreshRecorders(rc, [folder], bundled, "0.1.0");
    expect(read(script)).toBe(BUNDLED);
    expect(shownMessages).toEqual([]);
  });

  it("does nothing when no copy is installed or the copies match", async () => {
    await refreshRecorders(rc, [folder], bundled, "0.1.0");
    write(globalScript(), BUNDLED);
    await refreshRecorders(rc, [folder], bundled, "0.1.0");
    expect(shownMessages).toEqual([]);
    expect(globalState.values.size).toBe(0);
  });

  it("offers a differing global copy and copies it only on Update", async () => {
    write(globalScript(), OLD);
    dialogAnswers.info.push("Update");
    await refreshRecorders(rc, [], bundled, "0.1.0");
    expect(shownMessages).toHaveLength(1);
    expect(read(globalScript())).toBe(BUNDLED);
  });

  it("writes nothing on Later and asks again only for another version", async () => {
    write(globalScript(), OLD);
    dialogAnswers.info.push("Later");
    await refreshRecorders(rc, [], bundled, "0.1.0");
    expect(read(globalScript())).toBe(OLD);
    expect(globalState.get(RECORDER_OFFER_KEY)).toBe("0.1.0");
    await refreshRecorders(rc, [], bundled, "0.1.0");
    expect(shownMessages).toHaveLength(1);
    await refreshRecorders(rc, [], bundled, "0.1.1");
    expect(shownMessages).toHaveLength(2);
    expect(read(globalScript())).toBe(OLD);
  });
});
