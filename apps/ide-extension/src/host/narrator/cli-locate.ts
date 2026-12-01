// Finds the Kiro CLI binary with file-system checks only: nothing is run.
// Never returns a binary inside a workspace folder (a cloned repository could
// ship a fake one), and on Windows only an `.exe` (decision 4).
import { statSync } from "node:fs";
import { posix, win32, type PlatformPath } from "node:path";
export interface LocateInput {
  env: Readonly<Record<string, string | undefined>>;
  platform: string;
  home: string;
  /** Folders a candidate must not be inside, such as the workspace folders. */
  excludeDirs: readonly string[];
  exists(path: string): boolean;
}
/** True when `path` is an existing regular file; never throws. */
export function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
function envValue(env: LocateInput["env"], name: string, windows: boolean): string | undefined {
  if (!windows) return env[name];
  const key = Object.keys(env).find((entry) => entry.toUpperCase() === name);
  return key === undefined ? undefined : env[key];
}
function isInside(path: PlatformPath, dir: string, candidate: string, windows: boolean): boolean {
  if (!path.isAbsolute(dir)) return false;
  const rel = path.relative(windows ? dir.toLowerCase() : dir, windows ? candidate.toLowerCase() : candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
/** Candidate paths in lookup order: PATH entries, then the installer's default folders. */
function candidates(input: LocateInput, windows: boolean): string[] {
  const path = windows ? win32 : posix;
  const binary = windows ? "kiro-cli.exe" : "kiro-cli";
  const entries = (envValue(input.env, "PATH", windows) ?? "")
    .split(windows ? ";" : ":")
    .map((entry) => entry.trim().replace(/^"(.*)"$/, "$1"))
    .filter((entry) => entry !== "" && path.isAbsolute(entry));
  const found = entries.map((entry) => path.join(entry, binary));
  if (windows) {
    const local = envValue(input.env, "LOCALAPPDATA", windows);
    if (local !== undefined && path.isAbsolute(local)) found.push(path.join(local, "Kiro-Cli", binary));
  } else {
    if (path.isAbsolute(input.home)) found.push(path.join(input.home, ".local", "bin", binary));
    found.push("/usr/local/bin/kiro-cli", "/opt/homebrew/bin/kiro-cli");
  }
  return found;
}
/** Absolute path of the Kiro CLI binary, or null when none is found. */
export function locateKiroCli(input: LocateInput): string | null {
  const windows = input.platform === "win32";
  const path = windows ? win32 : posix;
  for (const candidate of candidates(input, windows)) {
    if (windows && !candidate.toLowerCase().endsWith(".exe")) continue;
    if (input.excludeDirs.some((dir) => isInside(path, dir, candidate, windows))) continue;
    if (input.exists(candidate)) return candidate;
  }
  return null;
}
