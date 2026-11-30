// apps/web-studio/src/feed/load-github.test.ts
// GitHub Feed_Loader: mapped payload fixtures → `github` Current_Feed, with
// skipped commits and Kiro_Files counted (Requirements 9.7, 9.11, 13.2).
import { describe, expect, it } from "vitest";
import { mapTreePayload, validateReelFeed } from "@kiro-shorts/core-parser";
import { buildGithubFeed } from "./load-github";
import type { RepoPayloads, RepoTarget } from "./repo-fetcher";

const TARGET: RepoTarget = { owner: "octo", repo: "demo" };

const STEERING = `---
inclusion: always
---

# Demo style

- Keep components small.
- Use named exports.
`;

/** A `GET /repos/{owner}/{repo}/commits/{sha}` body with one patched file. */
function commitPayload(sha: string, parent: string, message: string, patch: string) {
  return {
    sha,
    parents: [{ sha: parent }],
    commit: {
      author: { name: "Dev One", email: "dev@example.com", date: "2026-01-02T03:04:05Z" },
      message,
    },
    files: [{ filename: "src/todo-store.ts", status: "modified", patch }],
  };
}

const COMMIT_NEW = commitPayload(
  "b".repeat(40),
  "a".repeat(40),
  "Add todo filtering",
  [
    "@@ -1,3 +1,6 @@",
    " export function listTodos(todos: Todo[]): Todo[] {",
    "-  return todos;",
    "+  return todos.filter((todo) => !todo.archived);",
    "+}",
    "+export function countOpen(todos: Todo[]): number {",
    "+  return todos.filter((todo) => !todo.done).length;",
    " }",
  ].join("\n"),
);

const COMMIT_OLD = commitPayload(
  "a".repeat(40),
  "9".repeat(40),
  "Create todo store",
  [
    "@@ -0,0 +1,3 @@",
    "+export function listTodos(todos: Todo[]): Todo[] {",
    "+  return todos;",
    "+}",
  ].join("\n"),
);

/** The recursive tree body; the fetcher maps it to pick contents paths. */
const TREE = {
  sha: "b".repeat(40),
  truncated: false,
  tree: [
    { path: "src/todo-store.ts", type: "blob" },
    { path: ".kiro/steering", type: "tree" },
    { path: ".kiro/steering/demo-style.md", type: "blob" },
  ],
};

/** A `GET /repos/{owner}/{repo}/contents/{path}` body with base64 content. */
function contentsPayload(path: string, text: string) {
  return { type: "file", path, encoding: "base64", content: btoa(text) };
}

/** Builds payloads the way the fetcher would: contents for every tree path. */
function payloadsFor(commits: unknown[], extraContents: unknown[] = []): RepoPayloads {
  const tree = mapTreePayload(TREE);
  return {
    commits,
    contents: [...tree.paths.map((path) => contentsPayload(path, STEERING)), ...extraContents],
    skippedCount: 0,
    issueCount: tree.issues.length,
  };
}

describe("buildGithubFeed", () => {
  it("builds a github feed with the github:owner/repo source description", () => {
    const feed = buildGithubFeed(TARGET, payloadsFor([COMMIT_NEW, COMMIT_OLD]));

    expect(feed.source).toBe("github");
    expect(feed.manifest.source).toBe("github:octo/demo");
    expect(feed.skippedCount).toBe(0);
    expect(feed.issueCount).toBe(0);
    expect(feed.exclusions).toEqual([]);
    expect(validateReelFeed(feed.manifest)).toMatchObject({ ok: true });

    const kinds = feed.manifest.reels.map((reel) => reel.kind);
    expect(kinds).toContain("commit-magic-move");
    expect(kinds).toContain("steering-brain");
  });

  it("ignores the ref in the source description", () => {
    const feed = buildGithubFeed({ ...TARGET, ref: "main" }, payloadsFor([COMMIT_NEW]));
    expect(feed.manifest.source).toBe("github:octo/demo");
  });

  it("skips and counts a bad commit payload and an excluded contents payload", () => {
    const badCommit = { sha: "c".repeat(40), parents: [], files: [] }; // no `commit` field
    const excluded = { type: "file", path: ".kiro/steering/huge.md", encoding: "none", content: "" };
    const base = payloadsFor([COMMIT_NEW, badCommit], [excluded]);
    const feed = buildGithubFeed(TARGET, { ...base, skippedCount: 1, issueCount: 1 });

    // The fetcher's 1 skipped request + 1 bad commit + 1 excluded file.
    expect(feed.skippedCount).toBe(3);
    // The fetcher's 1 tree issue + at least one `invalid-github-payload` issue.
    expect(feed.issueCount).toBeGreaterThan(1);
    expect(feed.exclusions).toContainEqual({
      segmentKind: "kiro-file",
      path: ".kiro/steering/huge.md",
      reason: "invalid-encoding",
    });

    // The good commit and the good Kiro_File still become reels.
    const kinds = feed.manifest.reels.map((reel) => reel.kind);
    expect(kinds).toContain("commit-magic-move");
    expect(kinds).toContain("steering-brain");
    expect(validateReelFeed(feed.manifest)).toMatchObject({ ok: true });
  });

  it("skips an undecodable base64 contents payload with an exclusion", () => {
    const broken = { type: "file", path: ".kiro/steering/broken.md", encoding: "base64", content: "@@@" };
    const feed = buildGithubFeed(TARGET, payloadsFor([COMMIT_NEW], [broken]));

    expect(feed.skippedCount).toBe(1);
    expect(feed.exclusions).toContainEqual({
      segmentKind: "kiro-file",
      path: ".kiro/steering/broken.md",
      reason: "invalid-encoding",
    });
  });
});
