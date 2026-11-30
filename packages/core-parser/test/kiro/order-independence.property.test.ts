import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseKiroArtifacts } from "../../src/kiro";
import type { KiroFile } from "../../src/kiro";

// Small path pools so the same Normalized_Path shows up often, which makes
// duplicates (same and different content) common across a File_Map.
const specPath = fc
  .tuple(fc.constantFrom("alpha", "beta"), fc.constantFrom("requirements", "design", "tasks"))
  .map(([name, kind]) => `.kiro/specs/${name}/${kind}.md`);
const steeringPath = fc.constantFrom(".kiro/steering/tech.md", ".kiro/steering/style.md");
const agentPath = fc.constantFrom(".kiro/agents/reviewer.md", ".kiro/agents/writer.md");
const hookPath = fc.constantFrom(".kiro/hooks/lint.json", ".kiro/hooks/format.json");
const unmatchedPath = fc.constantFrom(
  "README.md",
  "src/index.ts",
  ".kiro/specs/alpha/notes.md",
  ".kiro/steering/nested/deep.md",
  ".kiro/hooks/readme.txt",
);

const specContent = fc.constantFrom(
  "# Requirements\n\n### Requirement 1: Parse\n\n**User Story:** As a dev, I want parsing.\n\n1. THE parser SHALL parse.\n",
  "# Requirements\n\n### Requirement 2: Sort\n\n1. THE parser SHALL sort.\n2. THE parser SHALL dedupe.\n",
  "# Design\n\n## Overview\n\n### Property 1: Order\n\n*For any* input, output is sorted.\n\n**Validates: Requirements 1.1**\n",
  "# Tasks\n\n- [x] 1. Set up\n  - [ ]* 1.1 Write tests\n    - _Requirements: 1.1_\n- [ ] 2. Ship\n",
  "",
);
const steeringContent = fc.constantFrom(
  "---\ninclusion: always\n---\n# Tech\n\nUse TypeScript.\n",
  "---\ninclusion: fileMatch\nfileMatchPattern: \"*.ts\"\n---\n# Style\n\nKeep it short.\n",
  "---\ninclusion: sometimes\n---\nBody without heading.\n",
  "---\ninclusion: manual\n", // unclosed front matter -> excluded
  "No front matter at all.\n",
);
const agentContent = fc.constantFrom(
  "---\nname: Reviewer\n---\n# Reviewer\n\nReviews code.\n",
  "---\nname: \"  \"\n---\nFalls back to basename.\n",
  "---\ndescription: broken\n", // unclosed front matter -> excluded
  "# Writer\n\nWrites docs.\n",
);
const hookContent = fc.constantFrom(
  JSON.stringify({
    version: "v1",
    hooks: [
      { name: "lint", trigger: "PostFileSave", action: { type: "command", command: "pnpm lint" } },
      { name: "nudge", trigger: "CustomTrigger", matcher: ".*", action: { type: "agent", prompt: "Hi" } },
    ],
  }),
  JSON.stringify({
    hooks: [
      { name: "ok", trigger: "Stop", action: { type: "command" } },
      { trigger: "Stop", action: { type: "command" } }, // invalid entry: no name
      { name: "bad", trigger: "Stop", action: { type: "shell" } }, // invalid entry: action type
      42,
    ],
  }),
  "{ not json",
  JSON.stringify({ version: "v1" }), // no hooks array -> invalid file
);
const anyContent = fc.oneof(specContent, steeringContent, agentContent, hookContent, fc.string());

const baseFile: fc.Arbitrary<KiroFile> = fc.oneof(
  fc.record({ path: specPath, content: specContent }),
  fc.record({ path: steeringPath, content: steeringContent }),
  fc.record({ path: agentPath, content: agentContent }),
  fc.record({ path: hookPath, content: hookContent }),
  fc.record({ path: unmatchedPath, content: anyContent }),
);

// Spell the same path differently (normalizes back to the original) and
// optionally switch the content to CRLF line endings.
const kiroFile: fc.Arbitrary<KiroFile> = fc
  .tuple(
    baseFile,
    fc.constantFrom<(p: string) => string>(
      (p) => p,
      (p) => `./${p}`,
      (p) => p.replace(/\//g, "\\"),
      (p) => `.\\${p.replace(/\//g, "\\")}`,
      (p) => p.replace("/", "//"),
    ),
    fc.boolean(),
  )
  .map(([file, spell, crlf]) => ({
    path: spell(file.path),
    content: crlf ? file.content.replace(/\n/g, "\r\n") : file.content,
  }));

// A File_Map plus an arbitrary permutation of its entries.
const fileMapAndPermutation = fc
  .array(kiroFile, { maxLength: 20 })
  .chain((files) =>
    fc
      .shuffledSubarray(files, { minLength: files.length, maxLength: files.length })
      .map((perm) => ({ files, perm })),
  );

describe("parseKiroArtifacts (property)", () => {
  // Feature: core-parser-engine, Property 11: Kiro parsing is input-order independent
  // **Validates: Requirements 17.1**
  it("produces deeply equal Kiro_Artifact_Sets for any permutation of the File_Map", () => {
    fc.assert(
      fc.property(fileMapAndPermutation, ({ files, perm }) => {
        const original = parseKiroArtifacts(files.map((f) => ({ ...f })));
        const permuted = parseKiroArtifacts(perm.map((f) => ({ ...f })));

        expect(permuted.specs).toStrictEqual(original.specs);
        expect(permuted.steering).toStrictEqual(original.steering);
        expect(permuted.agents).toStrictEqual(original.agents);
        expect(permuted.hooks).toStrictEqual(original.hooks);
        expect(permuted.issues).toStrictEqual(original.issues);
        expect(permuted.exclusions).toStrictEqual(original.exclusions);
        expect(permuted).toStrictEqual(original);
      }),
      { numRuns: 100 },
    );
  });
});
