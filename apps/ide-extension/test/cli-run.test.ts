// The fake CLI is Node itself running a small script from a temp folder, so
// no real kiro-cli is ever started.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_OUTPUT_BYTES, createCliRunner, type CliRunner } from "../src/host/narrator/cli-run";
const FAKE_CLI = `
const mode = process.argv[2];
if (mode === "echo") {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => { input += chunk; });
  process.stdin.on("end", () => {
    process.stdout.write(JSON.stringify({ input, cwd: process.cwd(), noColor: process.env.NO_COLOR, narrator: process.env.KIRO_SHORTS_NARRATOR, extra: process.env.KS_EXTRA }));
  });
} else if (mode === "hang") {
  setTimeout(() => {}, 60000);
} else if (mode === "fail") {
  process.stderr.write("boom");
  process.exit(3);
} else if (mode === "big") {
  process.stdout.write("x".repeat(${MAX_OUTPUT_BYTES} * 2));
}
`;
let dir: string;
let script: string;
let run: CliRunner;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ks-cli-run-"));
  script = join(dir, "fake-cli.js");
  writeFileSync(script, FAKE_CLI);
  run = createCliRunner(process.execPath, { ...process.env, KS_EXTRA: "kept" });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
describe("createCliRunner", () => {
  it("writes stdin, runs in cwd and adds the narrator env", async () => {
    const result = await run([script, "echo"], { stdin: "hello narrator", timeoutMs: 10000, cwd: dir });
    expect(result).toMatchObject({ code: 0, timedOut: false, failed: false });
    const seen = JSON.parse(result.stdout) as Record<string, string>;
    expect(seen).toMatchObject({ input: "hello narrator", noColor: "1", narrator: "1", extra: "kept" });
    expect(seen.cwd?.toLowerCase()).toBe(dir.toLowerCase());
  });
  it("ends stdin at once when there is none", async () => {
    const result = await run([script, "echo"], { timeoutMs: 10000, cwd: dir });
    expect(JSON.parse(result.stdout)).toMatchObject({ input: "" });
  });
  it("kills a hung process and reports timedOut", async () => {
    const started = Date.now();
    const result = await run([script, "hang"], { timeoutMs: 300, cwd: dir });
    expect(result).toMatchObject({ code: null, timedOut: true, failed: false });
    expect(Date.now() - started).toBeLessThan(5000);
  });
  it("reports the exit code and stderr of a failing process", async () => {
    expect(await run([script, "fail"], { timeoutMs: 10000, cwd: dir })).toMatchObject({ code: 3, stderr: "boom", timedOut: false, failed: false });
  });
  it("caps stdout at 1 MiB", async () => {
    const result = await run([script, "big"], { timeoutMs: 10000, cwd: dir });
    expect(result.stdout.length).toBe(MAX_OUTPUT_BYTES);
  });
  it("resolves with failed for a binary that does not exist", async () => {
    const missing = createCliRunner(join(dir, "no-such-cli.exe"), {});
    expect(await missing(["--version"], { timeoutMs: 5000, cwd: dir })).toMatchObject({ code: null, failed: true, timedOut: false });
  });
});
