// Property-based test: any single schema violation injected into a valid
// ReelFeedManifest is rejected with a Validation_Error pointing at it.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  CODE_STEP_KEYS,
  COMPOSITION_DEFAULTS,
  COMPOSITION_KEYS,
  GENERATOR_NAME,
  HOOK_ACTION_TYPES,
  MANIFEST_KEYS,
  MAX_NARRATION_LENGTH,
  REEL_KEYS,
  REEL_KINDS,
  REEL_MODES,
  SCENE_KEYS,
  SCENE_KINDS,
  SCHEMA_VERSION,
  parseReelFeedJson,
  validateReelFeed,
} from "../../src/schema";
import type {
  CodeStep,
  Reel,
  ReelFeedManifest,
  ReelMode,
  Scene,
  ValidateResult,
  ValidationErrorCode,
} from "../../src/schema";
import { MAX_WINDOW_LINES } from "../../src/diff";
import { redactSecrets } from "../../src/redact";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** True when the Secret_Redactor leaves `text` unchanged (path-aware, as the validator checks). */
function isStable(text: string, path?: string): boolean {
  const result = redactSecrets(text, path === undefined ? undefined : { path });
  return result.ok && result.text === text;
}

type Token = string | number;

/** RFC 6901 JSON Pointer, written independently of the validator's helper. */
function pointer(tokens: readonly Token[]): string {
  return tokens.map((t) => "/" + String(t).replace(/~/g, "~0").replace(/\//g, "~1")).join("");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

function getAt(root: Json, tokens: readonly Token[]): Json {
  let node = root;
  for (const t of tokens) node = node[t];
  return node;
}

/** Sets an own enumerable data property (safe even for keys like `__proto__`). */
function setAt(root: Json, tokens: readonly Token[], value: unknown): unknown {
  if (tokens.length === 0) return value;
  const parent = getAt(root, tokens.slice(0, -1));
  Object.defineProperty(parent, String(tokens[tokens.length - 1]), {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return root;
}

function deleteAt(root: Json, tokens: readonly Token[]): unknown {
  const parent = getAt(root, tokens.slice(0, -1));
  delete parent[tokens[tokens.length - 1] as string];
  return root;
}

// ---------------------------------------------------------------------------
// Generator of valid ReelFeedManifests (local to this file)
// ---------------------------------------------------------------------------

/** Benign alphabet: no `=` / `:`; `~` and `/` exercise JSON Pointer escaping. */
const CHARS = [..."abcxyz019 -_./~", '"', "\\", "\n", "é", "😀"];
const charArb = fc.constantFrom(...CHARS);

/** A redaction-stable string; `path` enables Env_File rules for code lines. */
const benign = (maxLength = 15, path?: string): fc.Arbitrary<string> =>
  fc.string({ unit: charArb, maxLength }).filter((s) => isStable(s, path));

const opt = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> =>
  fc.option(arb, { nil: undefined });

const INCLUSION_MODES = ["always", "fileMatch", "manual", "auto", "unknown"] as const;

function compact(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

const codeStepArb = (path: string | undefined): fc.Arbitrary<CodeStep> =>
  fc
    .record({
      code: fc.array(benign(15, path), { maxLength: MAX_WINDOW_LINES }),
      startLine: fc.integer({ min: 0, max: 10_000 }),
    })
    .map(({ code, startLine }) => ({ code, startLine }));

const sceneArb = (mode: ReelMode): fc.Arbitrary<Scene> =>
  opt(benign(20)).chain((path) =>
    fc
      .record({
        kind: fc.constantFrom(...SCENE_KINDS),
        durationInFrames: fc.integer({ min: 1, max: 10_000 }),
        title: opt(benign()),
        text: opt(benign()),
        summary: opt(benign()),
        language: opt(benign(8)),
        before: opt(codeStepArb(path)),
        after: opt(codeStepArb(path)),
        criteria: opt(fc.array(benign(), { maxLength: 3 })),
        completedTasks: opt(fc.integer({ min: 0, max: 100 })),
        totalTasks: opt(fc.integer({ min: 0, max: 100 })),
        inclusion: opt(fc.constantFrom(...INCLUSION_MODES)),
        fileMatchPattern: opt(benign()),
        trigger: opt(benign()),
        matcher: opt(benign()),
        actionType: opt(fc.constantFrom(...HOOK_ACTION_TYPES)),
        command: opt(benign()),
        prompt: opt(benign()),
        narration: mode === "narrated" ? opt(benign(40)) : fc.constant(undefined),
      })
      .map((fields) => compact({ ...fields, path }) as unknown as Scene),
  );

const reelArb = (mode: ReelMode): fc.Arbitrary<Reel> =>
  fc
    .record({
      id: benign(10),
      kind: fc.constantFrom(...REEL_KINDS),
      title: benign(),
      scenes: fc.array(sceneArb(mode), { minLength: 1, maxLength: 3 }),
    })
    .map(({ id, kind, title, scenes }) => ({
      id,
      kind,
      title,
      durationInFrames: scenes.reduce((sum, s) => sum + s.durationInFrames, 0),
      scenes,
    }));

const manifestArb: fc.Arbitrary<ReelFeedManifest> = fc
  .constantFrom<ReelMode>(...REEL_MODES)
  .chain((mode) =>
    fc
      .record({
        source: benign(30),
        reels: fc.uniqueArray(reelArb(mode), { selector: (r) => r.id, maxLength: 4 }),
      })
      .map(({ source, reels }) => ({
        schemaVersion: SCHEMA_VERSION,
        mode,
        generator: GENERATOR_NAME,
        composition: { ...COMPOSITION_DEFAULTS },
        source,
        reels,
      })),
  );

// ---------------------------------------------------------------------------
// Locations of a manifest: every schema object and field, with its role
// ---------------------------------------------------------------------------

type ValueType = "string" | "number" | "array" | "object";
type ObjectKind = "manifest" | "composition" | "reel" | "scene" | "codeStep";

interface Loc {
  tokens: readonly Token[];
  role: string;
  type: ValueType;
  objectKind?: ObjectKind;
}

const KNOWN_KEYS: Record<ObjectKind, readonly string[]> = {
  manifest: MANIFEST_KEYS,
  composition: COMPOSITION_KEYS,
  reel: REEL_KEYS,
  scene: SCENE_KEYS,
  codeStep: CODE_STEP_KEYS,
};

const SCENE_FIELD_TYPES: Record<string, ValueType> = {
  kind: "string",
  durationInFrames: "number",
  title: "string",
  text: "string",
  summary: "string",
  path: "string",
  language: "string",
  before: "object",
  after: "object",
  criteria: "array",
  completedTasks: "number",
  totalTasks: "number",
  inclusion: "string",
  fileMatchPattern: "string",
  trigger: "string",
  matcher: "string",
  actionType: "string",
  command: "string",
  prompt: "string",
  narration: "string",
};

const REQUIRED_ROLES: ReadonlySet<string> = new Set([
  ...MANIFEST_KEYS.map((k) => `manifest.${k}`),
  "composition.field",
  ...REEL_KEYS.map((k) => `reel.${k}`),
  "scene.kind",
  "scene.durationInFrames",
  "codeStep.code",
  "codeStep.startLine",
]);

function locations(m: ReelFeedManifest): Loc[] {
  const out: Loc[] = [];
  const add = (tokens: Token[], role: string, type: ValueType, objectKind?: ObjectKind): void => {
    out.push({ tokens, role, type, objectKind });
  };
  add([], "manifest", "object", "manifest");
  add(["schemaVersion"], "manifest.schemaVersion", "number");
  add(["mode"], "manifest.mode", "string");
  add(["generator"], "manifest.generator", "string");
  add(["composition"], "manifest.composition", "object", "composition");
  for (const key of COMPOSITION_KEYS) add(["composition", key], "composition.field", "number");
  add(["source"], "manifest.source", "string");
  add(["reels"], "manifest.reels", "array");
  m.reels.forEach((reel, i) => {
    const r: Token[] = ["reels", i];
    add(r, "reel", "object", "reel");
    add([...r, "id"], "reel.id", "string");
    add([...r, "kind"], "reel.kind", "string");
    add([...r, "title"], "reel.title", "string");
    add([...r, "durationInFrames"], "reel.durationInFrames", "number");
    add([...r, "scenes"], "reel.scenes", "array");
    reel.scenes.forEach((scene, j) => {
      const s: Token[] = [...r, "scenes", j];
      add(s, "scene", "object", "scene");
      for (const key of Object.keys(scene)) {
        const isStep = key === "before" || key === "after";
        add([...s, key], `scene.${key}`, SCENE_FIELD_TYPES[key]!, isStep ? "codeStep" : undefined);
        if (isStep) {
          const step = (scene as unknown as Record<string, CodeStep>)[key]!;
          add([...s, key, "code"], "codeStep.code", "array");
          add([...s, key, "startLine"], "codeStep.startLine", "number");
          step.code.forEach((_, k) => add([...s, key, "code", k], "codeLine", "string"));
        }
        if (key === "criteria") {
          scene.criteria!.forEach((_, k) => add([...s, key, k], "criterion", "string"));
        }
      }
    });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Violation catalog
// ---------------------------------------------------------------------------

interface Violation {
  name: string;
  /** JSON Pointer of the violated value. */
  path: string;
  /** Validation_Error code expected at `path`. */
  code: ValidationErrorCode;
  apply: (root: Json) => unknown;
}

const setViolation = (
  name: string,
  tokens: readonly Token[],
  code: ValidationErrorCode,
  value: unknown,
): Violation => ({ name, path: pointer(tokens), code, apply: (root) => setAt(root, tokens, value) });

// Secret fixtures, split so no complete secret literal appears in the source.
const PEM_BODY = "MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu";
const SECRETS = [
  "AKIA" + "ABCD1234EFGH5678",
  "ghp_" + "Ab1".repeat(7),
  "sk-" + "a1B2_c3-".repeat(3),
  `-----BEGIN PRIVATE KEY-----\n${PEM_BODY}\n-----END PRIVATE KEY-----`,
  `-----BEGIN RSA PRIVATE KEY-----\n${PEM_BODY}\n`, // unterminated: redactor fails
];
const secretArb = fc
  .tuple(fc.constantFrom(...SECRETS), fc.constantFrom("", "note ", "x\n"))
  .map(([secret, prefix]) => prefix + secret);

const WRONG_VALUES: Record<ValueType, readonly unknown[]> = {
  string: [42, true, null, [], {}],
  number: ["7", true, null, [], {}],
  array: ["x", 3, null, {}],
  object: ["x", 3, null, []],
};

const finiteDouble = fc.double({ noNaN: true, noDefaultInfinity: true });
const nonInteger = finiteDouble.filter((x) => !Number.isInteger(x));
const badDurationArb = fc.oneof(
  fc.integer({ min: -1_000_000, max: 0 }),
  nonInteger,
  fc.constantFrom(2 ** 53, 1e21, Number.MAX_VALUE),
);
const badCountArb = fc.oneof(
  fc.integer({ min: -1_000_000, max: -1 }),
  nonInteger,
  fc.constant(2 ** 53),
);

const badEnum = (allowed: readonly string[]): fc.Arbitrary<string> =>
  benign(12).filter((s) => !allowed.includes(s));

const unknownKeyArb = (kind: ObjectKind): fc.Arbitrary<string> =>
  benign(10).filter((k) => !KNOWN_KEYS[kind].includes(k) && k !== "__proto__");

function violationArb(m: ReelFeedManifest): fc.Arbitrary<Violation> {
  const locs = locations(m);
  const of = (pred: (l: Loc) => boolean): Loc[] => locs.filter(pred);
  const cands: fc.Arbitrary<Violation>[] = [];
  const pick = (list: Loc[], f: (l: Loc) => fc.Arbitrary<Violation>): void => {
    if (list.length > 0) cands.push(fc.constantFrom(...list).chain(f));
  };
  const scenes = of((l) => l.role === "scene");

  // Missing required field: reported where the field would sit.
  pick(of((l) => REQUIRED_ROLES.has(l.role)), (l) =>
    fc.constant<Violation>({
      name: "missing-field",
      path: pointer(l.tokens),
      code: "missing-field",
      apply: (root) => deleteAt(root, l.tokens),
    }),
  );

  // Wrong type (composition fields report invalid-composition instead, below).
  pick(of((l) => l.role !== "composition.field"), (l) =>
    fc.constantFrom(...WRONG_VALUES[l.type]).map((v) => setViolation("wrong-type", l.tokens, "wrong-type", v)),
  );

  // Unknown extra key, reported at the key's own (escaped) path.
  pick(of((l) => l.objectKind !== undefined), (l) =>
    unknownKeyArb(l.objectKind!).map((key) => setViolation("unknown-field", [...l.tokens, key], "unknown-field", 1)),
  );

  // Secret in a key: reported at the parent object's path.
  pick(of((l) => l.objectKind !== undefined), (l) =>
    secretArb.map<Violation>((key) => ({
      name: "secret-key",
      path: pointer(l.tokens),
      code: "unredacted-secret",
      apply: (root) => setAt(root, [...l.tokens, key], "x"),
    })),
  );

  // Secret in any string value.
  pick(of((l) => l.type === "string"), (l) =>
    secretArb.map((s) => setViolation("secret-value", l.tokens, "unredacted-secret", s)),
  );

  // Wrong schemaVersion.
  cands.push(
    fc
      .oneof(fc.integer(), finiteDouble)
      .filter((v) => v !== SCHEMA_VERSION)
      .map((v) => setViolation("schema-version", ["schemaVersion"], "unknown-schema-version", v)),
  );

  // Bad mode / generator values.
  cands.push(badEnum(REEL_MODES).map((v) => setViolation("bad-mode", ["mode"], "invalid-value", v)));
  cands.push(
    benign(12)
      .filter((v) => v !== GENERATOR_NAME)
      .map((v) => setViolation("bad-generator", ["generator"], "invalid-value", v)),
  );

  // Composition value other than the defaults (any type).
  pick(of((l) => l.role === "composition.field"), (l) => {
    const key = l.tokens[1] as keyof typeof COMPOSITION_DEFAULTS;
    return fc
      .oneof(
        fc.integer(),
        finiteDouble,
        benign(),
        fc.boolean(),
        fc.constantFrom<unknown>(null, [], {}),
      )
      .filter((v) => v !== COMPOSITION_DEFAULTS[key])
      .map((v) => setViolation("bad-composition", l.tokens, "invalid-composition", v));
  });

  // Unknown reel kind.
  pick(of((l) => l.role === "reel.kind"), (l) =>
    badEnum(REEL_KINDS).map((v) => setViolation("reel-kind", l.tokens, "unknown-reel-kind", v)),
  );

  // Duplicate reel id: the later reel copies an earlier reel's id.
  if (m.reels.length >= 2) {
    const n = m.reels.length;
    cands.push(
      fc
        .tuple(fc.nat(n - 1), fc.nat(n - 1))
        .filter(([a, b]) => a !== b)
        .map(([a, b]) => {
          const [i, j] = a < b ? [a, b] : [b, a];
          return setViolation("duplicate-id", ["reels", j, "id"], "duplicate-reel-id", m.reels[i]!.id);
        }),
    );
  }

  // Non-positive / non-integer / unsafe duration on a reel or scene.
  pick(of((l) => l.role === "reel.durationInFrames" || l.role === "scene.durationInFrames"), (l) =>
    badDurationArb.map((v) => setViolation("bad-duration", l.tokens, "invalid-duration", v)),
  );

  // Reel duration that is a positive integer but not the scene sum.
  pick(of((l) => l.role === "reel.durationInFrames"), (l) => {
    const sum = getAt(m, l.tokens) as number;
    return fc
      .integer({ min: 1, max: 1_000 })
      .chain((d) => fc.constantFrom(sum + d, sum - d))
      .filter((v) => v >= 1)
      .map((v) => setViolation("duration-mismatch", l.tokens, "duration-mismatch", v));
  });

  // Code step longer than Max_Window_Lines.
  pick(scenes, (l) => {
    const scene = getAt(m, l.tokens) as Scene;
    const envPath = typeof scene.path === "string" ? scene.path : undefined;
    return fc
      .record({
        side: fc.constantFrom("before", "after"),
        code: fc.array(benign(8, envPath), {
          minLength: MAX_WINDOW_LINES + 1,
          maxLength: MAX_WINDOW_LINES + 12,
        }),
        startLine: fc.nat(1_000),
      })
      .map<Violation>(({ side, code, startLine }) => ({
        name: "code-step-too-long",
        path: pointer([...l.tokens, side, "code"]),
        code: "code-step-too-long",
        apply: (root) => setAt(root, [...l.tokens, side], { code, startLine }),
      }));
  });

  // Narration rules depend on the manifest mode.
  if (m.mode === "deterministic") {
    pick(scenes, (l) =>
      benign(20).map((text) =>
        setViolation("narration-deterministic", [...l.tokens, "narration"], "narration-in-deterministic-mode", text),
      ),
    );
  } else {
    pick(scenes, (l) =>
      fc
        .string({
          unit: fc.constantFrom(..."abc xyz"),
          minLength: MAX_NARRATION_LENGTH + 1,
          maxLength: MAX_NARRATION_LENGTH + 60,
        })
        .filter((s) => isStable(s))
        .map((text) => setViolation("narration-too-long", [...l.tokens, "narration"], "narration-too-long", text)),
    );
  }

  // Unknown scene kind / inclusion / actionType.
  pick(of((l) => l.role === "scene.kind"), (l) =>
    badEnum(SCENE_KINDS).map((v) => setViolation("scene-kind", l.tokens, "invalid-value", v)),
  );
  pick(scenes, (l) =>
    badEnum(INCLUSION_MODES).map((v) => setViolation("inclusion", [...l.tokens, "inclusion"], "invalid-value", v)),
  );
  pick(scenes, (l) =>
    badEnum(HOOK_ACTION_TYPES).map((v) =>
      setViolation("action-type", [...l.tokens, "actionType"], "invalid-value", v),
    ),
  );

  // Negative / non-integer task counts and start lines.
  pick(scenes, (l) =>
    fc
      .tuple(fc.constantFrom("completedTasks", "totalTasks"), badCountArb)
      .map(([field, v]) => setViolation("bad-count", [...l.tokens, field], "invalid-value", v)),
  );
  pick(of((l) => l.role === "codeStep.startLine"), (l) =>
    badCountArb.map((v) => setViolation("bad-start-line", l.tokens, "invalid-value", v)),
  );

  return fc.oneof(...cands);
}

const caseArb = manifestArb.chain((manifest) =>
  violationArb(manifest).map((violation) => ({ manifest, violation })),
);

/** Asserts rejection with an error of the expected code at the violated path. */
function expectPointed(result: ValidateResult, v: Violation): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.errors.length).toBeGreaterThan(0);
  const hit = result.errors.some((e) => e.path === v.path && e.code === v.code);
  expect(
    hit,
    `${v.name}: expected ${v.code} at ${JSON.stringify(v.path)}, got ${JSON.stringify(
      result.errors.map((e) => ({ path: e.path, code: e.code })),
    )}`,
  ).toBe(true);
}

// ---------------------------------------------------------------------------
// Property 20
// ---------------------------------------------------------------------------

describe("validateReelFeed single-violation rejection (property)", () => {
  it("secret fixtures are not redaction-stable", () => {
    for (const s of SECRETS) expect(isStable(s)).toBe(false);
  });

  // Feature: core-parser-engine, Property 20: A single schema violation is always rejected
  // **Validates: Requirements 22.11**
  it("rejects a valid manifest with one injected violation, pointing at the violated value", () => {
    fc.assert(
      fc.property(caseArb, ({ manifest, violation }) => {
        // Sanity: the unmutated manifest validates, in memory and through JSON.
        expect(validateReelFeed(manifest).ok).toBe(true);
        expect(parseReelFeedJson(JSON.stringify(manifest)).ok).toBe(true);

        const mutated = violation.apply(structuredClone(manifest));
        expectPointed(validateReelFeed(mutated), violation);
        expectPointed(parseReelFeedJson(JSON.stringify(mutated)), violation);
      }),
      { numRuns: 100 },
    );
  });
});
