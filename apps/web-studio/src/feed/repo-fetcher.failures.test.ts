// apps/web-studio/src/feed/repo-fetcher.failures.test.ts
// Repo_Fetcher failure mapping (Requirements 9.11–9.15), the tree rules (DD9),
// and the rate-limit short-circuit (DD8). A vi.fn fetchImpl serves canned
// Responses, so no test reaches the network (Requirement 13.4).
import { describe, expect, it } from "vitest";
import { API, fakeGitHub, json, kiroPaths, rateLimited, run, urls } from "./fake-github";

const LIST = `${API}/commits?per_page=10`;

describe("fetchRepoPayloads commit list failures", () => {
  it.each([
    ["404", () => json({ message: "Not Found" }, 404), { kind: "repo-not-found" }],
    ["403 with remaining 0", () => rateLimited(403), { kind: "rate-limited" }],
    ["429 with remaining 0", () => rateLimited(429), { kind: "rate-limited" }],
    ["a network failure", () => new TypeError("Failed to fetch"), { kind: "network" }],
    ["500", () => json({}, 500), { kind: "http", status: 500 }],
    [
      "403 with quota left",
      () => json({}, 403, { "X-RateLimit-Remaining": "12" }),
      { kind: "http", status: 403 },
    ],
  ] as const)("maps %s to its load error after one request", async (_, reply, error) => {
    const fetchImpl = fakeGitHub(3, kiroPaths(2), (url) => (url === LIST ? reply() : undefined));
    const outcome = await run(fetchImpl).outcome;

    expect(outcome).toEqual({ ok: false, error });
    expect(urls(fetchImpl)).toEqual([LIST]);
  });

  it("treats a non-array list body as zero commits and requests nothing else", async () => {
    const fetchImpl = fakeGitHub(0, [], (url) => (url === LIST ? json({ message: "odd" }) : undefined));
    const outcome = await run(fetchImpl).outcome;

    expect(outcome).toEqual({
      ok: true,
      payloads: { commits: [], contents: [], skippedCount: 0, issueCount: 0 },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("fetchRepoPayloads skipped items", () => {
  it("skips a failed single-commit and contents request and continues", async () => {
    const fetchImpl = fakeGitHub(3, kiroPaths(3), (url) => {
      if (url.endsWith("/commits/sha1")) return json({}, 500);
      if (url.includes("/contents/.kiro/steering/s01.md")) return new TypeError("Failed to fetch");
      return undefined;
    });
    const outcome = await run(fetchImpl).outcome;

    expect(fetchImpl).toHaveBeenCalledTimes(1 + 3 + 1 + 3);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.payloads.commits).toEqual([{ sha: "sha0" }, { sha: "sha2" }]);
    expect(outcome.payloads.contents).toHaveLength(2);
    expect(outcome.payloads.skippedCount).toBe(2);
  });

  it("builds with zero paths and one skipped item when the tree fails without a rate limit", async () => {
    const fetchImpl = fakeGitHub(2, kiroPaths(3), (url) =>
      url.includes("/git/trees/") ? json({}, 500) : undefined,
    );
    const outcome = await run(fetchImpl).outcome;

    expect(outcome).toEqual({
      ok: true,
      payloads: { commits: [{ sha: "sha0" }, { sha: "sha1" }], contents: [], skippedCount: 1, issueCount: 0 },
    });
    expect(urls(fetchImpl).some((url) => url.includes("/contents/"))).toBe(false);
  });

  it("fails the fetch as rate-limited when the tree request is rate-limited", async () => {
    const fetchImpl = fakeGitHub(2, kiroPaths(3), (url) =>
      url.includes("/git/trees/") ? rateLimited(429) : undefined,
    );
    const outcome = await run(fetchImpl).outcome;

    expect(outcome).toEqual({ ok: false, error: { kind: "rate-limited" } });
    expect(urls(fetchImpl)).toEqual([
      LIST,
      `${API}/commits/sha0`,
      `${API}/commits/sha1`,
      `${API}/git/trees/sha0?recursive=1`,
    ]);
  });
});

describe("fetchRepoPayloads rate-limit short-circuit (DD8)", () => {
  it("stops after a rate-limited commit and counts the rest and the tree as skipped", async () => {
    const fetchImpl = fakeGitHub(5, kiroPaths(3), (url) =>
      url.endsWith("/commits/sha1") ? rateLimited(403) : undefined,
    );
    const { outcome, onProgress } = run(fetchImpl);
    const result = await outcome;

    expect(urls(fetchImpl)).toEqual([LIST, `${API}/commits/sha0`, `${API}/commits/sha1`]);
    // sha1 itself, sha2..sha4 unrequested, and the unrequested tree.
    expect(result).toEqual({
      ok: true,
      payloads: { commits: [{ sha: "sha0" }], contents: [], skippedCount: 1 + 3 + 1, issueCount: 0 },
    });
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it("stops after a rate-limited contents request and counts the rest as skipped", async () => {
    const fetchImpl = fakeGitHub(1, kiroPaths(4), (url) =>
      url.includes("/contents/.kiro/steering/s01.md") ? rateLimited(429) : undefined,
    );
    const result = await run(fetchImpl).outcome;

    expect(urls(fetchImpl).filter((url) => url.includes("/contents/"))).toHaveLength(2);
    expect(fetchImpl).toHaveBeenCalledTimes(1 + 1 + 1 + 2);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payloads.contents).toEqual([
      { path: ".kiro/steering/s00.md", encoding: "base64", content: "" },
    ]);
    expect(result.payloads.skippedCount).toBe(3);
  });
});
