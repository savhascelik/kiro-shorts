/**
 * End-to-end no-leak property: generated Secrets placed anywhere in commits
 * and File_Maps never reach the serialized ReelFeedManifest.
 *
 * Pipeline under test: redactCommits → redactKiroFiles →
 * parseRedactedArtifacts → buildReelFeed → serializeReelFeed.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseRedactedArtifacts, redactCommits, redactKiroFiles } from "../../src/redact";
import { buildReelFeed } from "../../src/feed";
import { serializeReelFeed, validateReelFeed } from "../../src/schema";
import type { FileDiff, Hunk, HunkLine, LineKind, ParsedCommit } from "../../src/diff";

/** Generated text lines plus the Secret values they embed. */
interface Piece {
  lines: string[];
  secrets: string[];
}

/** A generated value plus the Secret values it embeds. */
interface Gen<T> {
  value: T;
  secrets: string[];
}

/** Hunk_Lines of one piece, plus its Secrets. */
interface Kinded {
  lines: HunkLine[];
  secrets: string[];
}

interface KiroFile {
  path: string;
  content: string;
}

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";
const HEX = "0123456789abcdef";
const ALNUM = UPPER + LOWER + DIGITS;
const BASE64 = ALNUM + "+/";
const BEARER_CHARS = ALNUM + "-._~+/";

// Token prefixes and PEM markers are assembled at runtime so no literal
// secret shape appears in this source file.
const SK = "sk" + "-";
const GHP = "gh" + "p_";
const PAT = "github" + "_pat_";
const AKIA = "AK" + "IA";
const AIZA = "AI" + "za";
const XOXB = "xo" + "xb-";
const PEM_TAIL = "PRIVATE " + "KEY-----";

/** Benign add line forced into every hunk so no hunk scores as `style`. */
const ANCHOR_ADD = "const added = true;";
/** Path of the always-present catalog File_Diff (non-vacuity check). */
const CATALOG_PATH = "src/catalog.ts";

function chars(alphabet: string, minLength: number, maxLength: number): fc.Arbitrary<string> {
  return fc
    .array(fc.constantFrom(...alphabet.split("")), { minLength, maxLength })
    .map((a) => a.join(""));
}

function insertAt(s: string, c: string, at: number): string {
  const i = at % (s.length + 1);
  return s.slice(0, i) + c + s.slice(i);
}

// A value of `min`..`max` characters that always contains an upper-case
// letter and a digit. Filler and every fixed carrier text are lower-case or
// digit-free, and manifest ids are lower-case hex, so such a value can only
// appear in the manifest if it leaked.
function distinctive(alphabet: string, min: number, max: number): fc.Arbitrary<string> {
  return fc
    .tuple(
      chars(alphabet, min - 2, max - 2),
      fc.constantFrom(...UPPER.split("")),
      fc.constantFrom(...DIGITS.split("")),
      fc.nat(),
      fc.nat(),
    )
    .map(([s, u, d, i, j]) => insertAt(insertAt(s, u, i), d, j));
}

const linesOf = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => p.lines);
const secretsOf = (items: readonly { secrets: string[] }[]): string[] =>
  items.flatMap((p) => p.secrets);

// --- Benign filler ---------------------------------------------------------
// Lower-case words and punctuation: no digits, `=`, `:`, `@`, token prefixes,
// or `bearer`/`authorization`.
const WORDS = [
  "lorem", "ipsum", "const", "value", "render", "frame", "reel", "story",
  "commit", "hello", "world", "kiro", "shorts", "update", "fix", "refactor",
  "{", "}", "();",
];
const sep = fc.constantFrom(" ", "\t", "  ");
const fillerWords = fc
  .array(fc.constantFrom(...WORDS), { maxLength: 4 })
  .map((w) => w.join(" "));
const fillerLine: fc.Arbitrary<Piece> = fc
  .tuple(fc.constantFrom("", "  ", "# ", "// "), fillerWords)
  .map(([lead, w]) => ({ lines: [lead + w], secrets: [] }));

/** Wraps a one-line carrier in filler on the same line, separated by whitespace. */
function inline(carrier: fc.Arbitrary<Piece>): fc.Arbitrary<Piece> {
  return fc.tuple(fillerWords, sep, carrier, sep, fillerWords).map(([before, s1, c, s2, after]) => ({
    lines: [(before === "" ? "" : before + s1) + c.lines.join("") + (after === "" ? "" : s2 + after)],
    secrets: c.secrets,
  }));
}

// --- Env assignments (Requirement 3) --------------------------------------

const SENSITIVE_NAMES = [
  "API_KEY", "CLIENT_SECRET", "GITHUB_TOKEN", "DB_PASSWORD", "SMTP_PASSWD",
  "MYSQL_PWD", "AWS_CREDENTIALS", "AUTH_HEADER", "PRIVATE_DATA", "stripe_secret_key",
];
const PLAIN_NAMES = ["PORT", "HOST", "APP_NAME", "LOG_LEVEL", "NODE_ENV", "REGION"];
const ALL_NAMES = [...SENSITIVE_NAMES, ...PLAIN_NAMES];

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
    scheme: fc.constantFrom("postgres", "mysql", "mongodb+srv", "redis"),
    user: fc.constantFrom("app", "admin", "svc_user"),
    password: distinctive(ALNUM + "!#$%^&*_.~-:", 8, 32),
    host: fc.constantFrom("db", "db.internal/app", "cluster.example.net/prod?retryWrites=true"),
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

/** Authorization_Line with a token of any length (6–15 keeps it distinctive). */
const authLine: fc.Arbitrary<Piece> = fc
  .tuple(fc.constantFrom(0, 1, 2, 3), bearerWord, distinctive(BEARER_CHARS, 6, 15), bearerPad)
  .map(([form, w, token, pad]) => {
    const cred = `${w} ${token}${pad}`;
    const line =
      form === 0 ? `Authorization: ${cred}`
      : form === 1 ? `  authorization: '${cred}'`
      : form === 2 ? `"Authorization": "${cred}",`
      : `headers.set("AUTHORIZATION", \`${cred}\`);`;
    return { lines: [line], secrets: [token] };
  });

/** One full token value of each of the six Token_Pattern shapes. */
const tokenValues: fc.Arbitrary<string>[] = [
  chars(ALNUM + "_-", 20, 40).map((b) => SK + b),
  chars(ALNUM, 20, 40).map((b) => GHP + b),
  chars(ALNUM + "_", 22, 40).map((b) => PAT + b),
  chars(UPPER + DIGITS, 16, 16).map((b) => AKIA + b),
  chars(ALNUM + "_-", 35, 35).map((b) => AIZA + b),
  chars(ALNUM + "-", 10, 30).map((b) => XOXB + b),
];
const tokenValue = fc.oneof(...tokenValues);
const tokenPieces: fc.Arbitrary<Piece>[] = tokenValues.map((t) =>
  inline(t.map((v) => ({ lines: [v], secrets: [v] }))),
);

// --- PEM private key blocks (Requirement 5) -------------------------------

function pemPiece(terminated: boolean): fc.Arbitrary<Piece> {
  return fc
    .record({
      label: fc.constantFrom("", "RSA ", "EC ", "OPENSSH ", "ENCRYPTED "),
      before: fillerWords,
      after: fillerWords,
      body: fc.array(distinctive(BASE64, 16, 64), { minLength: 1, maxLength: 4 }),
      pad: fc.constantFrom("", "=", "=="),
    })
    .map(({ label, before, after, body, pad }) => {
      const last = body.length - 1;
      const begin = (before === "" ? "" : before + " ") + `-----BEGIN ${label}${PEM_TAIL}`;
      const end = `-----END ${label}${PEM_TAIL}` + (after === "" ? "" : " " + after);
      return {
        lines: [begin, ...body.map((l, i) => (i === last ? l + pad : l)), ...(terminated ? [end] : [])],
        secrets: body,
      };
    });
}

// --- Composite text --------------------------------------------------------

/** A Secret that fits on one line and is detectable as the whole field text. */
function lineSecret(names: readonly string[]): fc.Arbitrary<Piece> {
  return fc.oneof(
    envLine(names),
    authLine,
    inline(connection),
    inline(bearerLong),
    ...tokenPieces,
  );
}

/** Multi-line text: one-line Secrets, PEM blocks (some unterminated), filler. */
function block(names: readonly string[]): fc.Arbitrary<Piece[]> {
  const piece = fc.oneof(
    { arbitrary: lineSecret(names), weight: 6 },
    { arbitrary: pemPiece(true), weight: 2 },
    { arbitrary: pemPiece(false), weight: 1 },
    { arbitrary: fillerLine, weight: 3 },
  );
  return fc.array(piece, { minLength: 1, maxLength: 4 });
}

// --- Hunks and File_Diffs --------------------------------------------------

const kindArb = fc.constantFrom<LineKind>("context", "add", "delete");

/** Each line of the piece gets an independent random kind. */
function kinded(piece: fc.Arbitrary<Piece>): fc.Arbitrary<Kinded> {
  return piece.chain((p) =>
    fc.array(kindArb, { minLength: p.lines.length, maxLength: p.lines.length }).map((ks) => ({
      lines: p.lines.map((text, i) => ({ kind: ks[i] ?? "context", text })),
      secrets: p.secrets,
    })),
  );
}

/**
 * A PEM block in a hunk: all lines one kind ("same", collapses), lines mixing
 * `context` with one changed kind ("side", spans kinds within one side), or a
 * begin marker on one changed kind with the rest on the other kind or
 * context ("cross", begin and end on different sides).
 */
const kindedPem: fc.Arbitrary<Kinded> = fc
  .record({
    piece: fc.oneof(pemPiece(true), pemPiece(false)),
    mode: fc.constantFrom("same", "side", "cross"),
    same: kindArb,
    side: fc.constantFrom<LineKind>("add", "delete"),
    flags: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
  })
  .map(({ piece, mode, same, side, flags }) => {
    const other: LineKind = side === "add" ? "delete" : "add";
    const kindAt = (i: number): LineKind => {
      if (mode === "same") return same;
      if (mode === "cross" && i === 0) return side;
      if (flags[i] === true) return "context";
      return mode === "side" ? side : other;
    };
    return {
      lines: piece.lines.map((text, i) => ({ kind: kindAt(i), text })),
      secrets: piece.secrets,
    };
  });

/** A Hunk whose header counts match its lines. */
function makeHunk(lines: HunkLine[], heading: string): Hunk {
  return {
    oldStart: 1,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart: 1,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading,
    lines,
  };
}

/** Builds a hunk from kinded parts in random order, plus the anchor add line. */
function hunkFrom(parts: Kinded[], heading: Piece): fc.Arbitrary<Gen<Hunk>> {
  return fc.shuffledSubarray(parts, { minLength: parts.length }).map((order) => ({
    value: makeHunk(
      [...order.flatMap((p) => p.lines), { kind: "add", text: ANCHOR_ADD }],
      heading.lines[0] ?? "",
    ),
    secrets: [...heading.secrets, ...secretsOf(order)],
  }));
}

const noHeading: Piece = { lines: [""], secrets: [] };

/** A hunk with at most one PEM block, so PEM extents stay within one piece. */
function hunkArb(names: readonly string[]): fc.Arbitrary<Gen<Hunk>> {
  return fc
    .record({
      heading: fc.oneof(fc.constant(noHeading), fillerLine, lineSecret(names)),
      plain: fc.array(kinded(fc.oneof(lineSecret(names), fillerLine)), { maxLength: 4 }),
      pem: fc.option(kindedPem, { nil: undefined }),
    })
    .chain(({ heading, plain, pem }) => hunkFrom(pem === undefined ? plain : [...plain, pem], heading));
}

function makeFile(path: string, status: "modified" | "deleted", hunks: Hunk[]): FileDiff {
  return {
    oldPath: path,
    newPath: status === "deleted" ? "/dev/null" : path,
    status,
    isBinary: false,
    patchUnavailable: false,
    hunks,
  };
}

const ENV_EXAMPLE_PATHS = [".env.example", "apps/web/.ENV.Example", "config/.env.example"];
const NOISY_ENV_PATHS = [".env", ".env.local", "apps/api/.env.production", ".ENV", ".envrc"];
const CODE_PATHS = ["src/app.ts", "src/feature/logic.ts", "README.md", "config/settings.json"];

/** A path, whether Env_File rules (plain names) apply, and Secrets in the path. */
const pathArb: fc.Arbitrary<{ path: string; env: boolean; secrets: string[] }> = fc.oneof(
  fc.constantFrom(...CODE_PATHS).map((path) => ({ path, env: false, secrets: [] })),
  tokenValue.map((t) => ({ path: `src/${t}.ts`, env: false, secrets: [t] })),
  fc.constantFrom(...ENV_EXAMPLE_PATHS).map((path) => ({ path, env: true, secrets: [] })),
  fc.constantFrom(...NOISY_ENV_PATHS).map((path) => ({ path, env: true, secrets: [] })),
);

const fileDiffArb: fc.Arbitrary<Gen<FileDiff>> = pathArb.chain((p) =>
  fc
    .record({
      status: fc.constantFrom<"modified" | "deleted">("modified", "deleted"),
      hunks: fc.array(hunkArb(p.env ? ALL_NAMES : SENSITIVE_NAMES), { minLength: 1, maxLength: 2 }),
    })
    .map(({ status, hunks }) => ({
      value: makeFile(p.path, status, hunks.map((h) => h.value)),
      secrets: [...p.secrets, ...secretsOf(hunks)],
    })),
);

/** One non-PEM Secret of every category in a clean code file, never excluded. */
const catalogFile: fc.Arbitrary<Gen<FileDiff>> = fc
  .tuple(...[envLine(SENSITIVE_NAMES), inline(connection), inline(bearerLong), authLine, ...tokenPieces].map(kinded))
  .chain((parts) => hunkFrom(parts, noHeading))
  .map((h) => ({ value: makeFile(CATALOG_PATH, "modified", [h.value]), secrets: h.secrets }));

/** An `.env.example` File_Diff: plain-name values are Secrets only under Env_File rules. */
const envExampleFile: fc.Arbitrary<Gen<FileDiff>> = fc
  .record({
    path: fc.constantFrom(...ENV_EXAMPLE_PATHS),
    first: kinded(envLine(PLAIN_NAMES)),
    more: fc.array(kinded(envLine(ALL_NAMES)), { maxLength: 3 }),
    heading: fc.oneof(fc.constant(noHeading), envLine(PLAIN_NAMES)),
  })
  .chain(({ path, first, more, heading }) =>
    hunkFrom([first, ...more], heading).map((h) => ({
      value: makeFile(path, "modified", [h.value]),
      secrets: h.secrets,
    })),
  );

/** Commit message: a first line (Secret, PEM block, or filler), a blank line, a body. */
const messageArb: fc.Arbitrary<Piece> = fc
  .tuple(
    fc.oneof(
      { arbitrary: lineSecret(SENSITIVE_NAMES), weight: 4 },
      { arbitrary: pemPiece(true), weight: 1 },
      { arbitrary: pemPiece(false), weight: 1 },
      { arbitrary: fillerLine, weight: 1 },
    ),
    block(SENSITIVE_NAMES),
  )
  .map(([first, rest]) => ({
    lines: [...first.lines, "", ...linesOf(rest)],
    secrets: [...first.secrets, ...secretsOf(rest)],
  }));

function commitArb(required: fc.Arbitrary<Gen<FileDiff>[]>): fc.Arbitrary<Gen<ParsedCommit>> {
  return fc
    .record({
      sha: chars(HEX, 40, 40),
      message: messageArb,
      required,
      files: fc.array(fileDiffArb, { maxLength: 3 }),
    })
    .map(({ sha, message, required: req, files }) => {
      const all = [...req, ...files];
      return {
        value: {
          sha,
          parentShas: [],
          authorName: "Ada Example",
          authorEmail: "ada@example.com",
          authorDate: "Mon Jan 5 10:00:00 2026 +0000",
          message: message.lines.join("\n"),
          files: all.map((f) => f.value),
        },
        secrets: [...message.secrets, ...secretsOf(all)],
      };
    });
}

// --- Kiro files ------------------------------------------------------------

/** A benign or token-shaped file/spec name. */
function nameArb(benign: string[]): fc.Arbitrary<Gen<string>> {
  return fc.oneof(
    fc.constantFrom(...benign).map((value) => ({ value, secrets: [] })),
    tokenValue.map((t) => ({ value: t, secrets: [t] })),
  );
}

const optionalPiece = (arb: fc.Arbitrary<Piece>) => fc.option(arb, { nil: undefined });

const steeringArb: fc.Arbitrary<Gen<KiroFile>> = fc
  .record({
    base: nameArb(["product", "tech-notes"]),
    pattern: fc.option(nameArb(["src/**/*.ts"]), { nil: undefined }),
    title: optionalPiece(lineSecret(SENSITIVE_NAMES)),
    para: block(SENSITIVE_NAMES),
    rest: block(SENSITIVE_NAMES),
  })
  .map(({ base, pattern, title, para, rest }) => {
    const fm = pattern === undefined
      ? []
      : ["---", "inclusion: fileMatch", `fileMatchPattern: "${pattern.value}"`, "---"];
    const head = title === undefined ? [] : [`# ${title.lines[0] ?? ""}`, ""];
    return {
      value: {
        path: `.kiro/steering/${base.value}.md`,
        content: [...fm, ...head, ...linesOf(para), "", ...linesOf(rest)].join("\n"),
      },
      secrets: [...base.secrets, ...(pattern?.secrets ?? []), ...(title?.secrets ?? []), ...secretsOf(para), ...secretsOf(rest)],
    };
  });

const agentArb: fc.Arbitrary<Gen<KiroFile>> = fc
  .record({
    base: nameArb(["reel-director", "helper"]),
    title: optionalPiece(lineSecret(SENSITIVE_NAMES)),
    para: block(SENSITIVE_NAMES),
  })
  .map(({ base, title, para }) => {
    const head = title === undefined ? [] : [`# ${title.lines[0] ?? ""}`, ""];
    return {
      value: {
        path: `.kiro/agents/${base.value}.md`,
        content: ["---", "name: helper", "---", ...head, ...linesOf(para)].join("\n"),
      },
      secrets: [...base.secrets, ...(title?.secrets ?? []), ...secretsOf(para)],
    };
  });

/** JSON string literal with every ASCII letter written as a `\uXXXX` escape. */
function escapeLetters(s: string): string {
  const body = [...s]
    .map((c) =>
      /[A-Za-z]/.test(c)
        ? `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`
        : JSON.stringify(c).slice(1, -1),
    )
    .join("");
  return `"${body}"`;
}

/** Two-space-indented JSON; string values optionally letter-escaped. */
function toJson(value: unknown, escape: boolean, indent = ""): string {
  const inner = indent + "  ";
  if (typeof value === "string") return escape ? escapeLetters(value) : JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[\n${value.map((v) => inner + toJson(v, escape, inner)).join(",\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).map(
      ([k, v]) => `${inner}${JSON.stringify(k)}: ${toJson(v, escape, inner)}`,
    );
    return `{\n${entries.join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

const hookEntryArb: fc.Arbitrary<Gen<Record<string, unknown>>> = fc
  .record({
    name: lineSecret(SENSITIVE_NAMES),
    trigger: fc.constantFrom("PostFileSave", "UserPromptSubmit", "CustomTrigger"),
    matcher: optionalPiece(lineSecret(SENSITIVE_NAMES)),
    type: fc.constantFrom("command", "agent"),
    body: block(SENSITIVE_NAMES),
  })
  .map(({ name, trigger, matcher, type, body }) => {
    const text = linesOf(body).join("\n");
    const entry: Record<string, unknown> = { name: name.lines[0] ?? "", trigger };
    if (matcher !== undefined) entry["matcher"] = matcher.lines[0] ?? "";
    entry["action"] = type === "command" ? { type, command: text } : { type, prompt: text };
    return {
      value: entry,
      secrets: [...name.secrets, ...(matcher?.secrets ?? []), ...secretsOf(body)],
    };
  });

const hookFileArb: fc.Arbitrary<Gen<KiroFile>> = fc
  .record({
    base: nameArb(["on-save", "review"]),
    entries: fc.array(hookEntryArb, { minLength: 1, maxLength: 2 }),
    escape: fc.boolean(),
  })
  .map(({ base, entries, escape }) => ({
    value: {
      path: `.kiro/hooks/${base.value}.json`,
      content: toJson({ version: "v1", hooks: entries.map((e) => e.value) }, escape),
    },
    secrets: [...base.secrets, ...secretsOf(entries)],
  }));

const specArb: fc.Arbitrary<Gen<KiroFile[]>> = fc
  .record({
    name: nameArb(["reel-engine", "studio"]),
    intro: block(SENSITIVE_NAMES),
    title: lineSecret(SENSITIVE_NAMES),
    criteria: fc.array(lineSecret(SENSITIVE_NAMES), { minLength: 1, maxLength: 4 }),
    task: lineSecret(SENSITIVE_NAMES),
    taskBody: block(SENSITIVE_NAMES),
    design: block(SENSITIVE_NAMES),
  })
  .map(({ name, intro, title, criteria, task, taskBody, design }) => {
    const dir = `.kiro/specs/${name.value}`;
    const requirements = [
      "# Requirements Document", "", "## Introduction", "", ...linesOf(intro), "",
      `### Requirement 1: ${title.lines[0] ?? ""}`, "",
      "**User Story:** As a developer, I want reels, so that lorem.", "",
      "#### Acceptance Criteria", "",
      ...criteria.map((c, i) => `${i + 1}. ${c.lines[0] ?? ""}`),
    ];
    const tasks = [
      "# Implementation Plan", "",
      `- [x] 1. ${task.lines[0] ?? ""}`,
      ...linesOf(taskBody).map((l) => "  " + l),
      "- [ ] 2. lorem ipsum",
    ];
    const designDoc = ["# Design", "", "## Overview", "", ...linesOf(design)];
    return {
      value: [
        { path: `${dir}/requirements.md`, content: requirements.join("\n") },
        { path: `${dir}/tasks.md`, content: tasks.join("\n") },
        { path: `${dir}/design.md`, content: designDoc.join("\n") },
      ],
      secrets: [
        ...name.secrets, ...secretsOf(intro), ...title.secrets, ...secretsOf(criteria),
        ...task.secrets, ...secretsOf(taskBody), ...secretsOf(design),
      ],
    };
  });

// --- Scenario --------------------------------------------------------------

const scenario = fc
  .record({
    first: commitArb(fc.tuple(catalogFile, envExampleFile).map((t) => [...t])),
    more: fc.array(commitArb(fc.constant<Gen<FileDiff>[]>([])), { maxLength: 2 }),
    steering: fc.array(steeringArb, { maxLength: 2 }),
    agents: fc.array(agentArb, { maxLength: 1 }),
    hooks: fc.array(hookFileArb, { maxLength: 2 }),
    specs: fc.array(specArb, { maxLength: 1 }),
    source: lineSecret(SENSITIVE_NAMES),
    eol: fc.constantFrom("\n", "\r\n"),
  })
  .map(({ first, more, steering, agents, hooks, specs, source, eol }) => {
    const commits = [first, ...more];
    const kiro: Gen<KiroFile>[] = [
      ...steering, ...agents, ...hooks,
      ...specs.flatMap((s) => s.value.map((value) => ({ value, secrets: [] }))),
    ];
    return {
      commits: commits.map((c) => c.value),
      files: kiro.map((f) => ({ path: f.value.path, content: f.value.content.split("\n").join(eol) })),
      source: source.lines[0] ?? "",
      secrets: [
        ...secretsOf(commits), ...secretsOf(kiro), ...secretsOf(specs), ...source.secrets,
      ],
    };
  });

describe("redact → build → serialize (property)", () => {
  // Feature: core-parser-engine, Property 16: End-to-end no secret leaks into the manifest
  // **Validates: Requirements 20.9**
  it("leaves no generated Secret value in the serialized ReelFeedManifest", () => {
    fc.assert(
      fc.property(scenario, ({ commits, files, source, secrets }) => {
        const redactedCommits = redactCommits(commits);
        const redactedFiles = redactKiroFiles(files);
        const artifacts = parseRedactedArtifacts(redactedFiles.files);
        const manifest = buildReelFeed(redactedCommits.commits, artifacts, source, {
          maxCommitReels: Infinity,
        });
        const text = serializeReelFeed(manifest);

        for (const secret of secrets) {
          for (const form of new Set([secret, JSON.stringify(secret).slice(1, -1)])) {
            expect(text.includes(form), `leaked ${JSON.stringify(form)}`).toBe(false);
          }
        }
        const validated = validateReelFeed(manifest);
        expect(validated.ok ? [] : validated.errors).toEqual([]);
        // Non-vacuity: the clean catalog File_Diff always reaches a code scene.
        expect(text).toContain(CATALOG_PATH);
      }),
      { numRuns: 100 },
    );
  });
});
