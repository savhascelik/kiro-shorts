/**
 * Public GitHub repository URL validation (Requirement 18).
 *
 * The URL is split by hand into scheme, authority, path, query, and fragment
 * instead of using the `URL` global. `URL` normalizes input differently
 * across runtimes (backslashes, tabs/newlines, IDNA host mapping, percent
 * decoding, default-port elision), which would make acceptance depend on the
 * host. Explicit string work keeps the result identical everywhere.
 *
 * Rules are checked in the fixed order of Requirement 18.13 and only the
 * first failing rule is reported:
 *   too-long → unsupported-scheme → credentials-not-allowed →
 *   unsupported-host → invalid-repo-path
 *
 * Decisions:
 * - The length cap (Requirement 18.12) applies to the trimmed input, since
 *   Requirement 18.1 trims before any validation. Length is in UTF-16 code
 *   units (`string.length`).
 * - Owner and repo must be the first two path segments; an empty segment
 *   before them (`https://github.com//a/b`) is `invalid-repo-path`. Empty
 *   segments after the repo are dropped from `extraPath`.
 * - Reserved owner names (Requirement 18.11) are matched case-insensitively,
 *   because GitHub routes `/Orgs/...` the same as `/orgs/...`.
 * - The `.git` suffix (Requirement 18.3) is matched case-sensitively and
 *   stripped once. Consequently a repo name that itself ends in `.git` does
 *   not round-trip; GitHub does not allow such names either.
 * - Error messages never echo the input, so pasted credentials are not
 *   copied into the error value.
 * - The function never throws; a non-string value at runtime is reported
 *   as `unsupported-scheme`.
 */

/** Error codes in first-error order (Requirement 18.13). */
export type RepoUrlErrorCode =
  | "too-long"
  | "unsupported-scheme"
  | "credentials-not-allowed"
  | "unsupported-host"
  | "invalid-repo-path";

/** Result of `parsePublicRepoUrl`. */
export type RepoUrlResult =
  | { ok: true; owner: string; repo: string; canonicalUrl: string; extraPath: string }
  | { ok: false; error: { code: RepoUrlErrorCode; message: string } };

/** Maximum accepted length of the trimmed input (Requirement 18.12). */
const MAX_URL_LENGTH = 2048;

const ACCEPTED_HOSTS: readonly string[] = ["github.com", "www.github.com"];

/** Owners that are GitHub site routes, not accounts (Requirement 18.11). */
const RESERVED_OWNERS: readonly string[] = [
  "orgs",
  "settings",
  "marketplace",
  "explore",
  "topics",
  "features",
  "login",
  "about",
  "sponsors",
  "apps",
];

/** Owner: 1–39 of `[A-Za-z0-9-]`, no leading/trailing `-`, no `--` (Requirement 18.7). */
const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

/** Repo: 1–100 of `[A-Za-z0-9._-]` (Requirement 18.7); `.`/`..` rejected separately. */
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/** RFC 3986 scheme followed by `:`. */
const SCHEME_PATTERN = /^([A-Za-z][A-Za-z0-9+.-]*):/;

function fail(code: RepoUrlErrorCode, message: string): RepoUrlResult {
  return { ok: false, error: { code, message } };
}

function isValidOwner(owner: string): boolean {
  return OWNER_PATTERN.test(owner) && !owner.includes("--");
}

function isValidRepo(repo: string): boolean {
  return REPO_PATTERN.test(repo) && repo !== "." && repo !== "..";
}

/** Index of the first of `chars` in `s` at or after `from`, or `s.length`. */
function indexOfAny(s: string, chars: string, from: number): number {
  for (let i = from; i < s.length; i++) {
    if (chars.includes(s.charAt(i))) return i;
  }
  return s.length;
}

/**
 * Validates a pasted public GitHub repository URL (Requirement 18).
 *
 * Accepts `https://github.com/<owner>/<repo>[.git][/extra...][?query][#fragment]`
 * (also `www.github.com`, scheme and host case-insensitive) and returns the
 * owner, repo, `https://github.com/<owner>/<repo>` canonical URL, and any
 * extra path segments. Never throws.
 */
export function parsePublicRepoUrl(input: string): RepoUrlResult {
  if (typeof input !== "string") {
    return fail("unsupported-scheme", "The URL must be a string starting with https://.");
  }

  // Requirement 18.1, 18.12
  const s = input.trim();
  if (s.length > MAX_URL_LENGTH) {
    return fail("too-long", `The URL is longer than ${MAX_URL_LENGTH} characters.`);
  }

  // Requirement 18.8: scheme must be present and equal to https.
  const schemeMatch = SCHEME_PATTERN.exec(s);
  const scheme = schemeMatch?.[1];
  if (scheme === undefined || scheme.toLowerCase() !== "https") {
    return fail("unsupported-scheme", "Only https:// GitHub URLs are supported.");
  }
  const afterScheme = scheme.length + 1;

  // Authority runs from after `//` to the first `/`, `?`, or `#`. Without
  // `//` there is no authority, which fails the host check below.
  let authority = "";
  let rest = afterScheme;
  if (s.startsWith("//", afterScheme)) {
    const authStart = afterScheme + 2;
    rest = indexOfAny(s, "/?#", authStart);
    authority = s.slice(authStart, rest);
  }

  // Requirement 18.10: no userinfo before the host.
  if (authority.includes("@")) {
    return fail("credentials-not-allowed", "URLs with a username or password are not allowed.");
  }

  // Requirement 18.9: exact host match, and no explicit port (even empty).
  const host = authority.toLowerCase();
  if (host.includes(":")) {
    return fail("unsupported-host", "URLs with an explicit port are not supported.");
  }
  if (!ACCEPTED_HOSTS.includes(host)) {
    return fail("unsupported-host", "Only github.com repository URLs are supported.");
  }

  // Requirement 18.4: drop query and fragment.
  const pathEnd = indexOfAny(s, "?#", rest);
  const path = s.slice(rest, pathEnd);
  // `path` is empty or starts with `/`; drop the leading empty segment.
  const segments = path.split("/").slice(1);

  const owner = segments[0] ?? "";
  let repo = segments[1] ?? "";

  // Requirement 18.3: strip one `.git` suffix before validating.
  if (repo.endsWith(".git")) repo = repo.slice(0, -4);

  // Requirement 18.7, 18.11 (percent-encoding fails the character sets).
  if (!isValidOwner(owner) || RESERVED_OWNERS.includes(owner.toLowerCase())) {
    return fail("invalid-repo-path", "The URL must name a valid GitHub owner.");
  }
  if (!isValidRepo(repo)) {
    return fail("invalid-repo-path", "The URL must name a valid GitHub repository.");
  }

  // Requirement 18.5, 18.6
  const extra = segments.slice(2).filter((seg) => seg !== "");
  const extraPath = extra.length === 0 ? "" : `/${extra.join("/")}`;

  // Requirement 18.2
  return {
    ok: true,
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
    extraPath,
  };
}
