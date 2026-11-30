// apps/web-studio/src/feed/github-client.ts
// The only module in the Studio that calls fetch (Requirement 11.4).
// Every request is an anonymous GET to the GitHub REST API origin
// (Requirement 9.2, 9.5): no credentials, no referrer, no Authorization header.

/** The single network origin the Studio talks to. */
export const GITHUB_API_ORIGIN = "https://api.github.com";

/** Outcome of one `getJson` request. */
export type GetJsonResult =
  | { kind: "ok"; body: unknown }
  | { kind: "http"; status: number; rateLimited: boolean }
  | { kind: "network" }
  | { kind: "aborted" };

const REQUIRED_PATH_PREFIX = "/repos/";

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function isRateLimited(response: Response): boolean {
  return (
    (response.status === 403 || response.status === 429) &&
    response.headers.get("X-RateLimit-Remaining") === "0"
  );
}

/**
 * GETs `GITHUB_API_ORIGIN + path` and parses the JSON body.
 * `path` must start with `/repos/`; any other path throws before a request is made.
 * The default fetch is resolved at call time so test stubs of `globalThis.fetch` apply.
 * Never rejects for request failures: they map to `http`, `network`, or `aborted`.
 */
export async function getJson(
  path: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<GetJsonResult> {
  if (!path.startsWith(REQUIRED_PATH_PREFIX)) {
    throw new Error("getJson only requests /repos/ paths");
  }
  if (signal.aborted) {
    return { kind: "aborted" };
  }

  let response: Response;
  try {
    response = await fetchImpl(GITHUB_API_ORIGIN + path, {
      method: "GET",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
      headers: { Accept: "application/vnd.github+json" },
    });
  } catch (error) {
    if (signal.aborted || isAbortError(error)) {
      return { kind: "aborted" };
    }
    return { kind: "network" };
  }

  if (!response.ok) {
    return { kind: "http", status: response.status, rateLimited: isRateLimited(response) };
  }

  try {
    const body: unknown = await response.json();
    return { kind: "ok", body };
  } catch (error) {
    if (signal.aborted || isAbortError(error)) {
      return { kind: "aborted" };
    }
    return { kind: "http", status: response.status, rateLimited: false };
  }
}
