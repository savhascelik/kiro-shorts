import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { globalTarget, workspaceTarget } from "../src/hooks/install-target";
import { recordingScope } from "../src/host/recording-state";

let base: string;
let home: string;
let first: string;
let second: string;

function touch(path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "{}\n");
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "ks-state-"));
  home = join(base, "home");
  first = join(base, "a");
  second = join(base, "b");
  for (const dir of [home, first, second]) mkdirSync(dir);
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("recordingScope", () => {
  it("is off without hook files", () => {
    expect(recordingScope([first, second], home)).toBe("off");
    expect(recordingScope([], home)).toBe("off");
  });

  it("reads the workspace hook of any folder and the global hook", () => {
    touch(workspaceTarget(second).hookPath);
    expect(recordingScope([first, second], home)).toBe("workspace");
    expect(recordingScope([first], home)).toBe("off");
    touch(globalTarget(home).hookPath);
    expect(recordingScope([first, second], home)).toBe("both");
    expect(recordingScope([first], home)).toBe("global");
  });
});
