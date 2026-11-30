import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { redactSecrets, REDACTION_MASK } from "../../src/redact";

// ---------------------------------------------------------------------------
// Generators: arbitrary text mixed with secret-shaped fragments
// ---------------------------------------------------------------------------

const lower = "abcdefghijklmnopqrstuvwxyz";
const upper = lower.toUpperCase();
const digits = "0123456789";

/** String of `min..max` characters drawn from `alphabet`. */
function chars(alphabet: string, min: number, max: number) {
  return fc
    .array(fc.constantFrom(...alphabet.split("")), {
      minLength: min,
      maxLength: max,
    })
    .map((a) => a.join(""));
}

const word = chars(lower + upper + digits + "_", 1, 10);

/** Env_Assignment lines, sensitive and plain names, varied value shapes. */
const envName = fc.oneof(
  fc.constantFrom("API_KEY", "db_password", "GITHUB_TOKEN", "Auth", "PORT"),
  fc
    .tuple(word, fc.constantFrom("", "_KEY", "_SECRET", "PWD", "private"))
    .map(([w, s]) => "N" + w + s),
);
const envValue = fc.oneof(
  fc.constantFrom("", "  ", "\t", REDACTION_MASK),
  word,
  word.map((w) => `"${w} # not a comment"`),
  word.map((w) => `'${w}'`),
  word.map((w) => `${w} # trailing comment`),
  fc.string({ maxLength: 12 }),
);
const envLine = fc
  .tuple(
    fc.constantFrom("", " ", "\t", "  "),
    fc.constantFrom("", "export ", "export\t"),
    envName,
    fc.constantFrom("", " ", "\t"),
    envValue,
  )
  .map(([ind, exp, name, sp, value]) => `${ind}${exp}${name}${sp}=${value}`);
const envComment = fc
  .tuple(fc.constantFrom("", " ", "\t"), fc.string({ maxLength: 10 }))
  .map(([ind, rest]) => `${ind}#${rest.replace(/[\r\n]/g, "")}`);

/** `scheme://user:password@host:port/path` strings. */
const connection = fc
  .tuple(
    fc.constantFrom("postgres", "mysql", "redis", "mongodb+srv", "a.b-c"),
    word,
    fc.oneof(word, chars(lower + ":#!$%", 1, 12), fc.constant(REDACTION_MASK)),
    word,
    fc.constantFrom("", ":5432", ":6379"),
    fc.constantFrom("", "/app", "/db?ssl=true"),
  )
  .map(([s, u, p, h, port, path]) => `${s}://${u}:${p}@${h}${port}${path}`);

/** Bearer_Credentials, short and long, optionally on an Authorization_Line. */
const bearer = fc
  .tuple(
    fc.constantFrom("", "Authorization: ", "authorization=", "X-Auth: "),
    fc.constantFrom("Bearer", "bearer", "BEARER", "bEaReR"),
    fc.constantFrom(" ", "\t", "  "),
    chars(lower + upper + digits + "-._~+/", 1, 40),
    fc.constantFrom("", "=", "=="),
  )
  .map(([pre, kw, sp, tok, pad]) => `${pre}${kw}${sp}${tok}${pad}`);

/** Token_Pattern shapes, optionally with extra trailing characters. */
const token = fc
  .tuple(
    fc.oneof(
      chars(lower + upper + digits + "_-", 20, 30).map((t) => "sk-" + t),
      chars(lower + upper + digits, 20, 30).map((t) => "ghp_" + t),
      chars(lower + upper + digits + "_", 22, 30).map((t) => "github_pat_" + t),
      chars(upper + digits, 16, 16).map((t) => "AKIA" + t),
      chars(lower + upper + digits + "_-", 35, 35).map((t) => "AIza" + t),
      chars(lower + upper + digits + "-", 10, 20).map((t) => "xoxb-" + t),
    ),
    fc.constantFrom("", "abc", "XYZ", "_", "-", ".", "=", "Bearer x"),
  )
  .map(([t, tail]) => t + tail);

/** PEM private key blocks, plus public key / certificate blocks. */
const pemBody = fc
  .array(chars(lower + upper + digits + "+/=", 0, 20), { maxLength: 3 })
  .map((ls) => ls.join("\n"));
const pemLabel = fc.constantFrom("", "RSA ", "EC ", "OPENSSH ", "ENCRYPTED ");
const pemBlock = fc
  .tuple(pemLabel, pemBody, pemLabel)
  .map(
    ([b, body, e]) =>
      `-----BEGIN ${b}PRIVATE KEY-----\n${body}\n-----END ${e}PRIVATE KEY-----`,
  );
const publicBlock = fc
  .tuple(fc.constantFrom("PUBLIC KEY", "CERTIFICATE"), pemBody)
  .map(([l, body]) => `-----BEGIN ${l}-----\n${body}\n-----END ${l}-----`);

/** Any fragment: arbitrary text or a secret-shaped one. */
const fragment = fc.oneof(
  { weight: 3, arbitrary: fc.string({ maxLength: 16 }) },
  { weight: 1, arbitrary: fc.string({ unit: "binary", maxLength: 8 }) },
  { weight: 1, arbitrary: fc.constant(REDACTION_MASK) },
  { weight: 2, arbitrary: envLine },
  { weight: 1, arbitrary: envComment },
  { weight: 2, arbitrary: connection },
  { weight: 2, arbitrary: bearer },
  { weight: 2, arbitrary: token },
  { weight: 1, arbitrary: pemBlock },
  { weight: 1, arbitrary: publicBlock },
);

/** Separators, including none, so fragments can abut each other. */
const separator = fc.constantFrom(
  "",
  " ",
  "\t",
  "\n",
  "\r\n",
  "\r",
  ":",
  "=",
  "@",
  "/",
  "x",
);

const text = fc
  .array(fc.tuple(separator, fragment), { maxLength: 8 })
  .map((parts) => parts.map(([sep, frag]) => sep + frag).join(""));

/** Optional file path: Env_Files, other files, or none. */
const path = fc.constantFrom(
  undefined,
  ".env",
  ".ENV.local",
  "config/.env.production",
  ".env.example",
  "src/app.ts",
  "README.md",
);

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe("redactSecrets (property)", () => {
  // Feature: core-parser-engine, Property 1: Redaction is idempotent
  // **Validates: Requirements 6.1, 6.5**
  it("returns identical text when applied to its own output", () => {
    fc.assert(
      fc.property(text, path, (input, p) => {
        const once = redactSecrets(input, { path: p });
        if (!once.ok) return; // only texts for which redaction succeeds

        const twice = redactSecrets(once.text, { path: p });
        expect(twice).toEqual({ ok: true, text: once.text });
      }),
      { numRuns: 100 },
    );
  });

  // Feature: core-parser-engine, Property 1: Redaction is idempotent
  // **Validates: Requirements 6.5**
  it("leaves the Redaction_Mask itself unaltered", () => {
    const maskText = fc
      .array(
        fc.tuple(
          fc.constantFrom("", " ", "\t", "\n", "\r\n", ",", "(", ")", ":"),
          fc.constant(REDACTION_MASK),
        ),
        { minLength: 1, maxLength: 6 },
      )
      .map((parts) => parts.map(([sep, m]) => sep + m).join(""));

    fc.assert(
      fc.property(maskText, path, (input, p) => {
        expect(redactSecrets(input, { path: p })).toEqual({
          ok: true,
          text: input,
        });
      }),
      { numRuns: 100 },
    );
  });
});
