// apps/web-studio/src/feed/fake-github.ts
// Test-only fetch double for the Repo_Fetcher tests (Requirement 13.4).
// Only *.test.ts files import this module; the Vite bundle never does.
import { vi } from "vitest";
import { fetchRepoPayloads, type FetchProgress } from "./repo-fetcher";

/** API prefix of the `octo/demo` repository every fake serves. */
export const API = "https://api.github.com/repos/octo/demo";

/** A replacement reply: a Response, a thrown Error, a pending Response, or none. */
export type Reply = Response | Error | Promise<Response> | undefined;

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** A 403 or 429 with `X-RateLimit-Remaining: 0`. */
export function rateLimited(status: 403 | 429 = 403): Response {
  return json({ message: "API rate limit exceeded" }, status, { "X-RateLimit-Remaining": "0" });
}

/** `.kiro/steering/sNN.md` paths, already in Code_Unit_Order. */
export function kiroPaths(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `.kiro/steering/s${String(i).padStart(2, "0")}.md`);
}

/**
 * A fake GitHub API: the list returns shas `sha0..`, the tree lists `paths`
 * (plus non-Kiro entries the fetcher must ignore), and every other request
 * returns a 2xx body. `override` can replace any reply by URL.
 */
export function fakeGitHub(
  commits: number,
  paths: string[],
  override: (url: string, init?: RequestInit) => Reply = () => undefined,
) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const reply = override(url, init);
    if (reply instanceof Error) throw reply;
    if (reply !== undefined) return reply;
    if (url.includes("/commits?")) {
      return json(Array.from({ length: commits }, (_, i) => ({ sha: `sha${i}` })));
    }
    if (url.includes("/commits/")) return json({ sha: url.slice(url.lastIndexOf("/") + 1) });
    if (url.includes("/git/trees/")) {
      const tree = [
        { path: "src/index.ts", type: "blob" },
        { path: ".kiro/steering", type: "tree" },
        ...paths.map((path) => ({ path, type: "blob" })),
      ];
      return json({ tree, truncated: false });
    }
    const path = decodeURIComponent(url.slice(url.indexOf("/contents/") + 10).split("?")[0]!);
    return json({ path, encoding: "base64", content: "" });
  });
}

/** Every requested URL, in call order. */
export function urls(fetchImpl: ReturnType<typeof fakeGitHub>): string[] {
  return fetchImpl.mock.calls.map(([input]) => String(input));
}

/** Starts a fetch of `octo/demo` on the default branch with a progress spy. */
export function run(fetchImpl: typeof fetch, signal = new AbortController().signal) {
  const onProgress = vi.fn<(progress: FetchProgress) => void>();
  const outcome = fetchRepoPayloads({ owner: "octo", repo: "demo" }, { signal, onProgress, fetchImpl });
  return { outcome, onProgress };
}
