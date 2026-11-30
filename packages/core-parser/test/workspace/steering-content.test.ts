// Example tests for steering file content.
// Each row carries the acceptance criterion ID and the phrases that must all appear.
// Matching is case-insensitive with whitespace (including newlines) collapsed to one space.
// Validates: Requirements 9.1–9.11, 10.1–10.6, 11.1–11.6, 12.1–12.5, 13.1–13.7
import { describe, it, expect } from "vitest";
import { STEERING_DIR, exists, readText, type ExpectedSteeringFile } from "./helpers.ts";

/** A criterion ID and the phrases that must all be present for it. */
type Row = [id: string, phrases: string[]];

/** Lowercase and collapse every whitespace run to a single space. */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").toLowerCase();
}

/** Read a steering file and return its normalized text. */
function load(name: ExpectedSteeringFile): string {
  const path = `${STEERING_DIR}/${name}`;
  if (!exists(path)) throw new Error(`${path} is missing`);
  return normalize(readText(path));
}

/** Phrases missing from `text`, compared after normalization. */
function missing(text: string, phrases: string[]): string[] {
  return phrases.filter((p) => !text.includes(normalize(p)));
}

const PRODUCT: Row[] = [
  ["9.1", ["local-first", "web and CLI studio", "MIT"]],
  ["9.2", ["git commit diffs", ".kiro/", "specs", "steering", "hooks", "workflows"]],
  ["9.2", ["public GitHub repository URL", "pastes into the web studio"]],
  ["9.3", ["interactive 9:16 vertical code stories"]],
  ["9.4", ["Deterministic Mode is the default mode", "zero LLM calls"]],
  ["9.5", ["optional, opt-in", "operates only on redacted content"]],
  ["9.6", ["native Kiro custom subagent", ".kiro/agents/reel-director.md"]],
  ["9.7", ["Storyboard JSON file on the local machine"]],
  ["9.8", ["zero external LLM API keys", "inside the user's Kiro session"]],
  [
    "9.9",
    [
      "keeps repository content, redacted content, and Storyboard JSON files on the local machine",
      "the only path by which repository content leaves the local machine is the user's own Kiro session",
      "explicitly invokes the Narrator on redacted content",
    ],
  ],
  ["9.10", ["only after the user explicitly pastes the URL and starts the fetch"]],
  ["9.11", ["Target Users", "Primary Use Cases"]],
];

const TECH: Row[] = [
  ["10.1", ["TypeScript", "strict", "pnpm workspaces", "Node.js 20", "minimum supported major version"]],
  ["10.1", [">=20.19.0"]],
  ["10.2", ["@kiro-shorts/reel-player", "reel playback library"]],
  ["10.2", ["@shikijs/magic-move", "Shiki", "code token transition library"]],
  ["10.3", ["React 19", "UI framework"]],
  ["10.3", ["Vite", "bundler and development server"]],
  ["10.3", ["Vitest", "test runner"]],
  ["10.3", ["fast-check", "property-based testing library"]],
  ["10.4", ["pnpm install", "pnpm build", "pnpm typecheck", "pnpm test"]],
  ["10.4", ["vitest run", "single-run"]],
  ["10.5", ["pnpm --filter @kiro-shorts/web-studio dev", "development server"]],
  ["10.6", ["exact pinned versions"]],
];

const STRUCTURE: Row[] = [
  ["11.1", ["packages/core-parser", "packages/reel-player", "apps/web-studio", ".kiro/steering/"]],
  ["11.2", ["UI-independent parsing of git diffs", ".kiro/", "including secret redaction"]],
  ["11.3", ["owns the browser studio and reel rendering"]],
  ["11.4", ["apps depend on packages", "packages depend on no app"]],
  ["11.5", ["250 lines or fewer", "split it into focused modules"]],
  ["11.6", ["Naming convention", "kebab-case"]],
  ["11.6", ["Test file location convention", "*.test.ts"]],
];

const REEL_RENDERING: Row[] = [
  ["12.1", ["9:16", "1080", "1920", "30 fps", "frames per second"]],
  ["12.2", ["@kiro-shorts/reel-player", "<Player>", "PlayerRef"]],
  ["12.3", ["@shikijs/magic-move", "token transition", "fixed Shiki theme", "fixed language grammars"]],
  ["12.4", ["Deterministic_Mode", "identical inputs produce an identical sequence of frames"]],
  ["12.5", ["frame number", "input data"]],
  ["12.5", ["Disallowed inputs", "wall-clock time", "unseeded randomness"]],
  [
    "13.1",
    [
      "Every Secret is replaced with the redaction mask before content reaches Shiki tokenization, `@kiro-shorts/reel-player`, or the Narrator",
    ],
  ],
  ["13.1", ["[REDACTED]"]],
  ["13.2", ["API keys", "Access tokens", "bearer tokens", ".env", "Passwords in connection strings"]],
  ["13.2", ["Private key material", "PEM-encoded private key blocks"]],
  ["13.3", ["keep the variable name and replace only the value", "API_KEY=[REDACTED]"]],
  ["13.4", ["replace the entire block", "header line", "footer line"]],
  ["13.5", ["redaction is deterministic", "identical input content produces identical redacted output"]],
  ["13.6", ["if redaction fails", "excluded from the reel rather than rendered unredacted"]],
  ["13.7", ["Redaction logic resides in `packages/core-parser`", "Reel code consumes only redacted content"]],
];

const TABLES: Array<[ExpectedSteeringFile, Row[]]> = [
  ["product.md", PRODUCT],
  ["tech.md", TECH],
  ["structure.md", STRUCTURE],
  ["reel-rendering.md", REEL_RENDERING],
];

describe("normalize", () => {
  it("collapses whitespace runs including newlines and lowercases", () => {
    expect(normalize("Zero  LLM\r\n   Calls\tHere")).toBe("zero llm calls here");
  });
});

for (const [file, rows] of TABLES) {
  describe(`${file} content`, () => {
    const text = load(file);

    it.each(rows)(`criterion %s: ${file} contains %j`, (id, phrases) => {
      expect(missing(text, phrases), `Requirement ${id} phrases missing from ${file}`).toEqual([]);
    });
  });
}
