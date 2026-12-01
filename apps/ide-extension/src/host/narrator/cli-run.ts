// Runs the Kiro CLI binary once: no shell, no window, prompt on stdin,
// capped output and a hard timeout. The returned promise never rejects.
import { spawn } from "node:child_process";
/** Most bytes kept of stdout and of stderr each. */
export const MAX_OUTPUT_BYTES = 1024 * 1024;
/** After a timeout kill, how long to wait for the process to close. */
const KILL_GRACE_MS = 2000;
export interface CliResult {
  /** Exit code, or null when the process was killed or never started. */
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  /** The process could not be started or failed to run. */
  failed: boolean;
}
export interface CliRunOptions {
  stdin?: string;
  timeoutMs: number;
  cwd: string;
}
export type CliRunner = (args: readonly string[], opts: CliRunOptions) => Promise<CliResult>;
class Capped {
  private readonly chunks: Buffer[] = [];
  private size = 0;
  add(chunk: Buffer): void {
    if (this.size >= MAX_OUTPUT_BYTES) return;
    const part = chunk.subarray(0, MAX_OUTPUT_BYTES - this.size);
    this.chunks.push(part);
    this.size += part.length;
  }
  text(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}
/**
 * A runner for the binary at `path`. Every run gets `env` plus `NO_COLOR=1`
 * and `KIRO_SHORTS_NARRATOR=1`, so the recorder hooks ignore the run.
 */
export function createCliRunner(path: string, env: Readonly<Record<string, string | undefined>>): CliRunner {
  return (args, opts) =>
    new Promise<CliResult>((resolve) => {
      const stdout = new Capped();
      const stderr = new Capped();
      let settled = false;
      let timedOut = false;
      let failed = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (code: number | null): void => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        resolve({ code, stdout: stdout.text(), stderr: stderr.text(), timedOut, failed });
      };
      let child: ReturnType<typeof spawn>;
      try {
        child = spawn(path, [...args], {
          cwd: opts.cwd,
          env: { ...env, NO_COLOR: "1", KIRO_SHORTS_NARRATOR: "1" },
          shell: false,
          windowsHide: true,
          stdio: ["pipe", "pipe", "pipe"],
        });
      } catch {
        failed = true;
        finish(null);
        return;
      }
      child.stdout?.on("data", (chunk: Buffer) => stdout.add(chunk));
      child.stderr?.on("data", (chunk: Buffer) => stderr.add(chunk));
      child.on("error", () => {
        failed = true;
        finish(null);
      });
      child.on("close", (code) => finish(timedOut ? null : code));
      timer = setTimeout(() => {
        timedOut = true;
        child.kill();
        timer = setTimeout(() => finish(null), KILL_GRACE_MS);
      }, opts.timeoutMs);
      const input = child.stdin;
      if (input !== null) {
        input.on("error", () => undefined);
        if (opts.stdin !== undefined) input.write(opts.stdin);
        input.end();
      }
    });
}
