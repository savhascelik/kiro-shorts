import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { redactSecrets } from "../../src/redact";

const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const UPPER_NUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** A string of `min..max` characters drawn from `chars`. */
const chars = (alphabet: string, min: number, max: number) =>
  fc
    .array(fc.constantFrom(...alphabet.split("")), {
      minLength: min,
      maxLength: max,
    })
    .map((a) => a.join(""));

const ws = fc.constantFrom("", " ", "\t", "  ", " \t");
const name = fc.constantFrom(
  "API_KEY",
  "DB_PASSWORD",
  "secret_token",
  "AUTH",
  "PORT",
  "NODE_ENV",
  "_private",
);
const value = fc.oneof(
  chars(ALNUM, 0, 24),
  chars(ALNUM, 1, 12).map((v) => `"${v}"`),
  chars(ALNUM, 1, 12).map((v) => `'${v} # note'`),
  ws,
);

const envLine = fc
  .tuple(ws, fc.boolean(), name, ws, value)
  .map(([lead, exp, n, sp, v]) => `${lead}${exp ? "export " : ""}${n}${sp}=${v}`);

const connectionLine = fc
  .tuple(
    fc.constantFrom("postgres", "mysql", "mongodb+srv", "redis"),
    chars(ALNUM, 1, 8),
    chars(ALNUM, 1, 16),
    chars(ALNUM, 1, 10),
  )
  .map(([s, u, p, h]) => `url: ${s}://${u}:${p}@${h}.example.com/db`);

const bearerLine = fc
  .tuple(
    fc.constantFrom("Bearer", "bearer", "BEARER"),
    fc.constantFrom(" ", "\t", "  "),
    chars(ALNUM + "-._~+/", 1, 32),
    fc.boolean(),
  )
  .map(([b, sp, t, auth]) =>
    auth ? `Authorization: ${b}${sp}${t}` : `curl -H "x ${b}${sp}${t}"`,
  );

const tokenLine = fc.oneof(
  chars(ALNUM, 20, 30).map((t) => `sk-${t}`),
  chars(ALNUM, 20, 30).map((t) => `token ghp_${t}`),
  chars(ALNUM + "_", 22, 30).map((t) => `github_pat_${t}`),
  chars(UPPER_NUM, 16, 16).map((t) => `aws=AKIA${t}`),
  chars(ALNUM + "_-", 35, 35).map((t) => `AIza${t}`),
  chars(ALNUM + "-", 10, 20).map((t) => `slack xoxb-${t}`),
);

const fillerLine = fc.oneof(
  fc.constant(""),
  ws,
  fc.constant("# comment line"),
  fc.constant("-----BEGIN PUBLIC KEY-----"),
  fc.string({ maxLength: 20 }),
);

const line = fc.oneof(envLine, connectionLine, bearerLine, tokenLine, fillerLine);
const lineBreak = fc.constantFrom("\n", "\r\n", "\r");

/** Multi-line text with mixed line breaks and an optional trailing break. */
const text = fc
  .tuple(
    fc.array(fc.tuple(line, lineBreak), { minLength: 1, maxLength: 12 }),
    fc.option(line, { nil: undefined }),
  )
  .map(([pairs, last]) => pairs.map(([l, b]) => l + b).join("") + (last ?? ""))
  .filter((t) => !/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(t));

const path = fc.option(
  fc.constantFrom(".env", ".env.local", "config/.ENV.production", "src/app.ts", "README.md"),
  { nil: undefined },
);

const count = (s: string, ch: string) => s.split(ch).length - 1;

describe("redactSecrets (property)", () => {
  // Feature: core-parser-engine, Property 4: Redaction preserves line count without PEM
  // **Validates: Requirements 6.4**
  it("preserves the number of lines for texts without a PEM_Block", () => {
    fc.assert(
      fc.property(text, path, (input, p) => {
        const result = redactSecrets(input, p === undefined ? undefined : { path: p });
        fc.pre(result.ok);
        if (!result.ok) return;
        expect(count(result.text, "\n")).toBe(count(input, "\n"));
        // Line breaks of every kind (`\r\n`, lone `\r`, `\n`) are preserved too.
        expect(result.text.split(/\r\n|\r|\n/).length).toBe(
          input.split(/\r\n|\r|\n/).length,
        );
      }),
      { numRuns: 100 },
    );
  });
});
