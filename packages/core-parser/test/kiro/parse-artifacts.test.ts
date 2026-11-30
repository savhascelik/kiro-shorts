import { describe, it, expect } from "vitest";
import { parseKiroArtifacts } from "../../src/kiro";
import type { KiroFile } from "../../src/kiro";

const file = (path: string, content: string): KiroFile => ({ path, content });
const hookJson = (value: unknown): string => JSON.stringify(value, null, 2);

// A trimmed, real-ish excerpt in the shape of this repository's own spec files.
const REQUIREMENTS_MD = `# Requirements Document

## Introduction

The core-parser engine turns repositories into reels.

## Requirements

### Requirement 14: Spec Artifact Parsing

**User Story:** As a Kiro user, I want my spec requirements, design, and tasks parsed
into structured data, so that a spec-to-code reel can show the path from requirement to code.

#### Acceptance Criteria

1. WHEN the Kiro_Artifact_Parser receives a File_Map, THE Kiro_Artifact_Parser SHALL group spec files.
2. WHEN a requirements file is parsed, THE Kiro_Artifact_Parser SHALL extract each heading
   with its optional title.
3. WHEN a design file is parsed, THE Kiro_Artifact_Parser SHALL extract section titles.

### Requirement 15

#### Acceptance Criteria

1. THE parser SHALL summarize steering files.

\`\`\`md
### Requirement 99: Inside a fence
\`\`\`
`;

const DESIGN_MD = `# Design Document

## Overview

Pure functions only.

## Correctness Properties

### Property 11: Kiro parsing is input-order independent

*For any* File_Map and any permutation of it, parsing yields deeply equal results.

**Validates: Requirements 17.1, 17.2**

### Property 12: Summary length

Summaries never exceed 280 code units.

**Validates: Requirements 15.8**

## Testing Strategy

\`\`\`
### Property 99: Inside a fence
\`\`\`
`;

const TASKS_MD = `# Implementation Plan

- [x] 1. Set up the workspace
  - _Requirements: 1.1, 1.2_
- [-] 2. Implement the parser
  - [ ] 2.1 Parse requirements
    - _Requirements: 14.2_
  - [ ]* 2.2 Write property test for ordering
    - _Requirements: 17.1, 17.2_
  - [~] 2.3 Unknown checkbox state
    - _Requirements: 99.9_
- [ ] 3 Checkpoint
`;

describe("parseKiroArtifacts: spec grouping (Requirements 14.1, 14.5)", () => {
  it("groups spec files by name, sorts by name, and omits a missing part without an issue", () => {
    const result = parseKiroArtifacts([
      file(".kiro/specs/zeta/tasks.md", "# Zeta tasks\n"),
      file(".kiro/specs/alpha/design.md", "# Alpha design\n"),
      file(".kiro/specs/zeta/requirements.md", "# Zeta requirements\n"),
      file(".kiro/specs/alpha/requirements.md", "# Alpha requirements\n"),
      file(".kiro/specs/alpha/tasks.md", "# Alpha tasks\n"),
    ]);

    expect(result.specs.map((s) => s.name)).toEqual(["alpha", "zeta"]);
    const [alpha, zeta] = result.specs;
    expect(alpha?.requirements?.title).toBe("Alpha requirements");
    expect(alpha?.design?.title).toBe("Alpha design");
    expect(alpha?.tasks?.title).toBe("Alpha tasks");
    expect(zeta?.requirements?.title).toBe("Zeta requirements");
    expect(zeta?.tasks?.title).toBe("Zeta tasks");
    expect(zeta !== undefined && "design" in zeta).toBe(false);
    expect(result.issues).toEqual([]);
    expect(result.exclusions).toEqual([]);
  });

  it("returns a spec with only one part when the other two files are missing", () => {
    const result = parseKiroArtifacts([file(".kiro/specs/solo/design.md", "# Solo\n")]);
    expect(result.specs).toEqual([
      { name: "solo", design: { title: "Solo", sections: [], properties: [] } },
    ]);
    expect(result.issues).toEqual([]);
  });
});

describe("parseKiroArtifacts: spec content (Requirements 14.2, 14.3, 14.4, 14.6)", () => {
  it("extracts requirements with titles, user stories, and N.<position> criterion IDs", () => {
    const result = parseKiroArtifacts([file(".kiro/specs/core/requirements.md", REQUIREMENTS_MD)]);
    const doc = result.specs[0]?.requirements;

    expect(doc?.title).toBe("Requirements Document");
    expect(doc?.items).toEqual([
      {
        id: "14",
        title: "Spec Artifact Parsing",
        userStory:
          "As a Kiro user, I want my spec requirements, design, and tasks parsed into structured data, so that a spec-to-code reel can show the path from requirement to code.",
        criteria: [
          {
            id: "14.1",
            text: "WHEN the Kiro_Artifact_Parser receives a File_Map, THE Kiro_Artifact_Parser SHALL group spec files.",
          },
          {
            id: "14.2",
            text: "WHEN a requirements file is parsed, THE Kiro_Artifact_Parser SHALL extract each heading with its optional title.",
          },
          {
            id: "14.3",
            text: "WHEN a design file is parsed, THE Kiro_Artifact_Parser SHALL extract section titles.",
          },
        ],
      },
      {
        id: "15",
        title: "",
        userStory: "",
        criteria: [{ id: "15.1", text: "THE parser SHALL summarize steering files." }],
      },
    ]);
  });

  it("numbers criterion IDs by position, not by the list number in the source", () => {
    const text = "### Requirement 3: Gaps\n\n#### Acceptance Criteria\n\n5. First.\n9. Second.\n";
    const result = parseKiroArtifacts([file(".kiro/specs/gaps/requirements.md", text)]);
    expect(result.specs[0]?.requirements?.items[0]?.criteria).toEqual([
      { id: "3.1", text: "First." },
      { id: "3.2", text: "Second." },
    ]);
  });

  it("extracts design sections and properties with statements and validated requirement IDs", () => {
    const result = parseKiroArtifacts([file(".kiro/specs/core/design.md", DESIGN_MD)]);
    expect(result.specs[0]?.design).toEqual({
      title: "Design Document",
      sections: ["Overview", "Correctness Properties", "Testing Strategy"],
      properties: [
        {
          id: "11",
          title: "Kiro parsing is input-order independent",
          statement: "*For any* File_Map and any permutation of it, parsing yields deeply equal results.",
          validates: ["17.1", "17.2"],
        },
        {
          id: "12",
          title: "Summary length",
          statement: "Summaries never exceed 280 code units.",
          validates: ["15.8"],
        },
      ],
    });
  });

  it("extracts [ ], [x], and [-] tasks with completion, optional flag, level, and requirement IDs", () => {
    const result = parseKiroArtifacts([file(".kiro/specs/core/tasks.md", TASKS_MD)]);
    expect(result.specs[0]?.tasks).toEqual({
      title: "Implementation Plan",
      items: [
        {
          id: "1",
          title: "Set up the workspace",
          completed: true,
          optional: false,
          level: 0,
          requirements: ["1.1", "1.2"],
        },
        {
          id: "2",
          title: "Implement the parser",
          completed: false,
          optional: false,
          level: 0,
          requirements: [],
        },
        {
          id: "2.1",
          title: "Parse requirements",
          completed: false,
          optional: false,
          level: 1,
          requirements: ["14.2"],
        },
        {
          id: "2.2",
          title: "Write property test for ordering",
          completed: false,
          optional: true,
          level: 1,
          requirements: ["17.1", "17.2"],
        },
        {
          id: "3",
          title: "Checkpoint",
          completed: false,
          optional: false,
          level: 0,
          requirements: [],
        },
      ],
    });
  });

  it("returns empty lists and the first # heading, or an empty title, for unrecognized structure", () => {
    const result = parseKiroArtifacts([
      file(".kiro/specs/plain/requirements.md", "# Just notes\n\nNothing structured here.\n"),
      file(".kiro/specs/plain/design.md", "Some prose without headings.\n"),
      file(".kiro/specs/plain/tasks.md", ""),
    ]);
    expect(result.specs).toEqual([
      {
        name: "plain",
        requirements: { title: "Just notes", items: [] },
        design: { title: "", sections: [], properties: [] },
        tasks: { title: "", items: [] },
      },
    ]);
    expect(result.issues).toEqual([]);
  });

  it("parses CRLF content the same as LF content (Requirement 17.4)", () => {
    const lf = parseKiroArtifacts([file(".kiro/specs/core/tasks.md", TASKS_MD)]);
    const crlf = parseKiroArtifacts([
      file(".kiro/specs/core/tasks.md", TASKS_MD.replace(/\n/g, "\r\n")),
    ]);
    expect(crlf).toStrictEqual(lf);
  });
});

describe("parseKiroArtifacts: steering (Requirements 15.1–15.4, 15.6–15.9)", () => {
  it("uses known inclusion modes as-is and defaults a missing inclusion to always", () => {
    const result = parseKiroArtifacts([
      file(".kiro/steering/manual.md", "---\ninclusion: manual\n---\n# Manual\n"),
      file(".kiro/steering/auto.md", "---\ninclusion: auto\n---\n# Auto\n"),
      file(
        ".kiro/steering/ts.md",
        '---\ninclusion: fileMatch\nfileMatchPattern: "src/**/*.ts"\n---\n# TS\n',
      ),
      file(".kiro/steering/always.md", "---\ninclusion: always\n---\n# Always\n"),
      file(".kiro/steering/none.md", "# No front matter\n"),
    ]);

    expect(result.steering.map((s) => [s.path, s.inclusion])).toEqual([
      [".kiro/steering/always.md", "always"],
      [".kiro/steering/auto.md", "auto"],
      [".kiro/steering/manual.md", "manual"],
      [".kiro/steering/none.md", "always"],
      [".kiro/steering/ts.md", "fileMatch"],
    ]);
    expect(result.steering.find((s) => s.path.endsWith("ts.md"))?.fileMatchPattern).toBe(
      "src/**/*.ts",
    );
    expect(result.issues).toEqual([]);
  });

  it("sets an unknown inclusion to unknown and returns an unknown-inclusion issue", () => {
    const result = parseKiroArtifacts([
      file(".kiro/steering/odd.md", "---\ninclusion: sometimes\n---\n# Odd\n"),
    ]);
    expect(result.steering).toHaveLength(1);
    expect(result.steering[0]?.inclusion).toBe("unknown");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      code: "unknown-inclusion",
      path: ".kiro/steering/odd.md",
    });
    expect(result.exclusions).toEqual([]);
  });

  it("derives the title from the first # heading, or the basename, and the summary from the first plain paragraph", () => {
    const result = parseKiroArtifacts([
      file(
        ".kiro/steering/product.md",
        "---\ninclusion: always\n---\n## Sub first\n\n- a list item\n- another\n\n| a | b |\n\n```\ncode block\n```\n\n# Product\n\nKiroShorts turns repos\ninto reels.\n\nSecond paragraph.\n",
      ),
      file(".kiro/steering/tech.md", "Use TypeScript everywhere.\n"),
    ]);

    expect(result.steering).toEqual([
      {
        path: ".kiro/steering/product.md",
        frontMatter: { inclusion: "always" },
        title: "Product",
        summary: "KiroShorts turns repos into reels.",
        inclusion: "always",
      },
      {
        path: ".kiro/steering/tech.md",
        frontMatter: {},
        title: "tech",
        summary: "Use TypeScript everywhere.",
        inclusion: "always",
      },
    ]);
  });

  it("truncates summaries over 280 code units to 279 plus an ellipsis without splitting a surrogate pair", () => {
    const long = "a".repeat(300);
    const exact = "b".repeat(280);
    const emoji = `${"c".repeat(278)}\u{1F600}${"d".repeat(10)}`;
    const result = parseKiroArtifacts([
      file(".kiro/steering/1-long.md", `${long}\n`),
      file(".kiro/steering/2-exact.md", `${exact}\n`),
      file(".kiro/steering/3-emoji.md", `${emoji}\n`),
    ]);
    const [longRec, exactRec, emojiRec] = result.steering;

    expect(longRec?.summary).toBe(`${"a".repeat(279)}\u2026`);
    expect(longRec?.summary).toHaveLength(280);
    expect(exactRec?.summary).toBe(exact);
    // The 279th code unit is a high surrogate, so it is dropped with its pair.
    expect(emojiRec?.summary).toBe(`${"c".repeat(278)}\u2026`);
  });

  it("excludes a steering file with invalid front matter and returns the issue and an exclusion", () => {
    const result = parseKiroArtifacts([
      file(".kiro/steering/broken.md", "---\ninclusion: always\ninclusion: manual\n---\n# Broken\n"),
      file(".kiro/steering/ok.md", "# Ok\n"),
    ]);
    expect(result.steering.map((s) => s.path)).toEqual([".kiro/steering/ok.md"]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      code: "invalid-front-matter",
      path: ".kiro/steering/broken.md",
    });
    expect(typeof result.issues[0]?.line).toBe("number");
    expect(result.exclusions).toEqual([
      { segmentKind: "kiro-file", path: ".kiro/steering/broken.md", reason: "invalid-front-matter" },
    ]);
  });
});

describe("parseKiroArtifacts: agents (Requirements 15.5, 15.6, 15.9)", () => {
  it("resolves the agent name from front matter, falling back to the basename when absent or blank", () => {
    const result = parseKiroArtifacts([
      file(".kiro/agents/writer.md", "# Writer\n\nWrites docs.\n"),
      file(".kiro/agents/reviewer.md", "---\nname: Code Reviewer\n---\n# Reviewer\n\nReviews code.\n"),
      file(".kiro/agents/blank.md", '---\nname: "  "\n---\nNo heading here.\n'),
    ]);

    expect(result.agents).toEqual([
      {
        path: ".kiro/agents/blank.md",
        frontMatter: { name: "  " },
        name: "blank",
        title: "blank",
        summary: "No heading here.",
      },
      {
        path: ".kiro/agents/reviewer.md",
        frontMatter: { name: "Code Reviewer" },
        name: "Code Reviewer",
        title: "Reviewer",
        summary: "Reviews code.",
      },
      {
        path: ".kiro/agents/writer.md",
        frontMatter: {},
        name: "writer",
        title: "Writer",
        summary: "Writes docs.",
      },
    ]);
    expect(result.issues).toEqual([]);
  });

  it("excludes an agent file with unclosed front matter", () => {
    const result = parseKiroArtifacts([file(".kiro/agents/bad.md", "---\nname: Bad\n# Bad\n")]);
    expect(result.agents).toEqual([]);
    expect(result.issues.map((i) => [i.code, i.path])).toEqual([
      ["invalid-front-matter", ".kiro/agents/bad.md"],
    ]);
    expect(result.exclusions).toEqual([
      { segmentKind: "kiro-file", path: ".kiro/agents/bad.md", reason: "invalid-front-matter" },
    ]);
  });
});

describe("parseKiroArtifacts: hooks (Requirements 16.1–16.5)", () => {
  it("returns one record per valid entry with matcher, command or prompt, and knownTrigger", () => {
    const result = parseKiroArtifacts([
      file(
        ".kiro/hooks/lint.json",
        hookJson({
          version: "v1",
          hooks: [
            {
              name: "lint on save",
              trigger: "PostFileSave",
              matcher: "\\.ts$",
              action: { type: "command", command: "pnpm lint", prompt: "ignored" },
            },
            { name: "nudge", trigger: "BeforeLunch", action: { type: "agent", prompt: "Take a break" } },
            { name: "bare", trigger: "Stop", action: { type: "command" } },
          ],
        }),
      ),
    ]);

    expect(result.hooks).toEqual([
      {
        path: ".kiro/hooks/lint.json",
        entryIndex: 0,
        name: "lint on save",
        trigger: "PostFileSave",
        matcher: "\\.ts$",
        actionType: "command",
        command: "pnpm lint",
        knownTrigger: true,
      },
      {
        path: ".kiro/hooks/lint.json",
        entryIndex: 1,
        name: "nudge",
        trigger: "BeforeLunch",
        actionType: "agent",
        prompt: "Take a break",
        knownTrigger: false,
      },
      {
        path: ".kiro/hooks/lint.json",
        entryIndex: 2,
        name: "bare",
        trigger: "Stop",
        actionType: "command",
        knownTrigger: true,
      },
    ]);
    expect(result.issues).toEqual([]);
  });

  it("skips invalid entries with an invalid-hook-entry issue naming the entry index", () => {
    const result = parseKiroArtifacts([
      file(
        ".kiro/hooks/mixed.json",
        hookJson({
          hooks: [
            { trigger: "Stop", action: { type: "command" } },
            { name: "ok", trigger: "SessionStart", action: { type: "agent", prompt: "hi" } },
            { name: "no-trigger", action: { type: "command" } },
            { name: "bad-type", trigger: "Stop", action: { type: "shell" } },
            { name: "no-action", trigger: "Stop" },
            42,
          ],
        }),
      ),
    ]);

    expect(result.hooks.map((h) => [h.entryIndex, h.name])).toEqual([[1, "ok"]]);
    expect(result.issues.map((i) => i.code)).toEqual(Array(5).fill("invalid-hook-entry"));
    for (const index of [0, 2, 3, 4, 5]) {
      expect(result.issues.some((i) => i.message.includes(`entry ${index} `))).toBe(true);
    }
    expect(result.issues.every((i) => i.path === ".kiro/hooks/mixed.json")).toBe(true);
    expect(result.exclusions).toEqual([]);
  });

  it("excludes hook files that are not JSON or lack a hooks array", () => {
    const result = parseKiroArtifacts([
      file(".kiro/hooks/not-json.json", "{ not json"),
      file(".kiro/hooks/no-array.json", hookJson({ version: "v1", hooks: {} })),
      file(".kiro/hooks/good.json", hookJson({ hooks: [{ name: "g", trigger: "Stop", action: { type: "command" } }] })),
    ]);

    expect(result.hooks.map((h) => h.path)).toEqual([".kiro/hooks/good.json"]);
    expect(result.issues.map((i) => [i.code, i.path])).toEqual([
      ["invalid-hook-file", ".kiro/hooks/no-array.json"],
      ["invalid-hook-file", ".kiro/hooks/not-json.json"],
    ]);
    expect(result.exclusions).toEqual([
      { segmentKind: "kiro-file", path: ".kiro/hooks/no-array.json", reason: "invalid-hook-file" },
      { segmentKind: "kiro-file", path: ".kiro/hooks/not-json.json", reason: "invalid-hook-file" },
    ]);
  });

  it("sorts hook records by path and then entry index", () => {
    const entry = (name: string) => ({ name, trigger: "Stop", action: { type: "command" } });
    const result = parseKiroArtifacts([
      file(".kiro/hooks/b.json", hookJson({ hooks: [entry("b0"), entry("b1")] })),
      file(".kiro/hooks/a.json", hookJson({ hooks: [entry("a0"), entry("a1")] })),
    ]);
    expect(result.hooks.map((h) => h.name)).toEqual(["a0", "a1", "b0", "b1"]);
  });
});

describe("parseKiroArtifacts: File_Map handling (Requirements 17.2, 17.3, 17.4)", () => {
  it("keeps one copy of a duplicate path and returns a duplicate-path issue per dropped copy", () => {
    const content = "---\ninclusion: manual\n---\n# Tech\n";
    const result = parseKiroArtifacts([
      file(".kiro/steering/tech.md", content),
      file("./.kiro/steering/tech.md", content),
      file(".kiro\\steering\\tech.md", content.replace(/\n/g, "\r\n")),
    ]);

    expect(result.steering).toHaveLength(1);
    expect(result.steering[0]).toMatchObject({ path: ".kiro/steering/tech.md", inclusion: "manual" });
    expect(result.issues.map((i) => [i.code, i.path])).toEqual([
      ["duplicate-path", ".kiro/steering/tech.md"],
      ["duplicate-path", ".kiro/steering/tech.md"],
    ]);
  });

  it("keeps the same copy of differing duplicates regardless of input order", () => {
    // Documented rule: duplicates are put in (path, content) order and the
    // first is kept, so the result does not depend on input order (17.1).
    const first = file(".kiro/agents/dup.md", "---\nname: Alpha\n---\n");
    const second = file(".kiro/agents/dup.md", "---\nname: Beta\n---\n");
    const ab = parseKiroArtifacts([first, second]);
    const ba = parseKiroArtifacts([second, first]);

    expect(ab.agents.map((a) => a.name)).toEqual(["Alpha"]);
    expect(ba).toStrictEqual(ab);
    expect(ab.issues.map((i) => i.code)).toEqual(["duplicate-path"]);
  });

  it("ignores paths that match no artifact pattern without an issue", () => {
    const result = parseKiroArtifacts([
      file("README.md", "# Readme\n"),
      file("src/index.ts", "export {};\n"),
      file(".kiro/specs/alpha/notes.md", "# Notes\n"),
      file(".kiro/specs/alpha/nested/requirements.md", "# Nested\n"),
      file(".kiro/specs/alpha/Requirements.md", "# Wrong case\n"),
      file(".kiro/steering/nested/deep.md", "# Deep\n"),
      file(".kiro/steering/notes.txt", "notes\n"),
      file(".kiro/agents/sub/agent.md", "# Sub agent\n"),
      file(".kiro/hooks/sub/hook.json", "{ not json"),
      file(".kiro/hooks/readme.md", "# Hooks\n"),
      file(".KIRO/steering/upper.md", "# Upper\n"),
    ]);

    expect(result).toStrictEqual({
      specs: [],
      steering: [],
      agents: [],
      hooks: [],
      issues: [],
      exclusions: [],
    });
  });

  it("sorts issues across files by path", () => {
    const result = parseKiroArtifacts([
      file(".kiro/steering/z.md", "---\ninclusion: nope\n---\n"),
      file(".kiro/hooks/a.json", "nope"),
      file(".kiro/agents/m.md", "---\nbroken line\n---\n"),
    ]);
    expect(result.issues.map((i) => [i.path, i.code])).toEqual([
      [".kiro/agents/m.md", "invalid-front-matter"],
      [".kiro/hooks/a.json", "invalid-hook-file"],
      [".kiro/steering/z.md", "unknown-inclusion"],
    ]);
  });
});
