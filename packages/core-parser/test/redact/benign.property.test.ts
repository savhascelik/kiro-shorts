import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { redactSecrets } from "../../src/redact";

// ---------------------------------------------------------------------------
// "Contains no secret" predicate, written directly from the glossary
// definitions in requirements.md (independent of src/redact/patterns.ts).
// ---------------------------------------------------------------------------

const SENSITIVE_PARTS = [
  "KEY",
  "SECRET",
  "TOKEN",
  "PASSWORD",
  "PASSWD",
  "PWD",
  "CREDENTIAL",
  "AUTH",
  "PRIVATE",
];

function isSensitive(name: string): boolean {
  const upper = name.toUpperCase();
  return SENSITIVE_PARTS.some((p) => upper.includes(p));
}

/** Env_Assignment: optional blanks, optional `export` + blanks, NAME, blanks, `=`. */
const ENV_LINE = /^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=/;
/** Connection_String_Password: `scheme://user:password@`. */
const CONNECTION = /[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/;
/** PEM_Begin_Marker. */
const PEM_BEGIN = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/;
/** Bearer_Credential (any token length). */
const BEARER = /(?<![A-Za-z0-9_])bearer[ \t]+[A-Za-z0-9\-._~+/]/i;
/** Token_Pattern shapes, each starting at text start or after a non-word char. */
const TOKEN =
  /(?<![A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}|AKIA[A-Z0-9]{16}(?![A-Z0-9])|AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])|xoxb-[A-Za-z0-9-]{10,})/;

/** True when `text` contains no Secret of any category (Requirement 6.3). */
function containsNoSecret(text: string): boolean {
  // Split conservatively on every JS line terminator.
  const lines = text.split(/\r\n|[\r\n\u2028\u2029]/);
  for (const line of lines) {
    const m = ENV_LINE.exec(line);
    if (m !== null && isSensitive(m[1]!)) return false;
  }
  return (
    !CONNECTION.test(text) &&
    !PEM_BEGIN.test(text) &&
    !BEARER.test(text) &&
    !TOKEN.test(text)
  );
}

/** Env_File: basename (case-insensitive) is `.env` or starts with `.env.`. */
function isEnvFilePath(path: string): boolean {
  const base = (path.split(/[\\/]/).pop() ?? "").toLowerCase();
  return base === ".env" || base.startsWith(".env.");
}

// ---------------------------------------------------------------------------
// Benign generators
// ---------------------------------------------------------------------------

const codeLine = fc.constantFrom(
  "const x = 1;",
  "function add(a, b) { return a + b; }",
  'import fs from "node:fs";',
  "if (count >= 10) { reset(); }",
  "// TODO: handle the bearing calculation",
  "export default App;",
  "let tokenCount = items.length;",
  "const apiKey = getKey();",
  "<div className=\"card\">Hello</div>",
  "SELECT id, name FROM users WHERE id = $1;",
);

const nonSensitiveName = fc
  .stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,12}$/)
  .filter((n) => !isSensitive(n));

const envValue = fc.constantFrom(
  "3000",
  "production",
  "true",
  '"quoted value"',
  "info # inline comment",
  "",
  "  ",
  "https://example.com",
);

const nonSensitiveEnvLine = fc
  .tuple(
    fc.constantFrom("", "  ", "\t", "export "),
    nonSensitiveName,
    fc.constantFrom("", " "),
    envValue,
  )
  .map(([lead, name, gap, value]) => `${lead}${name}${gap}=${value}`);

const benignUrl = fc.constantFrom(
  "https://example.com/path?q=1",
  "postgres://db.internal:5432/app",
  "https://user@github.com/org/repo",
  "mailto:someone@example.com",
  "ftp://files.example.com/pub",
  "redis://cache:6379/0",
);

const benignWord = fc.constantFrom(
  "bearing",
  "unbearable",
  "forbearer",
  "Bearer",
  "bearer:",
  "bearer !",
  "sk-abc",
  "ghp_short",
  "github_pat_x",
  "AKIA123",
  "AIzaShort",
  "xoxb-1",
  "mysk-abcdefghijklmnopqrstuvwxyz",
  "AKIAABCDEFGHIJKLMNOPQ",
  "-----BEGIN PUBLIC KEY-----",
  "-----BEGIN CERTIFICATE-----",
  "-----END CERTIFICATE-----",
  "#",
  "# API_KEY=commented",
);

/** Random text over an alphabet rich in redaction-relevant characters. */
const randomText = fc.string({
  unit: fc.constantFrom(
    ..."abkpsxABKZ019_-=:/@.+~ \t\n\r#\"'".split(""),
  ),
  maxLength: 40,
});

const fragment = fc.oneof(
  codeLine,
  nonSensitiveEnvLine,
  benignUrl,
  benignWord,
  randomText,
);

const separator = fc.constantFrom("\n", "\r\n", " ", "\t", "");

/** Benign text: fragments joined by separators, filtered by the definitions. */
const benignText = fc
  .array(fc.tuple(fragment, separator), { maxLength: 12 })
  .map((parts) => parts.map(([f, s]) => f + s).join(""))
  .filter(containsNoSecret);

/** Path that is absent or not an Env_File. */
const nonEnvPath = fc.oneof(
  fc.constant(undefined),
  fc.constantFrom(
    "src/index.ts",
    "README.md",
    ".envrc",
    "env.ts",
    "config/.environment",
    "docs/.env-guide.md",
    "package.json",
  ),
  fc
    .stringMatching(/^[A-Za-z0-9_.\-/]{1,30}$/)
    .filter((p) => !isEnvFilePath(p)),
);

describe("redactSecrets (property)", () => {
  // Feature: core-parser-engine, Property 3: Benign text is preserved
  // **Validates: Requirements 6.3**
  it("returns benign text unchanged when path is absent or not an Env_File", () => {
    fc.assert(
      fc.property(benignText, nonEnvPath, (text, path) => {
        const result = redactSecrets(
          text,
          path === undefined ? undefined : { path },
        );
        expect(result).toEqual({ ok: true, text });
      }),
      { numRuns: 100 },
    );
  });
});
