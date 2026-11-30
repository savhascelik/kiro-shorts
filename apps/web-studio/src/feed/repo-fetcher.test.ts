// apps/web-studio/src/feed/repo-fetcher.test.ts
// Repo_Fetcher request plan, Fetch_Budget, request shape, progress, and abort
// (Requirements 9.4, 9.5, 9.8, 9.9, 11.4, 13.4). A vi.fn fetchImpl serves
// canned Responses, so no test reaches the network. Failure mapping and the
// rate-limit short-circuit live in repo-fetcher.failures.test.ts.
import { describe, expect, it, vi } from "vitest";
import { fetchRepoPayloads } from "./repo-fetcher";
import { API, fakeGitHub, kiroPaths, run, urls } from "./fake-github";

describe("fetchRepoPayloads request plan", () => {
  it("requests the list, each commit, the newest tree, then each Kiro_File in order", async () => {
    const fetchImpl = fakeGitHub(2, kiroPaths(2));
    const outcome = await run(fetchImpl).outcome;

    expect(urls(fetchImpl)).toEqual([
      `${API}/commits?per_page=10`,
      `${API}/commits/sha0`,
      `${API}/commits/sha1`,
      `${API}/git/trees/sha0?recursive=1`,
      `${API}/contents/.kiro/steering/s00.md?ref=sha0`,
      `${API}/contents/.kiro/steering/s01.md?ref=sha0`,
    ]);
    expect(outcome).toEqual({
      ok: true,
      payloads: {
        commits: [{ sha: "sha0" }, { sha: "sha1" }],
        contents: [
          { path: ".kiro/steering/s00.md", encoding: "base64", content: "" },
          { path: ".kiro/steering/s01.md", encoding: "base64", content: "" },
        ],
        skippedCount: 0,
        issueCount: 0,
      },
    });
  });

  it("appends per_page with & when the list path already has a ref query", async () => {
    const fetchImpl = fakeGitHub(1, []);
    const signal = new AbortController().signal;
    await fetchRepoPayloads(
      { owner: "octo", repo: "demo", ref: "release/1.0" },
      { signal, onProgress: () => undefined, fetchImpl },
    );
    expect(urls(fetchImpl)[0]).toBe(`${API}/commits?sha=release%2F1.0&per_page=10`);
  });

  it("caps 12 listed commits at 10 and 30 tree paths at 25 (37 calls at most)", async () => {
    const fetchImpl = fakeGitHub(12, kiroPaths(30));
    const outcome = await run(fetchImpl).outcome;
    const all = urls(fetchImpl);

    expect(all.filter((url) => url.includes("/commits/"))).toHaveLength(10);
    expect(all.filter((url) => url.includes("/contents/"))).toHaveLength(25);
    expect(all).toHaveLength(37);
    expect(all.at(-1)).toBe(`${API}/contents/.kiro/steering/s24.md?ref=sha0`);
    expect(outcome.ok && outcome.payloads.commits).toHaveLength(10);
    expect(outcome.ok && outcome.payloads.contents).toHaveLength(25);
  });

  it("sends every request as an anonymous GET to https://api.github.com", async () => {
    const fetchImpl = fakeGitHub(12, kiroPaths(30));
    await run(fetchImpl).outcome;

    expect(fetchImpl).toHaveBeenCalledTimes(37);
    for (const [input, init] of fetchImpl.mock.calls) {
      expect(new URL(String(input)).origin).toBe("https://api.github.com");
      expect(init?.method).toBe("GET");
      expect(init?.credentials).toBe("omit");
      const headers = new Headers(init?.headers);
      expect(headers.get("Accept")).toBe("application/vnd.github+json");
      expect(headers.has("Authorization")).toBe(false);
    }
  });
});

describe("fetchRepoPayloads progress", () => {
  it("announces each commit and Kiro_File before its request", async () => {
    const fetchImpl = fakeGitHub(2, kiroPaths(3));
    const { outcome, onProgress } = run(fetchImpl);
    const callsAtProgress: number[] = [];
    onProgress.mockImplementation(() => callsAtProgress.push(fetchImpl.mock.calls.length));
    await outcome;

    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { phase: "commit", n: 1, total: 2 },
      { phase: "commit", n: 2, total: 2 },
      { phase: "kiro-file", n: 1, total: 3 },
      { phase: "kiro-file", n: 2, total: 3 },
      { phase: "kiro-file", n: 3, total: 3 },
    ]);
    // list = 1 call; commit n is call 1 + n; the tree is call 4; file n is call 4 + n.
    expect(callsAtProgress).toEqual([1, 2, 4, 5, 6]);
  });
});

describe("fetchRepoPayloads abort", () => {
  it("returns aborted and issues no further requests when aborted mid-fetch", async () => {
    const controller = new AbortController();
    const fetchImpl = fakeGitHub(5, kiroPaths(3), (url, init) => {
      if (!url.endsWith("/commits/sha1")) return undefined;
      // A pending request that rejects the way fetch does when its signal aborts.
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    });
    const { outcome } = run(fetchImpl, controller.signal);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    controller.abort();

    await expect(outcome).resolves.toEqual({ ok: false, aborted: true });
    expect(urls(fetchImpl)).toEqual([`${API}/commits?per_page=10`, `${API}/commits/sha0`, `${API}/commits/sha1`]);
  });

  it("issues zero requests when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = fakeGitHub(2, kiroPaths(2));
    const { outcome, onProgress } = run(fetchImpl, controller.signal);

    await expect(outcome).resolves.toEqual({ ok: false, aborted: true });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
  });
});
