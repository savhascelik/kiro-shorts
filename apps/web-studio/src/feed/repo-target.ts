// apps/web-studio/src/feed/repo-target.ts
// Turns the URL field text into a RepoTarget for the Repo_Fetcher.
// URL validation is owned by core-parser's parsePublicRepoUrl; this module only
// derives the optional ref from the `/tree/<ref>` extra path (design D3).
import { parsePublicRepoUrl } from "@kiro-shorts/core-parser";
import type { RepoUrlErrorCode } from "@kiro-shorts/core-parser";

/** Repository coordinates the Repo_Fetcher requests. `ref` is unset for the default branch. */
export interface RepoTarget {
  owner: string;
  repo: string;
  ref?: string;
}

/** Result of `toRepoTarget`. Error codes pass through from `parsePublicRepoUrl` unchanged. */
export type RepoTargetResult =
  | { ok: true; target: RepoTarget }
  | { ok: false; code: RepoUrlErrorCode };

const TREE_PREFIX = "/tree/";

/**
 * Parses a pasted Public_Repo_URL. The ref is everything after `/tree/` when
 * the extra path starts with `/tree/` and the rest is non-empty (D3);
 * any other extra path leaves the ref undefined.
 */
export function toRepoTarget(input: string): RepoTargetResult {
  const parsed = parsePublicRepoUrl(input.trim());
  if (!parsed.ok) {
    return { ok: false, code: parsed.error.code };
  }
  const { owner, repo, extraPath } = parsed;
  if (extraPath.startsWith(TREE_PREFIX)) {
    const ref = extraPath.slice(TREE_PREFIX.length);
    if (ref !== "") {
      return { ok: true, target: { owner, repo, ref } };
    }
  }
  return { ok: true, target: { owner, repo } };
}
