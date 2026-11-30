// A throwaway git repository in the temp folder for host tests that need real
// tree snapshots (pattern of test/tree-snapshot.test.ts).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
export function createTempRepo(prefix: string): { root: string; write(path: string, text: string): void } {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));
  const git = (...args: string[]): void => {
    execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  };
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  };
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "test");
  git("config", "core.autocrlf", "false");
  git("config", "commit.gpgsign", "false");
  return { root, write };
}
