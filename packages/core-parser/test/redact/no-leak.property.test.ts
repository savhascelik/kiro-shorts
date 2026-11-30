import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { redactSecrets } from "../../src/redact";

// A piece of generated text: one or more lines, plus the Secret values those
// lines embed. Filler pieces embed no Secrets.
interface Piece {
  lines: string[];
  secrets: string[];
}

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";
const ALNUM = UPPER + LOWER + DIGITS;
const BASE64 = ALNUM + "+/";
const BEARER_CHARS = ALNUM + "-._~+/";

function chars(
  alphabet: string,
  minLength: number,
  maxLength: number,
): fc.Arbitrary<string> {
  return fc
    .array(fc.constantFrom(...alphabet.split("")), { minLength, maxLength })
    .map((a) => a.join(""));
}

// A value of `min`..`max` characters that always contains a digit. Filler and
// every fixed carrier text (names, schemes, hosts, `Bearer`, markers) are
// digit-free, so such a value can only appear in the output if it leaked.
function distinctive(
  alphabet: string,
  min: number,
  max: number,
): fc.Arbitrary<string> {
  return fc
    .tuple(chars(alphabet, min - 1, max - 1), fc.constantFrom(...DIGITS), fc.nat())
    .map(([s, d, at]) => {
      const i = at % (s.length + 1);
      return s.slice(0, i) + d + s.slice(i);
    });
}

// Benign filler: lower-case words and punctuation with no digits, no `=`,
// no `:`, no `@`, and no secret prefixes or `bearer`/`authorization` words.
const WORDS = [
  "lorem", "ipsum", "const", "value", "render", "frame", "reel", "story",
  "commit", "hello", "world", "kiro", "shorts", "update", "{", "}", "();",
];
const sep = fc.constantFrom(" ", "\t", "  ");
const fillerWords = fc
  .array(fc.constantFrom(...WORDS), { maxLength: 4 })
  .map((w) => w.join(" "));
const fillerLine: fc.Arbitrary<Piece> = fc
  .tuple(fc.constantFrom("", "  ", "\t", "# ", "// "), fillerWords)
  .map(([lead, w]) => ({ lines: [lead + w], secrets: [] }));

// Wraps an inline carrier in filler on the same line, separated by whitespace.
function inline(carrier: fc.Arbitrary<Piece>): fc.Arbitrary<Piece> {
  return fc
    .tuple(fillerWords, sep, carrier, sep, fillerWords)
    .map(([before, s1, c, s2, after]) => ({
      lines: [
        (before === "" ? "" : before + s1) +
          c.lines.join("") +
          (after === "" ? "" : s2 + after),
      ],
      secrets: c.secrets,
    }));
}

// --- Env values (Requirement 3) -------------------------------------------

const SENSITIVE_NAMES = [
  "API_KEY", "CLIENT_SECRET", "GITHUB_TOKEN", "DB_PASSWORD", "SMTP_PASSWD",
  "MYSQL_PWD", "AWS_CREDENTIALS", "AUTH_HEADER", "PRIVATE_DATA",
  "stripe_secret_key",
];
const PLAIN_NAMES = ["PORT", "HOST", "APP_NAME", "LOG_LEVEL", "NODE_ENV", "REGION"];

function envLine(names: readonly string[]): fc.Arbitrary<Piece> {
  return fc
    .record({
      indent: fc.constantFrom("", "  ", "\t"),
      exp: fc.constantFrom("", "export ", "export\t"),
      name: fc.constantFrom(...names),
      eq: fc.constantFrom("=", " =", "= ", " = "),
      value: distinctive(ALNUM + "_-./+", 8, 32),
      form: fc.constantFrom("plain", "dq", "sq", "comment", "dq-comment"),
    })
    .map(({ indent, exp, name, eq, value, form }) => {
      const shown =
        form === "dq" ? `"${value}"`
        : form === "sq" ? `'${value}'`
        : form === "comment" ? `${value} # rotate later`
        : form === "dq-comment" ? `"${value}" # rotate later`
        : value;
      return { lines: [`${indent}${exp}${name}${eq}${shown}`], secrets: [value] };
    });
}

// --- Connection strings, bearer tokens, provider tokens (Requirement 4) ---

const connection: fc.Arbitrary<Piece> = fc
  .record({
    scheme: fc.constantFrom("postgres", "postgresql", "mysql", "mongodb+srv", "redis", "amqp"),
    user: fc.constantFrom("app", "admin", "svc_user", "root"),
    password: distinctive(ALNUM + "!#$%^&*_.~-:", 8, 32),
    host: fc.constantFrom("db", "db.internal/app", "cache.local", "cluster.example.net/prod?retryWrites=true"),
  })
  .map(({ scheme, user, password, host }) => ({
    lines: [`${scheme}://${user}:${password}@${host}`],
    secrets: [password],
  }));

const bearerWord = fc.constantFrom("Bearer", "bearer", "BEARER", "BeArEr");
const bearerPad = fc.constantFrom("", "=", "==");

const bearerLong: fc.Arbitrary<Piece> = fc
  .tuple(bearerWord, sep, distinctive(BEARER_CHARS, 16, 48), bearerPad)
  .map(([w, s, token, pad]) => ({ lines: [`${w}${s}${token}${pad}`], secrets: [token] }));

// Any-length tokens on an Authorization_Line (min 6 keeps them distinctive).
const authLine: fc.Arbitrary<Piece> = fc
  .tuple(
    fc.constantFrom(0, 1, 2, 3),
    bearerWord,
    distinctive(BEARER_CHARS, 6, 15),
    bearerPad,
  )
  .map(([form, w, token, pad]) => {
    const cred = `${w} ${token}${pad}`;
    const line =
      form === 0 ? `Authorization: ${cred}`
      : form === 1 ? `  authorization: '${cred}'`
      : form === 2 ? `"Authorization": "${cred}",`
      : `headers.set("AUTHORIZATION", \`${cred}\`);`;
    return { lines: [line], secrets: [token] };
  });

function tokenShape(prefix: string, body: fc.Arbitrary<string>): fc.Arbitrary<Piece> {
  return inline(body.map((b) => ({ lines: [prefix + b], secrets: [prefix + b] })));
}
const tokenShapes: fc.Arbitrary<Piece>[] = [
  tokenShape("sk-", chars(ALNUM + "_-", 20, 40)),
  tokenShape("ghp_", chars(ALNUM, 20, 40)),
  tokenShape("github_pat_", chars(ALNUM + "_", 22, 40)),
  tokenShape("AKIA", chars(UPPER + DIGITS, 16, 16)),
  tokenShape("AIza", chars(ALNUM + "_-", 35, 35)),
  tokenShape("xoxb-", chars(ALNUM + "-", 10, 30)),
];

// --- PEM private key blocks (Requirement 5) -------------------------------

const pemBlock: fc.Arbitrary<Piece> = fc
  .record({
    label: fc.constantFrom("", "RSA ", "EC ", "DSA ", "OPENSSH ", "ENCRYPTED "),
    before: fillerWords,
    after: fillerWords,
    body: fc.array(distinctive(BASE64, 16, 64), { minLength: 1, maxLength: 6 }),
    pad: fc.constantFrom("", "=", "=="),
  })
  .map(({ label, before, after, body, pad }) => {
    const last = body.length - 1;
    return {
      lines: [
        (before === "" ? "" : before + " ") + `-----BEGIN ${label}PRIVATE KEY-----`,
        ...body.map((line, i) => (i === last ? line + pad : line)),
        `-----END ${label}PRIVATE KEY-----` + (after === "" ? "" : " " + after),
      ],
      secrets: body,
    };
  });

// --- Scenario --------------------------------------------------------------

const ENV_PATHS = [".env", ".env.local", "apps/web/.env.production", ".ENV", ".env.example", "config\\.Env.test"];
const OTHER_PATHS = ["src/config.ts", "README.md", "env.ts", "notes/.envrc", "docs/env.md"];

const scenario = fc
  .constantFrom<string | undefined>(undefined, ...ENV_PATHS, ...OTHER_PATHS)
  .chain((path) => {
    const envFile = path !== undefined && ENV_PATHS.includes(path);
    // One Secret of every category, plus extra random Secrets and filler.
    const categories: fc.Arbitrary<Piece>[] = [
      envLine(SENSITIVE_NAMES),
      inline(connection),
      inline(bearerLong),
      authLine,
      pemBlock,
      ...tokenShapes,
      ...(envFile ? [envLine(PLAIN_NAMES)] : []),
    ];
    return fc
      .tuple(
        fc.tuple(...categories),
        fc.array(fc.oneof(...categories), { maxLength: 4 }),
        fc.array(fillerLine, { maxLength: 6 }),
      )
      .chain(([required, extra, filler]) => {
        const pieces = [...required, ...extra, ...filler];
        return fc.record({
          path: fc.constant(path),
          pieces: fc.shuffledSubarray(pieces, { minLength: pieces.length }),
          eol: fc.constantFrom("\n", "\r\n"),
          trailing: fc.boolean(),
        });
      });
  });

describe("redactSecrets (property)", () => {
  // Feature: core-parser-engine, Property 2: No generated secret survives redaction
  // **Validates: Requirements 6.2**
  it("leaves no generated Secret value in the output", () => {
    fc.assert(
      fc.property(scenario, ({ path, pieces, eol, trailing }) => {
        const text = pieces.flatMap((p) => p.lines).join(eol) + (trailing ? eol : "");
        const secrets = pieces.flatMap((p) => p.secrets);

        const result = redactSecrets(text, path === undefined ? undefined : { path });

        expect(result.ok).toBe(true);
        if (!result.ok) return;
        for (const secret of secrets) {
          expect(result.text.includes(secret), `leaked ${JSON.stringify(secret)}`).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
