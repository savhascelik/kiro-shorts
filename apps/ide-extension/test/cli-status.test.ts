import { describe, expect, it } from "vitest";
import type { CliResult, CliRunner } from "../src/host/narrator/cli-run";
import { detectCli } from "../src/host/narrator/cli-status";
const ok = (stdout: string): CliResult => ({ code: 0, stdout, stderr: "", timedOut: false, failed: false });
/** A fake CLI answering by first argument; records every call. */
function fakeCli(answers: Record<string, CliResult>): { calls: string[][]; makeRunner: (path: string) => CliRunner } {
  const calls: string[][] = [];
  return {
    calls,
    makeRunner: () => async (args) => {
      calls.push([...args]);
      return answers[args[0] ?? ""] ?? { code: 1, stdout: "", stderr: "unknown", timedOut: false, failed: false };
    },
  };
}
const PATH = "C:\\Users\\dev\\AppData\\Local\\Kiro-Cli\\kiro-cli.exe";
const locate = (): string => PATH;
describe("detectCli", () => {
  it("reports missing without running anything when no binary is found", async () => {
    const cli = fakeCli({});
    expect(await detectCli(() => null, cli.makeRunner, {})).toEqual({ cli: "missing", version: null, path: null });
    expect(cli.calls).toEqual([]);
  });
  it('reports signed-out for {"account":null} and never lists models or chats', async () => {
    const cli = fakeCli({ "--version": ok("kiro-cli 1.21.0\n"), whoami: ok('{"account":null}\n') });
    expect(await detectCli(locate, cli.makeRunner, {})).toEqual({ cli: "signed-out", version: "kiro-cli 1.21.0", path: PATH });
    expect(cli.calls).toEqual([["--version"], ["whoami", "--format", "json"]]);
  });
  it("reports ready for an account object", async () => {
    const cli = fakeCli({ "--version": ok("kiro-cli 1.21.0"), whoami: ok('{"account":{"email":"dev@example.com","type":"builder-id"}}') });
    expect(await detectCli(locate, cli.makeRunner, {})).toMatchObject({ cli: "ready", path: PATH });
  });
  it("reports ready for the Kiro CLI 2.27 whoami shape with top-level identity fields", async () => {
    const cli = fakeCli({
      "--version": ok("kiro-cli-chat 2.27.0"),
      whoami: ok('{"accountType":"SocialGoogle","provider":"Google","email":"dev@example.com"}\n'),
    });
    expect((await detectCli(locate, cli.makeRunner, {})).cli).toBe("ready");
    const empty = fakeCli({ "--version": ok("kiro-cli-chat 2.27.0"), whoami: ok('{"accountType":"","email":""}') });
    expect((await detectCli(locate, empty.makeRunner, {})).cli).toBe("signed-out");
  });
  it("reports ready for a non-empty KIRO_API_KEY without whoami", async () => {
    const cli = fakeCli({ "--version": ok("kiro-cli 1.21.0") });
    expect((await detectCli(locate, cli.makeRunner, { KIRO_API_KEY: "x" })).cli).toBe("ready");
    expect(cli.calls).toEqual([["--version"]]);
    const blank = fakeCli({ "--version": ok("kiro-cli 1.21.0"), whoami: ok('{"account":null}') });
    expect((await detectCli(locate, blank.makeRunner, { KIRO_API_KEY: "  " })).cli).toBe("signed-out");
  });
  it("treats a login prompt, a timeout or unreadable output as signed-out", async () => {
    const answers: CliResult[] = [
      ok("Opening the auth portal in your browser..."),
      { code: null, stdout: "", stderr: "", timedOut: true, failed: false },
      { code: 0, stdout: "", stderr: "Waiting for device code confirmation", timedOut: false, failed: false },
      ok("not json"),
    ];
    for (const whoami of answers) {
      const cli = fakeCli({ "--version": ok("kiro-cli 1.21.0"), whoami });
      expect((await detectCli(locate, cli.makeRunner, {})).cli).toBe("signed-out");
    }
  });
  it("reports missing when the binary cannot start", async () => {
    const cli = fakeCli({ "--version": { code: null, stdout: "", stderr: "", timedOut: false, failed: true } });
    expect(await detectCli(locate, cli.makeRunner, {})).toEqual({ cli: "missing", version: null, path: null });
  });
});
