/**
 * Repo_Fetcher: downloads the commit, tree, and contents payloads for one
 * Public_Repo_URL within the Fetch_Budget (design D2, Requirement 9.4).
 *
 * Requests go out one at a time through `getJson`, the only fetch caller
 * (Requirement 11.4), so progress numbers stay exact (Requirement 9.8).
 * Payload bodies are returned unmapped except the tree, which is mapped here
 * with `mapTreePayload` because it decides which contents paths to request.
 *
 * Failure handling:
 * - Commit list: rate limit, 404, network, other HTTP status, in that order
 *   (Requirements 9.12–9.15).
 * - A failed single-commit or contents request is skipped (Requirement 9.11).
 * - After a rate-limited commit or contents response, every remaining item
 *   (commits, the tree, contents) is counted as skipped and not requested (DD8).
 * - A rate-limited tree fails the fetch (Requirement 9.13); any other tree
 *   failure is one skipped item with zero paths (DD9).
 * - An abort at any point returns `{ ok: false, aborted: true }` (Requirement 9.9).
 */
import { commitPath, commitsPath, contentsPath, mapTreePayload, treePath } from "@kiro-shorts/core-parser";
import { getJson } from "./github-client";
import type { RepoTarget } from "./repo-target";
import type { LoadError } from "./types";

export type { RepoTarget } from "./repo-target";

/** Fetch_Budget: at most 10 commits per fetch (D2). */
export const MAX_FETCH_COMMITS = 10;
/** Fetch_Budget: at most 25 Kiro_Files per fetch (D2). */
export const MAX_FETCH_KIRO_FILES = 25;

/** Raw payloads collected by one fetch. */
export interface RepoPayloads {
  /** Single-commit bodies that returned 2xx, newest first. */
  commits: unknown[];
  /** Contents bodies that returned 2xx. */
  contents: unknown[];
  /** Failed or short-circuited requests (DD8, DD9). */
  skippedCount: number;
  /** `mapTreePayload` issues (for example `tree-truncated`). */
  issueCount: number;
}

/** Progress announced before each single-commit or contents request. */
export type FetchProgress =
  | { phase: "commit"; n: number; total: number }
  | { phase: "kiro-file"; n: number; total: number };

/** Result of `fetchRepoPayloads`. */
export type FetchOutcome =
  | { ok: true; payloads: RepoPayloads }
  | {
      ok: false;
      error: Extract<LoadError, { kind: "repo-not-found" | "rate-limited" | "network" | "http" }>;
    }
  | { ok: false; aborted: true };

export interface FetchRepoOptions {
  signal: AbortSignal;
  onProgress: (progress: FetchProgress) => void;
  fetchImpl?: typeof fetch;
}

const ABORTED: FetchOutcome = { ok: false, aborted: true };

/** Outcome of one item loop (commits or contents). */
type ItemsResult =
  | { aborted: true }
  | { aborted: false; bodies: unknown[]; skipped: number; rateLimited: boolean };

/** Appends `per_page=<n>` with `&` when the path already has a query, else `?`. */
function withPerPage(path: string, perPage: number): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}per_page=${perPage}`;
}

/** The first `MAX_FETCH_COMMITS` list entries whose `sha` is a string. */
function listedShas(body: unknown): string[] {
  if (!Array.isArray(body)) return [];
  const shas: string[] = [];
  for (const entry of body) {
    if (shas.length >= MAX_FETCH_COMMITS) break;
    if (typeof entry !== "object" || entry === null) continue;
    const sha = (entry as { sha?: unknown }).sha;
    if (typeof sha === "string") shas.push(sha);
  }
  return shas;
}

/**
 * Requests each path in order, announcing progress first. A non-ok result is
 * skipped; a rate-limited one also skips every remaining path unrequested (DD8).
 */
async function fetchItems(
  paths: readonly string[],
  phase: FetchProgress["phase"],
  options: FetchRepoOptions,
): Promise<ItemsResult> {
  const bodies: unknown[] = [];
  let skipped = 0;
  for (let index = 0; index < paths.length; index += 1) {
    if (options.signal.aborted) return { aborted: true };
    options.onProgress({ phase, n: index + 1, total: paths.length });
    const result = await getJson(paths[index]!, options.signal, options.fetchImpl);
    if (result.kind === "aborted") return { aborted: true };
    if (result.kind === "ok") {
      bodies.push(result.body);
      continue;
    }
    skipped += 1;
    if (result.kind === "http" && result.rateLimited) {
      skipped += paths.length - index - 1;
      return { aborted: false, bodies, skipped, rateLimited: true };
    }
  }
  return { aborted: false, bodies, skipped, rateLimited: false };
}

/**
 * Downloads up to 10 commits and up to 25 Kiro_Files for `target`
 * (worst case 1 + 10 + 1 + 25 = 37 requests). Never rejects for request failures.
 */
export async function fetchRepoPayloads(
  target: RepoTarget,
  options: FetchRepoOptions,
): Promise<FetchOutcome> {
  const { owner, repo, ref } = target;
  const { signal, fetchImpl } = options;
  if (signal.aborted) return ABORTED;

  // Step 1: commit list.
  const list = await getJson(
    withPerPage(commitsPath(owner, repo, ref), MAX_FETCH_COMMITS),
    signal,
    fetchImpl,
  );
  if (list.kind === "aborted") return ABORTED;
  if (list.kind === "http") {
    if (list.rateLimited) return { ok: false, error: { kind: "rate-limited" } };
    if (list.status === 404) return { ok: false, error: { kind: "repo-not-found" } };
    return { ok: false, error: { kind: "http", status: list.status } };
  }
  if (list.kind === "network") return { ok: false, error: { kind: "network" } };

  // Steps 2–3: single commits.
  const shas = listedShas(list.body);
  const commits = await fetchItems(
    shas.map((sha) => commitPath(owner, repo, sha)),
    "commit",
    options,
  );
  if (commits.aborted) return ABORTED;

  const payloads: RepoPayloads = {
    commits: commits.bodies,
    contents: [],
    skippedCount: commits.skipped,
    issueCount: 0,
  };
  const newest = shas[0];
  if (newest === undefined) return signal.aborted ? ABORTED : { ok: true, payloads };
  if (commits.rateLimited) {
    // DD8: the tree is a remaining item; no paths are known, so it is the only one.
    payloads.skippedCount += 1;
    return signal.aborted ? ABORTED : { ok: true, payloads };
  }

  // Step 4: recursive tree of the newest listed commit.
  if (signal.aborted) return ABORTED;
  const tree = await getJson(treePath(owner, repo, newest), signal, fetchImpl);
  if (tree.kind === "aborted") return ABORTED;
  if (tree.kind === "http" && tree.rateLimited) {
    return { ok: false, error: { kind: "rate-limited" } };
  }
  if (tree.kind !== "ok") {
    payloads.skippedCount += 1; // DD9
    return signal.aborted ? ABORTED : { ok: true, payloads };
  }
  const mapped = mapTreePayload(tree.body);
  payloads.issueCount = mapped.issues.length;

  // Step 5: contents of each Kiro_File path at the newest commit.
  const contents = await fetchItems(
    mapped.paths
      .slice(0, MAX_FETCH_KIRO_FILES)
      .map((path) => contentsPath(owner, repo, path, newest)),
    "kiro-file",
    options,
  );
  if (contents.aborted || signal.aborted) return ABORTED;
  payloads.contents = contents.bodies;
  payloads.skippedCount += contents.skipped;
  return { ok: true, payloads };
}
