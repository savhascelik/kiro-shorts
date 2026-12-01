import { describe, expect, it } from "vitest";
import { MAX_ASK_CHARS, MAX_DIGEST_CHARS, MAX_HUNK_LINES, buildDigest } from "../src/host/narrator/story-digest";
import { groupStories, type Story } from "../src/host/story/group-stories";
import type { StoryChanges } from "../src/host/story/story-changes";
import { CREATOR, WORKTREE } from "./fixtures/workflow-continuation";
import { CHANGES, FILES, SECRET_KEY, STATS, codeScene, runStory, sessionStory } from "./fixtures/narrator-story";
describe("buildDigest", () => {
  it("keeps secrets and absolute paths out of the ask and the steps", () => {
    const prompt = `Use ${SECRET_KEY} with API_KEY=abc123def and read e:\\hackathons\\x\\KiroShorts\\plan.md and /home/dev/repo/notes.md please.`;
    const digest = buildDigest(sessionStory(prompt), CHANGES, STATS);
    const text = JSON.stringify(digest);
    expect(text).not.toContain(SECRET_KEY);
    expect(text).not.toContain("abc123def");
    expect(text).not.toContain("hackathons");
    expect(text).not.toContain("/home/dev");
    expect(digest.ask).toContain("plan.md");
    expect(digest.ask).toContain("notes.md");
  });
  it("summarises a workflow run: ask from the root prompt, step labels, turns and tests", () => {
    const digest = buildDigest(runStory(), CHANGES, STATS);
    expect(digest.kind).toBe("workflow-run");
    expect(digest.ask).toBe("Plan the story feed and launch the build workflow.");
    expect(digest.ask).not.toContain("e:\\work");
    expect(digest.steps.length).toBeGreaterThan(0);
    expect(digest.steps.every((step) => !step.includes("e:\\work"))).toBe(true);
    expect(digest.turns).toBe(1);
    expect(digest.tests).toEqual({ passed: 5, failed: 1 });
    expect(digest.totals).toEqual(STATS);
    expect(digest.files).toEqual(FILES.map(({ path, status, added, removed }) => ({ path, status, added, removed })));
    expect(digest.hunks).toEqual([
      { path: FILES[0]?.path, language: "typescript", before: ["const a = 1;"], after: ["const a = 2;", "const b = 3;"] },
    ]);
  });
  it("takes the ask of a rootless run from the workflow brief, without tags or paths", () => {
    const [story] = groupStories([CREATOR, WORKTREE].map((item) => ({ episode: item, root: "r" })));
    const digest = buildDigest(story as Story, CHANGES, STATS);
    expect(digest.ask).toBe("Task: build the demo feature in repo.");
  });
  it("caps the ask, hunk lines and line length", () => {
    const long = Array.from({ length: 40 }, (_, i) => `line ${i} ${"y".repeat(200)}`);
    const changes: StoryChanges = { files: FILES, scenes: [codeScene("src/a.ts", long, long)] };
    const digest = buildDigest(sessionStory("word ".repeat(400)), changes, null);
    expect(digest.ask.length).toBeLessThanOrEqual(MAX_ASK_CHARS);
    expect(digest.hunks[0]?.before).toHaveLength(MAX_HUNK_LINES);
    expect(digest.hunks[0]?.after.every((line) => line.length <= 120)).toBe(true);
    expect(digest.totals).toBeNull();
  });
  it("drops hunks, then files, to stay under the size limit", () => {
    const wide = Array.from({ length: 16 }, () => "z".repeat(120));
    const manyFiles = Array.from({ length: 12 }, (_, i) => ({ status: "M" as const, path: `src/${"d".repeat(150)}${i}.ts`, line: 1, added: 1, removed: 1 }));
    const changes: StoryChanges = {
      files: manyFiles,
      scenes: [codeScene("src/a.ts", wide, wide), codeScene("src/b.ts", wide, wide), codeScene("src/c.ts", wide, wide)],
    };
    const digest = buildDigest(sessionStory("Grow the feed."), changes, STATS);
    expect(JSON.stringify(digest).length).toBeLessThanOrEqual(MAX_DIGEST_CHARS);
    expect(digest.hunks.length).toBeLessThan(3);
    expect(digest.files.length).toBe(12);
  });
});
