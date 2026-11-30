import { describe, expect, it } from "vitest";
import { scoreHunks } from "../../src/diff";
import type { ScoreInput } from "../../src/diff";
import type { FileDiff, Hunk, HunkLine } from "../../src/diff/types";

function add(text: string): HunkLine {
  return { kind: "add", text };
}
function del(text: string): HunkLine {
  return { kind: "delete", text };
}
function ctx(text: string): HunkLine {
  return { kind: "context", text };
}

function makeHunk(lines: HunkLine[]): Hunk {
  return { oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, heading: "", lines };
}

function makeFileDiff(newPath: string): FileDiff {
  return {
    oldPath: newPath,
    newPath,
    status: "modified",
    isBinary: false,
    patchUnavailable: false,
    hunks: [],
  };
}

interface InputOptions {
  path?: string;
  message?: string;
  lines?: readonly HunkLine[];
  commitIndex?: number;
  hunkIndex?: number;
}

/** Plain changed line with no logic tokens, commit words, or style twin. */
const PLAIN = [add("const total = 1;")];

function makeInput(options: InputOptions = {}): ScoreInput {
  return {
    commitIndex: options.commitIndex ?? 0,
    commitMessageFirstLine: options.message ?? "update values",
    fileDiff: makeFileDiff(options.path ?? "src/app.ts"),
    hunkIndex: options.hunkIndex ?? 0,
    hunk: makeHunk([...(options.lines ?? PLAIN)]),
  };
}

function scoreOne(options: InputOptions) {
  const [scored] = scoreHunks([makeInput(options)]);
  return scored!;
}

function categoryOf(options: InputOptions) {
  return scoreOne(options).category;
}

describe("scoreHunks categories", () => {
  // Requirement 12.1
  describe("style", () => {
    it("classifies a whitespace-only reformat as style", () => {
      const lines = [del("if (a) {"), add("if(a){"), del("  return  b;"), add("\treturn b;")];
      expect(categoryOf({ lines, message: "fix bug" })).toBe("style");
    });

    it("matches reordered lines as a multiset", () => {
      const lines = [del("a = 1;"), del("b = 2;"), add("b=2;"), add("a=1;")];
      expect(categoryOf({ lines })).toBe("style");
    });

    it("is not style when stripped texts differ", () => {
      const lines = [del("a = 1;"), add("a = 2;")];
      expect(categoryOf({ lines })).not.toBe("style");
    });

    it("is not style when counts do not pair up", () => {
      const lines = [del("a = 1;"), add("a = 1;"), add("a = 1;")];
      expect(categoryOf({ lines })).not.toBe("style");
    });

    it("treats a hunk with zero changed lines as style with score 0", () => {
      const scored = scoreOne({ lines: [ctx("if (a) return;")], message: "fix" });
      expect(scored.category).toBe("style");
      expect(scored.score).toBe(0);
    });

    it("takes precedence over the test path rule", () => {
      const lines = [del("x = 1"), add("x=1")];
      expect(categoryOf({ path: "test/a.ts", lines })).toBe("style");
    });
  });

  // Requirement 12.2
  describe("test", () => {
    it.each([
      "test/app.ts",
      "packages/core/tests/app.py",
      "src/__tests__/app.tsx",
      "src/app.test.ts",
      "src/app.spec.js",
      "docs/readme.test.md",
      "src/test",
    ])("classifies %s as test", (path) => {
      expect(categoryOf({ path })).toBe("test");
    });

    it.each(["src/testing/app.ts", "src/contest.ts", "src/latest/app.ts", "src/app.tests.ts"])(
      "does not classify %s as test",
      (path) => {
        expect(categoryOf({ path })).not.toBe("test");
      },
    );

    it("wins over a bugfix commit message", () => {
      expect(categoryOf({ path: "test/app.ts", message: "Fix: crash" })).toBe("test");
    });

    it("is case-sensitive on the segment name", () => {
      expect(categoryOf({ path: "Test/app.ts" })).not.toBe("test");
    });
  });

  // Requirement 12.3
  describe("bugfix", () => {
    it.each(["Fix: crash on load", "fixes #12", "FIXED it", "bug in parser", "bugfix", "Hotfix release"])(
      "classifies a Code_File hunk with message %j as bugfix",
      (message) => {
        expect(categoryOf({ message })).toBe("bugfix");
      },
    );

    it.each(["add prefix handling", "debug output", "fixture update", "bugs galore"])(
      "does not match the substring in %j",
      (message) => {
        expect(categoryOf({ message })).not.toBe("bugfix");
      },
    );

    it("does not apply to non-Code_Files", () => {
      expect(categoryOf({ path: "README.md", message: "Fix: typo" })).toBe("docs");
    });

    it("wins over refactor and logic", () => {
      const lines = [add("if (x) return y;")];
      expect(categoryOf({ message: "refactor and fix", lines })).toBe("bugfix");
    });
  });

  // Requirement 12.4
  describe("refactor", () => {
    it.each(["Refactor parser", "rename helper", "EXTRACT module", "cleanup: imports"])(
      "classifies a Code_File hunk with message %j as refactor",
      (message) => {
        expect(categoryOf({ message })).toBe("refactor");
      },
    );

    it("wins over logic tokens", () => {
      expect(categoryOf({ message: "rename x", lines: [add("return x;")] })).toBe("refactor");
    });

    it("does not match inside a longer word", () => {
      expect(categoryOf({ message: "renamed things" })).not.toBe("refactor");
    });

    it("does not apply to non-Code_Files", () => {
      expect(categoryOf({ path: "config.json", message: "refactor config" })).toBe("config");
    });
  });

  // Requirement 12.5
  describe("logic", () => {
    it.each([
      "if (ready) start();",
      "} else {",
      "for (const x of xs) {}",
      "return value;",
      "async function load() {}",
      "def main():",
      "fn main() {}",
      "throw err;",
    ])("classifies a Code_File change %j as logic", (text) => {
      expect(categoryOf({ lines: [add(text)] })).toBe("logic");
    });

    it("matches the => token as a substring", () => {
      expect(categoryOf({ lines: [add("const f = x=>x;")] })).toBe("logic");
    });

    it("matches tokens on delete lines", () => {
      expect(categoryOf({ lines: [del("while (true) {}")] })).toBe("logic");
    });

    it("ignores tokens on context lines", () => {
      expect(categoryOf({ lines: [ctx("if (a) {"), add("const b = 1;")] })).toBe("other");
    });

    it.each(["const iffy = 1;", "const classes = [];", "returned = true;", "const If = 1;"])(
      "does not match a token inside %j",
      (text) => {
        expect(categoryOf({ lines: [add(text)] })).toBe("other");
      },
    );

    it("does not apply to non-Code_Files", () => {
      expect(categoryOf({ path: "notes.txt", lines: [add("if you can")] })).toBe("docs");
    });
  });

  // Requirement 12.6
  describe("docs and config", () => {
    it.each(["README.md", "docs/guide.mdx", "notes.txt", "docs/index.rst"])(
      "classifies %s as docs",
      (path) => {
        expect(categoryOf({ path })).toBe("docs");
      },
    );

    it.each(["package.json", "ci.yaml", ".github/workflows/ci.yml", "Cargo.toml", "setup.ini"])(
      "classifies %s as config",
      (path) => {
        expect(categoryOf({ path })).toBe("config");
      },
    );

    it("uses case-sensitive extensions", () => {
      expect(categoryOf({ path: "README.MD" })).toBe("other");
    });
  });

  // Requirement 12.7
  describe("other", () => {
    it("classifies a non-Code_File without docs/config extension as other", () => {
      expect(categoryOf({ path: "styles/main.css", message: "fix colors" })).toBe("other");
    });

    it("classifies a Code_File hunk with no keywords or tokens as other", () => {
      expect(categoryOf({ path: "src/app.go", lines: [add("x := 1")] })).toBe("other");
    });

    it("classifies a file without an extension as other", () => {
      expect(categoryOf({ path: "Makefile" })).toBe("other");
    });
  });
});

describe("scoreHunks score arithmetic", () => {
  // Requirement 12.8
  function changed(count: number): HunkLine[] {
    return Array.from({ length: count }, (_, i) => add(`const v${i} = ${i};`));
  }

  it.each([
    ["bugfix", { message: "fix" }, 90],
    ["logic", { lines: [add("return 1;")] }, 80],
    ["refactor", { message: "refactor" }, 70],
    ["test", { path: "test/a.ts" }, 50],
    ["other", { path: "a.css" }, 40],
    ["config", { path: "a.json" }, 30],
    ["docs", { path: "a.md" }, 20],
  ] as const)("uses weight for %s plus one changed line", (category, options, weight) => {
    const scored = scoreOne(options);
    expect(scored.category).toBe(category);
    expect(scored.score).toBe(weight + 1);
  });

  it("gives style hunks weight 0 plus changed lines", () => {
    const scored = scoreOne({ lines: [del("a=1"), add("a = 1")] });
    expect(scored.category).toBe("style");
    expect(scored.score).toBe(2);
  });

  it("adds the changed-line count below the cap", () => {
    expect(scoreOne({ message: "fix", lines: changed(3) }).score).toBe(93);
  });

  it("caps the changed-line bonus at 9", () => {
    expect(scoreOne({ message: "fix", lines: changed(9) }).score).toBe(99);
    expect(scoreOne({ message: "fix", lines: changed(15) }).score).toBe(99);
  });

  it("does not count context lines", () => {
    const lines = [ctx("a"), ctx("b"), add("const x = 1;"), ctx("c")];
    expect(scoreOne({ path: "a.css", lines }).score).toBe(41);
  });
});

describe("scoreHunks ranking", () => {
  // Requirement 12.9
  function ranked(inputs: ScoreInput[]) {
    return scoreHunks(inputs).map((s) => [s.commitIndex, s.fileDiff.newPath, s.hunkIndex, s.score]);
  }

  it("orders by score descending", () => {
    const inputs = [
      makeInput({ path: "a.md" }),
      makeInput({ message: "fix" }),
      makeInput({ path: "a.css" }),
    ];
    expect(scoreHunks(inputs).map((s) => s.category)).toEqual(["bugfix", "other", "docs"]);
  });

  it("breaks score ties by commit index ascending", () => {
    const inputs = [
      makeInput({ commitIndex: 2, path: "a.css" }),
      makeInput({ commitIndex: 0, path: "z.css" }),
      makeInput({ commitIndex: 1, path: "m.css" }),
    ];
    expect(ranked(inputs).map((r) => r[0])).toEqual([0, 1, 2]);
  });

  it("breaks commit ties by newPath in code-unit order", () => {
    const inputs = [
      makeInput({ path: "b.css" }),
      makeInput({ path: "a.css" }),
      makeInput({ path: "B.css" }),
    ];
    // Uppercase sorts before lowercase in Code_Unit_Order.
    expect(ranked(inputs).map((r) => r[1])).toEqual(["B.css", "a.css", "b.css"]);
  });

  it("breaks path ties by hunk index ascending", () => {
    const inputs = [
      makeInput({ path: "a.css", hunkIndex: 2 }),
      makeInput({ path: "a.css", hunkIndex: 0 }),
      makeInput({ path: "a.css", hunkIndex: 1 }),
    ];
    expect(ranked(inputs).map((r) => r[2])).toEqual([0, 1, 2]);
  });

  it("applies score before commit index", () => {
    const inputs = [
      makeInput({ commitIndex: 0, path: "a.md" }),
      makeInput({ commitIndex: 5, message: "fix" }),
    ];
    expect(ranked(inputs).map((r) => r[0])).toEqual([5, 0]);
  });

  it("keeps input order for fully tied duplicates", () => {
    const first = makeInput({ path: "a.css" });
    const second = makeInput({ path: "a.css" });
    const result = scoreHunks([first, second]);
    expect(result[0]!.hunk).toBe(first.hunk);
    expect(result[1]!.hunk).toBe(second.hunk);
  });

  it("returns an empty list for no inputs", () => {
    expect(scoreHunks([])).toEqual([]);
  });

  it("does not mutate the input array", () => {
    const inputs = [makeInput({ path: "a.md" }), makeInput({ message: "fix" })];
    const copy = [...inputs];
    scoreHunks(inputs);
    expect(inputs).toEqual(copy);
  });
});
