import { describe, it, expect } from "vitest";
import { buildReelFeed } from "../../src/feed";
import type { BuildFeedOptions } from "../../src/feed";
import { parseRedactedArtifacts, redactCommits, redactKiroFiles } from "../../src/redact";
import { COMPOSITION_DEFAULTS, REEL_KINDS, validateReelFeed } from "../../src/schema";
import type { Reel, ReelFeedManifest, Scene } from "../../src/schema";
import type { FileDiff, Hunk, HunkLine, ParsedCommit } from "../../src/diff";
import type { KiroFile } from "../../src/kiro";

// ---------------------------------------------------------------------------
// Input builders. Everything goes through the real Redaction_Pipeline so the
// builder receives genuinely branded `Redacted<…>` values.
// ---------------------------------------------------------------------------

const ctx = (text: string): HunkLine => ({ kind: "context", text });
const add = (text: string): HunkLine => ({ kind: "add", text });
const del = (text: string): HunkLine => ({ kind: "delete", text });

function hunk(lines: HunkLine[], heading = "", oldStart = 1, newStart = 1): Hunk {
  return {
    oldStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading,
    lines,
  };
}

/** A `logic` hunk (contains `return`) with `changed` added lines. */
function logicHunk(changed: number, tag = "v"): Hunk {
  const adds = Array.from({ length: changed }, (_, i) => add(`  return ${tag}${i};`));
  return hunk([ctx("export function f() {"), ...adds, ctx("}")]);
}

function fileDiff(path: string, hunks: Hunk[]): FileDiff {
  return { oldPath: path, newPath: path, status: "modified", isBinary: false, patchUnavailable: false, hunks };
}

let shaCounter = 0;
function commit(message: string, files: FileDiff[], sha?: string): ParsedCommit {
  shaCounter++;
  return {
    sha: sha ?? shaCounter.toString(16).padStart(40, "a"),
    parentShas: [],
    authorName: "Dev Example",
    authorEmail: "dev@example.com",
    authorDate: "2024-01-01T00:00:00Z",
    message,
    files,
  };
}

const kiro = (path: string, content: string): KiroFile => ({ path, content });

function build(
  commits: ParsedCommit[],
  kiroFiles: KiroFile[] = [],
  options?: BuildFeedOptions,
  source = "test input",
): ReelFeedManifest {
  const redacted = redactCommits(commits).commits;
  const artifacts = parseRedactedArtifacts(redactKiroFiles(kiroFiles).files);
  const manifest = buildReelFeed(redacted, artifacts, source, options);
  expectValid(manifest);
  return manifest;
}

/** Every built manifest passes the Reel_Feed_Validator (Requirement 22.4). */
function expectValid(manifest: ReelFeedManifest): void {
  const result = validateReelFeed(manifest);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

const ofKind = (m: ReelFeedManifest, kind: Reel["kind"]): Reel[] =>
  m.reels.filter((r) => r.kind === kind);

const codeFrames = (before: number, after: number): number => 90 + 3 * Math.max(before, after);

const HASHED_ID = (kind: string): RegExp => new RegExp(`^${kind}-[0-9a-f]{16}$`);

// ---------------------------------------------------------------------------
// Shared Kiro fixtures.
// ---------------------------------------------------------------------------

const BETA_REQUIREMENTS = `# Beta requirements

### Requirement 1: Beta reels

#### Acceptance Criteria

1. First criterion.
2. Second criterion.
3. Third criterion.
4. Fourth criterion.

### Requirement 2: Ignored

#### Acceptance Criteria

1. Not shown.
`;

const BETA_TASKS = `# Tasks

- [x] 1. One
- [ ] 2. Two
  - [x] 2.1 Sub
`;

const STEERING_FILES: KiroFile[] = [
  kiro(".kiro/steering/product.md", "---\ninclusion: always\n---\n# Product\n\nTurns repos into reels.\n"),
  kiro(
    ".kiro/steering/ts.md",
    '---\ninclusion: fileMatch\nfileMatchPattern: "src/**/*.ts"\n---\n# TS rules\n\nUse strict mode.\n',
  ),
];
const AGENT_FILES: KiroFile[] = [kiro(".kiro/agents/reviewer.md", "# Reviewer\n\nReviews code.\n")];
const HOOK_FILES: KiroFile[] = [
  kiro(
    ".kiro/hooks/lint.json",
    JSON.stringify({
      version: "v1",
      hooks: [
        {
          name: "lint on save",
          trigger: "PostFileSave",
          matcher: "\\.ts$",
          action: { type: "command", command: "pnpm lint" },
        },
        { name: "nudge", trigger: "Stop", action: { type: "agent", prompt: "Summarize the session" } },
      ],
    }),
  ),
];

// ---------------------------------------------------------------------------

describe("buildReelFeed: manifest envelope and empty input (Requirements 21.1, 21.12)", () => {
  it("returns an empty reel list for zero commits and an empty artifact set", () => {
    const m = build([], [], undefined, "github.com/acme/demo");
    expect(m).toStrictEqual({
      schemaVersion: 1,
      mode: "deterministic",
      generator: "@kiro-shorts/core-parser",
      composition: { ...COMPOSITION_DEFAULTS },
      source: "github.com/acme/demo",
      reels: [],
    });
  });

  it("uses an empty source for a non-string source description", () => {
    const artifacts = parseRedactedArtifacts(redactKiroFiles([]).files);
    const m = buildReelFeed([], artifacts, 42 as unknown as string);
    expect(m.source).toBe("");
    expectValid(m);
  });

  it("returns no reels for commits whose only hunks are style changes", () => {
    const style = hunk([del("  return 1;"), add("return   1;")]);
    const m = build([commit("Reformat", [fileDiff("src/x.ts", [style])])]);
    expect(m.reels).toEqual([]);
  });
});

describe("buildReelFeed: commit-magic-move (Requirements 21.3, 21.9–21.11)", () => {
  it("builds one code-transition reel for a ranked non-style hunk", () => {
    const h = hunk(
      [ctx("export function answer() {"), del("  return 41;"), add("  return 42;"), ctx("}")],
      "function answer",
      10,
      10,
    );
    const m = build([commit("Add answer function\n\nLonger body.", [fileDiff("src/answer.ts", [h])])]);

    expect(m.reels).toHaveLength(1);
    const reel = m.reels[0]!;
    expect(reel.kind).toBe("commit-magic-move");
    expect(reel.id).toMatch(HASHED_ID("commit-magic-move"));
    expect(reel.title).toBe("Add answer function");
    expect(reel.scenes).toEqual([
      {
        kind: "code",
        durationInFrames: codeFrames(3, 3),
        title: "function answer",
        path: "src/answer.ts",
        language: "typescript",
        before: { code: ["export function answer() {", "  return 41;", "}"], startLine: 10 },
        after: { code: ["export function answer() {", "  return 42;", "}"], startLine: 10 },
      },
    ]);
    expect(reel.durationInFrames).toBe(codeFrames(3, 3));
  });

  it("uses language text for an extension missing from the table", () => {
    const m = build([commit("Tweak build", [fileDiff("tools/build.zzz", [hunk([add("step one")])])])]);
    expect(m.reels).toHaveLength(1);
    expect(m.reels[0]?.scenes[0]).toMatchObject({ kind: "code", path: "tools/build.zzz", language: "text" });
  });

  it("orders reels by hunk ranking (score, then commit index)", () => {
    const m = build([
      commit("Small change", [fileDiff("src/a.ts", [logicHunk(1)])]),
      commit("Big change", [fileDiff("src/b.ts", [logicHunk(5)])]),
      commit("Medium change", [fileDiff("src/c.ts", [logicHunk(3)])]),
      commit("Another small change", [fileDiff("src/d.ts", [logicHunk(1)])]),
    ]);
    expect(m.reels.map((r) => r.title)).toEqual([
      "Big change",
      "Medium change",
      "Small change",
      "Another small change",
    ]);
  });

  describe("maxCommitReels cap", () => {
    const twelve = (): ParsedCommit[] =>
      Array.from({ length: 12 }, (_, i) => commit(`Add feature ${i}`, [fileDiff(`src/f${i}.ts`, [logicHunk(1)])]));

    it.each<[string, BuildFeedOptions | undefined, number]>([
      ["absent options", undefined, 10],
      ["absent field", {}, 10],
      ["NaN", { maxCommitReels: Number.NaN }, 10],
      ["Infinity", { maxCommitReels: Infinity }, 12],
      ["3", { maxCommitReels: 3 }, 3],
      ["2.9 (floored)", { maxCommitReels: 2.9 }, 2],
      ["0", { maxCommitReels: 0 }, 0],
      ["-1", { maxCommitReels: -1 }, 0],
      ["-Infinity", { maxCommitReels: -Infinity }, 0],
      ["100 (above input size)", { maxCommitReels: 100 }, 12],
    ])("maxCommitReels %s", (_label, options, expected) => {
      const m = build(twelve(), [], options);
      const magic = ofKind(m, "commit-magic-move");
      expect(magic).toHaveLength(expected);
      // The cap keeps the top of the ranking, in ranking order.
      expect(magic.map((r) => r.title)).toEqual(
        Array.from({ length: expected }, (_, i) => `Add feature ${i}`),
      );
    });
  });
});

describe("buildReelFeed: bugfix-story (Requirements 21.2, 21.3)", () => {
  it("uses the top bugfix hunk of a commit and leaves its other hunks to commit-magic-move", () => {
    const small = hunk([ctx("export function head(xs) {"), add("  if (xs.length === 0) return undefined;"), ctx("}")]);
    const big = hunk([
      ctx("export function tail(xs) {"),
      add("  if (xs.length === 0) {"),
      add("    return [];"),
      add("  }"),
      ctx("}"),
    ]);
    const m = build([commit("fix: handle empty list\n\nDetails here.", [fileDiff("src/list.ts", [small, big])])]);

    expect(m.reels.map((r) => r.kind)).toEqual(["commit-magic-move", "bugfix-story"]);
    const [magic, bugfix] = m.reels as [Reel, Reel];

    expect(bugfix.id).toMatch(HASHED_ID("bugfix-story"));
    expect(bugfix.title).toBe("fix: handle empty list");
    expect(bugfix.scenes.map((s) => s.kind)).toEqual(["problem", "code", "result"]);
    expect(bugfix.scenes[0]).toEqual({
      kind: "problem",
      durationInFrames: 90,
      title: "The bug",
      text: "fix: handle empty list",
    });
    expect(bugfix.scenes[1]?.after?.code).toEqual(big.lines.map((l) => l.text));
    expect(bugfix.scenes[1]?.durationInFrames).toBe(codeFrames(2, 5));
    expect(bugfix.scenes[2]).toEqual({
      kind: "result",
      durationInFrames: 75,
      title: "Fixed",
      text: "+3 -0 in src/list.ts",
    });
    expect(bugfix.durationInFrames).toBe(90 + codeFrames(2, 5) + 75);

    // The second-ranked bugfix hunk is not used by the story, so it is a magic-move reel.
    expect(magic.scenes).toHaveLength(1);
    expect(magic.scenes[0]?.after?.code).toEqual(small.lines.map((l) => l.text));
  });

  it("creates one story per bugfix commit in ranking order and ignores maxCommitReels", () => {
    const m = build(
      [
        commit("fix bug one", [fileDiff("src/one.ts", [logicHunk(1)])]),
        commit("fix bug two", [fileDiff("src/two.ts", [logicHunk(3)])]),
        commit("fix bug three", [fileDiff("src/three.ts", [logicHunk(2)])]),
      ],
      [],
      { maxCommitReels: 0 },
    );
    expect(m.reels.map((r) => r.kind)).toEqual(["bugfix-story", "bugfix-story", "bugfix-story"]);
    expect(m.reels.map((r) => r.scenes[0]?.text)).toEqual(["fix bug two", "fix bug three", "fix bug one"]);
  });

  it("does not make a story for a fix commit that only touches non-code files", () => {
    const m = build([commit("fix typo", [fileDiff("README.md", [hunk([del("teh"), add("the")])])])]);
    expect(ofKind(m, "bugfix-story")).toEqual([]);
    expect(ofKind(m, "commit-magic-move")).toHaveLength(1);
  });
});

describe("buildReelFeed: spec-to-code and commit linking (Requirements 21.4, 21.5)", () => {
  const specFiles: KiroFile[] = [
    kiro(".kiro/specs/beta/requirements.md", BETA_REQUIREMENTS),
    kiro(".kiro/specs/beta/tasks.md", BETA_TASKS),
    kiro(".kiro/specs/alpha/tasks.md", "# Alpha tasks\n\n- [ ] 1. Only task\n"),
    kiro(".kiro/specs/gamma/design.md", "# Gamma design\n\n## Overview\n"),
    kiro(".kiro/specs/delta/requirements.md", "# Delta\n\n### Requirement 1: Delta thing\n"),
  ];
  const commits = (): ParsedCommit[] => [
    // Links `beta` by a case-insensitive whole word in the message.
    commit("Wire up the BETA reel", [fileDiff("src/beta.ts", [logicHunk(1)])]),
    // `betamax` is not the whole word `beta`; its higher-scoring hunk must not be picked.
    commit("betamax tweak", [fileDiff("src/betamax.ts", [logicHunk(5)])]),
    // Links `alpha` through a path under `.kiro/specs/alpha/`; the code hunk outranks the docs hunk.
    commit("Update progress", [
      fileDiff(".kiro/specs/alpha/tasks.md", [hunk([add("- [ ] 2. More")])]),
      fileDiff("src/alpha.ts", [logicHunk(2)]),
    ]),
  ];

  it("builds one reel per spec with requirements or tasks, sorted by spec name", () => {
    const m = build(commits(), specFiles);
    const specs = ofKind(m, "spec-to-code");
    expect(specs.map((r) => r.title)).toEqual(["alpha", "beta", "delta"]);
    for (const reel of specs) expect(reel.id).toMatch(HASHED_ID("spec-to-code"));
  });

  it("shows the first requirement with at most 3 criteria, task progress, and the linked code", () => {
    const beta = ofKind(build(commits(), specFiles), "spec-to-code").find((r) => r.title === "beta")!;
    expect(beta.scenes.map((s) => s.kind)).toEqual(["requirement", "task-progress", "code"]);
    expect(beta.scenes[0]).toEqual({
      kind: "requirement",
      durationInFrames: 150,
      title: "Beta reels",
      criteria: ["First criterion.", "Second criterion.", "Third criterion."],
    });
    expect(beta.scenes[1]).toEqual({
      kind: "task-progress",
      durationInFrames: 90,
      title: "Task progress",
      text: "2 of 3 tasks done",
      completedTasks: 2,
      totalTasks: 3,
    });
    expect(beta.scenes[2]?.path).toBe("src/beta.ts");
    expect(beta.durationInFrames).toBe(150 + 90 + codeFrames(2, 3));
  });

  it("links by path under .kiro/specs/<name>/ and picks the top-ranked hunk of linked commits", () => {
    const alpha = ofKind(build(commits(), specFiles), "spec-to-code").find((r) => r.title === "alpha")!;
    expect(alpha.scenes[0]).toMatchObject({ kind: "requirement", title: "alpha", criteria: [] });
    expect(alpha.scenes[1]).toMatchObject({ completedTasks: 0, totalTasks: 1 });
    expect(alpha.scenes[2]?.path).toBe("src/alpha.ts");
  });

  it("omits the code scene for a spec without linked commits", () => {
    const delta = ofKind(build(commits(), specFiles), "spec-to-code").find((r) => r.title === "delta")!;
    expect(delta.scenes.map((s) => s.kind)).toEqual(["requirement", "task-progress"]);
    expect(delta.scenes[1]).toMatchObject({ completedTasks: 0, totalTasks: 0 });
    expect(delta.durationInFrames).toBe(240);
  });

  it("builds spec reels with no commits at all", () => {
    const m = build([], specFiles);
    expect(m.reels.map((r) => [r.kind, r.title, r.scenes.length])).toEqual([
      ["spec-to-code", "alpha", 2],
      ["spec-to-code", "beta", 2],
      ["spec-to-code", "delta", 2],
    ]);
  });
});

describe("buildReelFeed: steering-brain and hook-xray (Requirements 21.6, 21.7)", () => {
  it("builds exactly one steering-brain reel with steering scenes, then agent scenes", () => {
    const m = build([], [...AGENT_FILES, ...STEERING_FILES]);
    expect(m.reels).toHaveLength(1);
    const reel = m.reels[0]!;
    expect(reel.id).toBe("steering-brain");
    expect(reel.kind).toBe("steering-brain");
    expect(reel.scenes).toEqual<Scene[]>([
      { kind: "steering", durationInFrames: 120, title: "Product", summary: "Turns repos into reels.", inclusion: "always" },
      {
        kind: "steering",
        durationInFrames: 120,
        title: "TS rules",
        summary: "Use strict mode.",
        inclusion: "fileMatch",
        fileMatchPattern: "src/**/*.ts",
      },
      { kind: "agent", durationInFrames: 120, title: "Reviewer", summary: "Reviews code." },
    ]);
    expect(reel.durationInFrames).toBe(360);
  });

  it("builds a steering-brain reel from agents alone", () => {
    const m = build([], AGENT_FILES);
    expect(m.reels.map((r) => [r.id, r.scenes.map((s) => s.kind)])).toEqual([["steering-brain", ["agent"]]]);
  });

  it("builds exactly one hook-xray reel with one scene per hook", () => {
    const m = build([], HOOK_FILES);
    expect(m.reels).toHaveLength(1);
    const reel = m.reels[0]!;
    expect(reel.id).toBe("hook-xray");
    expect(reel.scenes).toEqual<Scene[]>([
      {
        kind: "hook",
        durationInFrames: 120,
        title: "lint on save",
        trigger: "PostFileSave",
        matcher: "\\.ts$",
        actionType: "command",
        command: "pnpm lint",
      },
      {
        kind: "hook",
        durationInFrames: 120,
        title: "nudge",
        trigger: "Stop",
        actionType: "agent",
        prompt: "Summarize the session",
      },
    ]);
    expect(reel.durationInFrames).toBe(240);
  });
});

describe("buildReelFeed: full feed ordering, ids, and durations (Requirements 21.8–21.10)", () => {
  const fullCommits = (): ParsedCommit[] => [
    commit("Add parser for beta", [fileDiff("src/parser.ts", [logicHunk(4)])], "1".repeat(40)),
    commit("fix crash on empty input", [fileDiff("src/crash.ts", [logicHunk(2)])], "2".repeat(40)),
    commit("Docs update", [fileDiff("docs/guide.md", [hunk([add("New section")])])], "3".repeat(40)),
  ];
  const fullKiro = (): KiroFile[] => [
    ...HOOK_FILES,
    ...STEERING_FILES,
    ...AGENT_FILES,
    kiro(".kiro/specs/beta/requirements.md", BETA_REQUIREMENTS),
    kiro(".kiro/specs/alpha/tasks.md", "- [x] 1. Done\n"),
  ];

  it("orders reels by Reel_Kind", () => {
    const m = build(fullCommits(), fullKiro());
    expect(m.reels.map((r) => r.kind)).toEqual([
      "commit-magic-move",
      "commit-magic-move",
      "bugfix-story",
      "spec-to-code",
      "spec-to-code",
      "steering-brain",
      "hook-xray",
    ]);
    const kindIndex = m.reels.map((r) => REEL_KINDS.indexOf(r.kind));
    expect(kindIndex).toEqual([...kindIndex].sort((a, b) => a - b));
  });

  it("gives every reel a unique id and sums scene durations into the reel duration", () => {
    const m = build(fullCommits(), fullKiro());
    expect(new Set(m.reels.map((r) => r.id)).size).toBe(m.reels.length);
    for (const reel of m.reels) {
      expect(reel.scenes.length).toBeGreaterThan(0);
      let sum = 0;
      for (const scene of reel.scenes) {
        expect(Number.isInteger(scene.durationInFrames) && scene.durationInFrames > 0).toBe(true);
        sum += scene.durationInFrames;
      }
      expect(reel.durationInFrames).toBe(sum);
    }
  });

  it("is deterministic: ids and manifests depend only on the input data", () => {
    const a = build(fullCommits(), fullKiro());
    const b = build(fullCommits(), [...fullKiro()].reverse());
    expect(b).toStrictEqual(a);
  });

  it("suffixes duplicate base ids with -2, -3 in feed order", () => {
    const sha = "b".repeat(40);
    const same = (): ParsedCommit => commit("Add helper", [fileDiff("src/helper.ts", [logicHunk(1)])], sha);
    const fix = (): ParsedCommit => commit("fix helper", [fileDiff("src/fix.ts", [logicHunk(1)])], "c".repeat(40));
    const m = build([same(), same(), same(), fix(), fix()]);

    const magic = ofKind(m, "commit-magic-move").map((r) => r.id);
    expect(magic).toHaveLength(3);
    expect(magic[0]).toMatch(HASHED_ID("commit-magic-move"));
    expect(magic).toEqual([magic[0], `${magic[0]}-2`, `${magic[0]}-3`]);

    const stories = ofKind(m, "bugfix-story").map((r) => r.id);
    expect(stories).toHaveLength(2);
    expect(stories[0]).toMatch(HASHED_ID("bugfix-story"));
    expect(stories).toEqual([stories[0], `${stories[0]}-2`]);
    expect(new Set(m.reels.map((r) => r.id)).size).toBe(m.reels.length);
  });
});
