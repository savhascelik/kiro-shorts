// The key and name a stored short records for its workspace folder. The key
// is a hash, so the shared short cache holds no folder path; the same folder
// gets the same key in every window.
import { createHash } from "node:crypto";
/** sha256 hex of `path` with backslashes as slashes (lower-cased on win32), first 16 characters. */
export function folderKey(path: string, platform: NodeJS.Platform = process.platform): string {
  const slashed = path.replace(/\\/g, "/");
  const normal = platform === "win32" ? slashed.toLowerCase() : slashed;
  return createHash("sha256").update(normal, "utf8").digest("hex").slice(0, 16);
}
/** The last segment of `path`, or "" for a root. */
export function folderName(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== "");
  return segments.at(-1) ?? "";
}
