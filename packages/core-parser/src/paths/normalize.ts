/**
 * Path normalization (Requirement 2).
 *
 * A Normalized_Path is a path after:
 *   1. replacing every `\` with `/`,
 *   2. collapsing consecutive `/` characters into one,
 *   3. removing every leading `./`.
 *
 * Collapsing runs before prefix stripping so inputs like `.//a` reduce to `a`
 * in one pass. Stripping a `./` prefix from a string with no `//` cannot
 * create a new `//`, and the loop removes every leading `./`, so the output
 * contains no `\`, no `//`, and no leading `./`. Each step is therefore the
 * identity on its own output, which makes `normalizePath` idempotent
 * (Requirement 2.2).
 */

/** Returns the Normalized_Path of `path` (Requirement 2.1). */
export function normalizePath(path: string): string {
  let out = "";
  let prevSlash = false;
  for (let i = 0; i < path.length; i++) {
    let ch = path.charAt(i);
    if (ch === "\\") ch = "/";
    if (ch === "/") {
      if (prevSlash) continue;
      prevSlash = true;
    } else {
      prevSlash = false;
    }
    out += ch;
  }
  let start = 0;
  while (out.startsWith("./", start)) start += 2;
  return start === 0 ? out : out.slice(start);
}

/** Returns the last `/`-separated segment of a Normalized_Path. */
export function basename(normalized: string): string {
  const idx = normalized.lastIndexOf("/");
  return idx === -1 ? normalized : normalized.slice(idx + 1);
}

/**
 * Returns true when the Basename, compared case-insensitively, equals `.env`
 * or starts with `.env.` (Env_File). The input is normalized first so raw
 * Windows or `./`-prefixed paths classify the same way; normalization is
 * idempotent, so already Normalized_Paths are unaffected.
 */
export function isEnvFile(path: string): boolean {
  const name = basename(normalizePath(path)).toLowerCase();
  return name === ".env" || name.startsWith(".env.");
}
