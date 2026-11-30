// Uses a temp workspace and a temp fake home dir: never the real ~/.kiro.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installRecording, isInstalled, removeRecording } from "../src/hooks/install-recording";
import { globalTarget, workspaceTarget } from "../src/hooks/install-target";
let base: string;
let folder: string;
let home: string;
let recorder: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "ks-install-"));
  folder = join(base, "work space");
  home = join(base, "home");
  mkdirSync(folder);
  mkdirSync(home);
  recorder = join(base, "recorder.mjs");
  writeFileSync(recorder, "// recorder\r\nprocess.exit(0);\n");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));
describe("install targets", () => {
  it("uses the exact paths for each scope", () => {
    expect(workspaceTarget(folder)).toEqual({
      scope: "workspace",
      hookPath: join(folder, ".kiro", "hooks", "kiro-shorts-episodes.json"),
      scriptPath: join(folder, ".kiro", "scripts", "kiro-shorts-recorder.mjs"),
    });
    expect(globalTarget(home)).toEqual({
      scope: "global",
      hookPath: join(home, ".kiro", "hooks", "kiro-shorts-episodes.json"),
      scriptPath: join(home, ".kiro", "kiro-shorts", "recorder.mjs"),
      streamDir: join(home, ".kiro", "kiro-shorts", "stream"),
    });
  });
});
describe("installRecording", () => {
  it("installs workspace hooks next to other hook files and removes only ours", () => {
    const other = join(folder, ".kiro", "hooks", "other.json");
    mkdirSync(join(folder, ".kiro", "hooks"), { recursive: true });
    writeFileSync(other, '{"version":"v1","hooks":[]}\n');
    const target = workspaceTarget(folder);
    expect(isInstalled(target)).toBe(false);
    installRecording(target, recorder, folder);
    expect(isInstalled(target)).toBe(true);
    expect(readFileSync(target.scriptPath)).toEqual(readFileSync(recorder));
    const text = readFileSync(target.hookPath, "utf8");
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).toContain('\n  "version": "v1"');
    const hooks = (JSON.parse(text) as { hooks: { action: { command: string } }[] }).hooks;
    expect(hooks[0]?.action.command).toBe("node .kiro/scripts/kiro-shorts-recorder.mjs UserPromptSubmit");
    expect(readFileSync(join(folder, ".kiro", "episodes", ".gitignore"), "utf8")).toBe("*\n");
    expect(readFileSync(other, "utf8")).toBe('{"version":"v1","hooks":[]}\n');
    removeRecording(target);
    expect(existsSync(target.hookPath)).toBe(false);
    expect(existsSync(target.scriptPath)).toBe(false);
    expect(existsSync(other)).toBe(true);
    expect(existsSync(join(folder, ".kiro", "episodes", ".gitignore"))).toBe(true);
  });
  it("installs global hooks under the fake home with absolute commands", () => {
    const target = globalTarget(home);
    installRecording(target, recorder);
    expect(readFileSync(target.scriptPath)).toEqual(readFileSync(recorder));
    const hooks = (JSON.parse(readFileSync(target.hookPath, "utf8")) as { hooks: { action: { command: string } }[] })
      .hooks;
    const scriptPath = target.scriptPath.replace(/\\/g, "/");
    expect(hooks.at(-1)?.action.command).toBe(`node "${scriptPath}" Stop --scope global`);
    expect(existsSync(join(home, ".kiro", "episodes"))).toBe(false);
    const streamDir = join(home, ".kiro", "kiro-shorts", "stream");
    expect(existsSync(streamDir)).toBe(true);
    const descriptions = (JSON.parse(readFileSync(target.hookPath, "utf8")) as { hooks: { description: string }[] })
      .hooks;
    expect(descriptions[0]?.description).toContain("~/.kiro/kiro-shorts/stream/");
    removeRecording(target);
    expect(isInstalled(target)).toBe(false);
    expect(existsSync(target.scriptPath)).toBe(false);
    expect(existsSync(streamDir)).toBe(true);
  });
  it("does not create a stream folder for workspace scope", () => {
    installRecording(workspaceTarget(folder), recorder, folder);
    expect(existsSync(join(home, ".kiro"))).toBe(false);
    const hooks = (JSON.parse(readFileSync(workspaceTarget(folder).hookPath, "utf8")) as {
      hooks: { description: string }[];
    }).hooks;
    expect(hooks[0]?.description).not.toContain("stream");
  });
});
