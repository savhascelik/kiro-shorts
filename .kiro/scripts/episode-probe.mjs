// Episode probe: records what Kiro hands a command hook, so we can design
// "one prompt = one episode" capture from facts instead of guesses.
//
// Usage (from a .kiro/hooks/*.json command action, run in the project root):
//   node .kiro/scripts/episode-probe.mjs <TriggerName>
//
// Contract with Kiro (see docs/kiro-hooks-episodes.md):
// - Never print to stdout: on exit 0, stdout is added to the agent's context.
// - Always exit 0: a non-zero exit on UserPromptSubmit blocks the user's prompt.
// - Output goes to .kiro/episodes/probe.jsonl, which is git-ignored.
import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_STRING = 2000;
const OUT_DIR = join(".kiro", "episodes");
const OUT_FILE = join(OUT_DIR, "probe.jsonl");
const SNAPSHOT_TRIGGERS = new Set(["UserPromptSubmit", "Stop"]);

function readStdin(timeoutMs) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let data = "";
    const timer = setTimeout(() => resolve(data), timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on("error", () => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function truncate(value) {
  if (typeof value === "string") {
    return value.length > MAX_STRING
      ? `${value.slice(0, MAX_STRING)}…[+${value.length - MAX_STRING} chars]`
      : value;
  }
  if (Array.isArray(value)) return value.map(truncate);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, truncate(v)]));
  }
  return value;
}

// Tree hash of the working tree (tracked + untracked, minus .gitignore'd files),
// built in a throwaway index so the user's index and HEAD are never touched.
function snapshotTree() {
  const indexFile = join(tmpdir(), `kiro-episode-probe-${process.pid}.index`);
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  const opts = { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000 };
  try {
    execFileSync("git", ["add", "-A", "."], opts);
    return execFileSync("git", ["write-tree"], opts).trim();
  } catch (error) {
    return `error: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`;
  } finally {
    rmSync(indexFile, { force: true });
  }
}

async function main() {
  const trigger = process.argv[2] ?? "unknown";
  const raw = await readStdin(3000);
  let stdin = raw;
  try {
    stdin = raw ? JSON.parse(raw) : null;
  } catch {
    // keep raw text when it is not JSON
  }
  const record = {
    recordedAt: new Date().toISOString(),
    trigger,
    cwd: process.cwd(),
    userPromptEnv: process.env.USER_PROMPT ?? null,
    // Names only: values of other variables may hold secrets.
    envNames: Object.keys(process.env)
      .filter((name) => /KIRO|HOOK|PROMPT|SESSION|TOOL|FILE/i.test(name))
      .sort(),
    stdin: truncate(stdin),
    tree: SNAPSHOT_TRIGGERS.has(trigger) ? snapshotTree() : undefined,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  appendFileSync(OUT_FILE, `${JSON.stringify(record)}\n`, "utf8");
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
