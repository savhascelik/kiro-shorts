// Checks that `node` on PATH can run the recorder before any hook is written.
// Hook commands start with bare `node`; if it is missing or too old, the hook
// exits non-zero and Kiro blocks the user's prompt.
import { execFile } from "node:child_process";
/** The recorder bundle targets Node 20. */
export const MIN_NODE_MAJOR = 20;
const NODE_CHECK_TIMEOUT_MS = 5_000;
export type NodeCheck = { ok: true; version: string } | { ok: false; reason: string };
/** Evaluates the output of `node --version`, for example `v20.19.0`. */
export function evaluateNodeVersion(output: string): NodeCheck {
  const version = output.trim();
  const match = /^v(\d+)\.\d+\.\d+/.exec(version);
  if (match === null) return { ok: false, reason: `"node --version" printed "${version}"` };
  if (Number(match[1]) < MIN_NODE_MAJOR) return { ok: false, reason: `found Node.js ${version}` };
  return { ok: true, version };
}
/** Runs `node --version` from PATH; never rejects. */
export function checkNode(): Promise<NodeCheck> {
  return new Promise((resolve) => {
    execFile("node", ["--version"], { timeout: NODE_CHECK_TIMEOUT_MS, windowsHide: true }, (error, stdout) => {
      if (error !== null) resolve({ ok: false, reason: `could not run "node --version" (${error.message})` });
      else resolve(evaluateNodeVersion(String(stdout)));
    });
  });
}
