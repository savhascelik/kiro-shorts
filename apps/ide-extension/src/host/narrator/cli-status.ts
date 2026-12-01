// Whether Kiro CLI can narrate: installed, and signed in. Uses only
// `--version` and `whoami --format json`, which answer at once and never
// start a login (decision 4). The extension never runs `kiro-cli login`.
import { tmpdir } from "node:os";
import type { CliRunner } from "./cli-run";
import { extractJson } from "./storyboard-parse";
export const VERSION_TIMEOUT_MS = 5000;
export const WHOAMI_TIMEOUT_MS = 8000;
/** Output of a CLI that wants a browser or device login. */
export const LOGIN_PROMPT = /auth portal|logging in|device code/i;
const MAX_VERSION_CHARS = 80;
export interface CliStatus {
  cli: "missing" | "signed-out" | "ready";
  version: string | null;
  path: string | null;
}
function versionOf(stdout: string): string | null {
  const line = stdout.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split(/\r?\n/).find((entry) => entry.trim() !== "");
  return line === undefined ? null : line.trim().slice(0, MAX_VERSION_CHARS);
}
/** Top-level identity fields of `whoami` in Kiro CLI 2.27 (observed 2026-12-01). */
const IDENTITY_KEYS = ["accountType", "email", "provider"];
const nonEmpty = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";
function hasAccount(stdout: string): boolean {
  const value = extractJson(stdout);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if ("account" in record) {
    const account = record.account;
    if (typeof account === "string") return account.trim() !== "";
    return typeof account === "object" && account !== null;
  }
  // 2.27 prints {"accountType":"SocialGoogle","provider":"Google","email":"..."}.
  return IDENTITY_KEYS.some((key) => nonEmpty(record[key]));
}
/**
 * Status of the Kiro CLI found by `locate`. A non-empty `KIRO_API_KEY` counts
 * as signed in (the CLI's documented precedence); a login prompt or a
 * timeout counts as signed out.
 */
export async function detectCli(
  locate: () => string | null,
  makeRunner: (path: string) => CliRunner,
  env: Readonly<Record<string, string | undefined>>,
): Promise<CliStatus> {
  const path = locate();
  if (path === null) return { cli: "missing", version: null, path: null };
  const runner = makeRunner(path);
  const cwd = tmpdir();
  const version = await runner(["--version"], { timeoutMs: VERSION_TIMEOUT_MS, cwd });
  if (version.failed) return { cli: "missing", version: null, path: null };
  const status = (cli: CliStatus["cli"]): CliStatus => ({ cli, version: versionOf(version.stdout), path });
  if ((env.KIRO_API_KEY ?? "").trim() !== "") return status("ready");
  const whoami = await runner(["whoami", "--format", "json"], { timeoutMs: WHOAMI_TIMEOUT_MS, cwd });
  if (whoami.timedOut || whoami.failed || LOGIN_PROMPT.test(`${whoami.stdout}\n${whoami.stderr}`)) return status("signed-out");
  return status(hasAccount(whoami.stdout) ? "ready" : "signed-out");
}
