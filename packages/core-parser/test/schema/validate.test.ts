// Unit tests for the Reel_Feed_Validator (Requirements 22.4–22.10).
import { describe, it, expect } from "vitest";
import {
  GENERATOR_NAME,
  MAX_NARRATION_LENGTH,
  MAX_VALIDATION_ERRORS,
  SCHEMA_VERSION,
  escapePointerToken,
  parseReelFeedJson,
  serializeReelFeed,
  validateReelFeed,
} from "../../src/schema";
import type { ReelFeedManifest, ValidateResult, ValidationError } from "../../src/schema";

/** A small valid manifest: one reel with a `problem` scene and a `code` scene. */
function makeManifest(): ReelFeedManifest {
  return {
    schemaVersion: SCHEMA_VERSION,
    mode: "deterministic",
    generator: GENERATOR_NAME,
    composition: { width: 1080, height: 1920, fps: 30 },
    source: "git:HEAD",
    reels: [
      {
        id: "commit-magic-move-1",
        kind: "commit-magic-move",
        title: "Fix the parser",
        durationInFrames: 90,
        scenes: [
          { kind: "problem", durationInFrames: 30, title: "Bug", text: "fix: parser" },
          {
            kind: "code",
            durationInFrames: 60,
            path: "src/a.ts",
            language: "typescript",
            before: { code: ["const a = 1;"], startLine: 1 },
            after: { code: ["const a = 2;"], startLine: 1 },
          },
        ],
      },
    ],
  };
}

/** Loosely typed copy of the fixture, for injecting schema violations. */
function makeRaw(): Record<string, any> {
  return makeManifest() as unknown as Record<string, any>;
}

/** Returns the errors of a failed result (fails the test on success). */
function errorsOf(result: ValidateResult): ValidationError[] {
  expect(result.ok).toBe(false);
  return result.ok ? [] : result.errors;
}

/** `[path, code]` pairs of a failed result. */
function pairs(value: unknown): [string, string][] {
  return errorsOf(validateReelFeed(value)).map((e) => [e.path, e.code]);
}

/** A GitHub-token-shaped string the Secret_Redactor masks. */
const SECRET = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2";

describe("validateReelFeed: success", () => {
  it("accepts a valid manifest and returns a fresh deep-equal copy", () => {
    const input = makeManifest();
    const result = validateReelFeed(input);
    expect(result).toEqual({ ok: true, manifest: input });
    if (!result.ok) return;
    expect(result.manifest).not.toBe(input);
    expect(result.manifest.reels).not.toBe(input.reels);
    expect(result.manifest.reels[0]!.scenes[1]!.before).not.toBe(input.reels[0]!.scenes[1]!.before);
    result.manifest.reels[0]!.title = "changed";
    expect(input.reels[0]!.title).toBe("Fix the parser");
  });

  it("accepts the serializer output through parseReelFeedJson", () => {
    const manifest = makeManifest();
    expect(parseReelFeedJson(serializeReelFeed(manifest))).toEqual({ ok: true, manifest });
  });
});

describe("validateReelFeed: error codes", () => {
  it("invalid-json: parseReelFeedJson rejects non-JSON text with one error at ''", () => {
    for (const text of ["", "{", "{\"a\":1,}", "undefined", "NaN"]) {
      const errors = errorsOf(parseReelFeedJson(text));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatchObject({ path: "", code: "invalid-json" });
    }
  });

  it("invalid-input: a value whose inspection throws is reported at ''", () => {
    const hostile = new Proxy(
      {},
      {
        getOwnPropertyDescriptor() {
          throw new Error("trap");
        },
      },
    );
    let result: ValidateResult | undefined;
    expect(() => {
      result = validateReelFeed(hostile);
    }).not.toThrow();
    expect(errorsOf(result!).map((e) => [e.path, e.code])).toEqual([["", "invalid-input"]]);
  });

  it("wrong-type: non-object roots and mistyped fields", () => {
    for (const root of [null, undefined, 1, "x", [], true]) {
      expect(pairs(root)).toEqual([["", "wrong-type"]]);
    }
    const m = makeRaw();
    m.schemaVersion = "1";
    m.source = 5;
    m.reels[0].scenes = {};
    expect(pairs(m)).toEqual([
      ["/schemaVersion", "wrong-type"],
      ["/source", "wrong-type"],
      ["/reels/0/scenes", "wrong-type"],
    ]);
  });

  it("wrong-type: getters are reported and never invoked", () => {
    const m = makeRaw();
    let calls = 0;
    Object.defineProperty(m, "source", {
      enumerable: true,
      get() {
        calls++;
        return "git:HEAD";
      },
    });
    expect(pairs(m)).toEqual([["/source", "wrong-type"]]);
    expect(calls).toBe(0);
  });

  it("missing-field: reported at the path where the field would sit", () => {
    const m = makeRaw();
    delete m.reels[0].kind;
    m.reels[0].title = 7;
    delete m.reels[0].scenes[1].kind;
    delete m.reels[0].scenes[1].before.startLine;
    expect(pairs(m)).toEqual([
      ["/reels/0/kind", "missing-field"],
      ["/reels/0/title", "wrong-type"],
      ["/reels/0/scenes/1/kind", "missing-field"],
      ["/reels/0/scenes/1/before/startLine", "missing-field"],
    ]);
  });

  it("unknown-field: reported after the known fields, with escaped pointer tokens", () => {
    const m = makeRaw();
    m["a/b~c"] = 1;
    m.source = 5;
    m.reels[0].scenes[0].extra = true;
    expect(pairs(m)).toEqual([
      ["/source", "wrong-type"],
      ["/reels/0/scenes/0/extra", "unknown-field"],
      ["/a~1b~0c", "unknown-field"],
    ]);
  });

  it("invalid-value: mode, generator, scene kind, startLine, enums", () => {
    const m = makeRaw();
    m.mode = "loud";
    m.generator = "other";
    m.reels[0].scenes[0].kind = "bogus";
    m.reels[0].scenes[1].before.startLine = -1;
    m.reels[0].scenes[1].actionType = "shell";
    expect(pairs(m)).toEqual([
      ["/mode", "invalid-value"],
      ["/generator", "invalid-value"],
      ["/reels/0/scenes/0/kind", "invalid-value"],
      ["/reels/0/scenes/1/before/startLine", "invalid-value"],
      ["/reels/0/scenes/1/actionType", "invalid-value"],
    ]);
  });

  it("unknown-schema-version", () => {
    const m = makeRaw();
    m.schemaVersion = 2;
    expect(pairs(m)).toEqual([["/schemaVersion", "unknown-schema-version"]]);
  });

  it("unknown-reel-kind", () => {
    const m = makeRaw();
    m.reels[0].kind = "blooper-reel";
    expect(pairs(m)).toEqual([["/reels/0/kind", "unknown-reel-kind"]]);
  });

  it("invalid-composition: any value other than the Composition_Defaults", () => {
    const m = makeRaw();
    m.composition.width = 1920;
    m.composition.fps = "30";
    expect(pairs(m)).toEqual([
      ["/composition/width", "invalid-composition"],
      ["/composition/fps", "invalid-composition"],
    ]);
  });

  it("duplicate-reel-id: reported on the later reel", () => {
    const m = makeRaw();
    m.reels.push(structuredClone(m.reels[0]));
    expect(pairs(m)).toEqual([["/reels/1/id", "duplicate-reel-id"]]);
  });

  it("invalid-duration: non-positive or non-integer durations", () => {
    for (const bad of [0, -3, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const m = makeRaw();
      m.reels[0].durationInFrames = bad;
      expect(pairs(m)).toEqual([["/reels/0/durationInFrames", "invalid-duration"]]);
    }
    const m = makeRaw();
    m.reels[0].scenes[0].durationInFrames = 0;
    expect(pairs(m)).toEqual([["/reels/0/scenes/0/durationInFrames", "invalid-duration"]]);
  });

  it("duration-mismatch: at the reel duration, before scene errors", () => {
    const m = makeRaw();
    m.reels[0].durationInFrames = 91;
    m.reels[0].scenes[0].title = 5;
    expect(pairs(m)).toEqual([
      ["/reels/0/durationInFrames", "duration-mismatch"],
      ["/reels/0/scenes/0/title", "wrong-type"],
    ]);
  });

  it("code-step-too-long: more than 28 lines", () => {
    const ok = makeRaw();
    ok.reels[0].scenes[1].before.code = Array.from({ length: 28 }, (_, i) => `line ${i}`);
    expect(validateReelFeed(ok).ok).toBe(true);
    const m = makeRaw();
    m.reels[0].scenes[1].after.code = Array.from({ length: 29 }, (_, i) => `line ${i}`);
    expect(pairs(m)).toEqual([["/reels/0/scenes/1/after/code", "code-step-too-long"]]);
  });
});

describe("validateReelFeed: narration mode rules", () => {
  it("accepts narration of up to 500 characters in narrated mode", () => {
    const m = makeRaw();
    m.mode = "narrated";
    m.reels[0].scenes[0].narration = "n".repeat(MAX_NARRATION_LENGTH);
    m.reels[0].scenes[1].narration = "";
    expect(validateReelFeed(m)).toEqual({ ok: true, manifest: m });
  });

  it("narration-too-long: more than 500 characters in narrated mode", () => {
    const m = makeRaw();
    m.mode = "narrated";
    m.reels[0].scenes[1].narration = "n".repeat(MAX_NARRATION_LENGTH + 1);
    expect(pairs(m)).toEqual([["/reels/0/scenes/1/narration", "narration-too-long"]]);
  });

  it("wrong-type: non-string narration in narrated mode", () => {
    const m = makeRaw();
    m.mode = "narrated";
    m.reels[0].scenes[0].narration = 42;
    expect(pairs(m)).toEqual([["/reels/0/scenes/0/narration", "wrong-type"]]);
  });

  it("narration-in-deterministic-mode: any narration field, without a length error", () => {
    const m = makeRaw();
    m.reels[0].scenes[0].narration = "hello";
    m.reels[0].scenes[1].narration = "n".repeat(MAX_NARRATION_LENGTH + 1);
    expect(pairs(m)).toEqual([
      ["/reels/0/scenes/0/narration", "narration-in-deterministic-mode"],
      ["/reels/0/scenes/1/narration", "narration-in-deterministic-mode"],
    ]);
  });
});

describe("validateReelFeed: unredacted-secret", () => {
  it("reports the value's path and omits the value from the message", () => {
    const m = makeRaw();
    m.reels[0].title = `token ${SECRET}`;
    m.reels[0].scenes[1].after.code = ["const a = 2;", `const t = "${SECRET}";`];
    const errors = errorsOf(validateReelFeed(m));
    expect(errors.map((e) => [e.path, e.code])).toEqual([
      ["/reels/0/title", "unredacted-secret"],
      ["/reels/0/scenes/1/after/code/1", "unredacted-secret"],
    ]);
    expect(JSON.stringify(errors)).not.toContain(SECRET);
  });

  it("applies Env_File rules to code lines of a scene whose path is an Env_File", () => {
    const env = makeRaw();
    env.reels[0].scenes[1].path = "config/.env";
    env.reels[0].scenes[1].before.code = ["FOO=bar"];
    const errors = errorsOf(validateReelFeed(env));
    expect(errors.map((e) => [e.path, e.code])).toEqual([
      ["/reels/0/scenes/1/before/code/0", "unredacted-secret"],
    ]);
    expect(JSON.stringify(errors)).not.toContain("bar");

    const plain = makeRaw();
    plain.reels[0].scenes[1].before.code = ["FOO=bar"];
    expect(validateReelFeed(plain).ok).toBe(true);
  });

  it("reports a secret-bearing unknown key at the object path without the key", () => {
    const m = makeRaw();
    m.reels[0][SECRET] = 1;
    const errors = errorsOf(validateReelFeed(m));
    expect(errors.map((e) => [e.path, e.code])).toEqual([["/reels/0", "unredacted-secret"]]);
    expect(JSON.stringify(errors)).not.toContain(SECRET);
  });
});

describe("validateReelFeed: ordering, limits, robustness", () => {
  it("reports errors depth-first in canonical document order", () => {
    const m = makeRaw();
    m.extra = 1;
    m.reels[0].scenes[1].before.startLine = -1;
    m.reels[0].title = 5;
    m.composition.fps = 60;
    m.schemaVersion = 2;
    expect(pairs(m)).toEqual([
      ["/schemaVersion", "unknown-schema-version"],
      ["/composition/fps", "invalid-composition"],
      ["/reels/0/title", "wrong-type"],
      ["/reels/0/scenes/1/before/startLine", "invalid-value"],
      ["/extra", "unknown-field"],
    ]);
  });

  it("caps the error list at 100", () => {
    const m = makeRaw();
    const reel = m.reels[0];
    m.reels = Array.from({ length: 150 }, () => ({ ...structuredClone(reel), id: 5 }));
    const errors = errorsOf(validateReelFeed(m));
    expect(errors).toHaveLength(MAX_VALIDATION_ERRORS);
    expect(errors[0]).toMatchObject({ path: "/reels/0/id", code: "wrong-type" });
    expect(errors[MAX_VALIDATION_ERRORS - 1]).toMatchObject({ path: "/reels/99/id" });
  });

  it("never throws on hostile or cyclic values", () => {
    const cyclic = makeRaw();
    cyclic.reels[0].scenes[0].self = cyclic;
    const values: unknown[] = [Symbol("s"), () => 1, new Map(), cyclic, Object.create(null)];
    for (const value of values) {
      expect(() => validateReelFeed(value)).not.toThrow();
      expect(validateReelFeed(value).ok).toBe(false);
    }
    expect(pairs(cyclic)).toEqual([["/reels/0/scenes/0/self", "unknown-field"]]);
  });

  it("never echoes input values in messages", () => {
    const m = makeRaw();
    m.source = { marker: "VALUE-MARKER" };
    m.mode = "VALUE-MARKER";
    const errors = errorsOf(validateReelFeed(m));
    for (const error of errors) expect(error.message).not.toContain("VALUE-MARKER");
  });
});

describe("escapePointerToken", () => {
  it("escapes ~ as ~0 and / as ~1 (RFC 6901)", () => {
    expect(escapePointerToken("plain")).toBe("plain");
    expect(escapePointerToken("a/b~c")).toBe("a~1b~0c");
    expect(escapePointerToken("~1")).toBe("~01");
    expect(escapePointerToken("")).toBe("");
  });
});
