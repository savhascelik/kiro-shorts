// Unit tests for the canonical ReelFeedManifest serializer (Requirement 22.1).
import { describe, it, expect } from "vitest";
import {
  CODE_STEP_KEYS,
  COMPOSITION_KEYS,
  GENERATOR_NAME,
  MANIFEST_KEYS,
  REEL_KEYS,
  SCENE_KEYS,
  SCHEMA_VERSION,
  parseReelFeedJson,
  serializeReelFeed,
} from "../../src/schema";
import type { ReelFeedManifest } from "../../src/schema";

/** A small valid manifest, built with keys in canonical order. */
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
            after: { code: ["const a = 2;", "const b = \"q\\t\";"], startLine: 1 },
          },
        ],
      },
    ],
  };
}

/** Rebuilds `value` with every object's keys inserted in reverse order. */
function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).reverse()) {
      out[key] = reverseKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

describe("serializeReelFeed", () => {
  it("equals JSON.stringify of the canonical object plus one newline", () => {
    const manifest = makeManifest();
    expect(serializeReelFeed(manifest)).toBe(JSON.stringify(manifest, null, 2) + "\n");
  });

  it("writes keys in schema order regardless of insertion order", () => {
    const canonical = makeManifest();
    const reversed = reverseKeys(canonical) as ReelFeedManifest;
    expect(Object.keys(reversed)[0]).toBe("reels");
    expect(serializeReelFeed(reversed)).toBe(JSON.stringify(canonical, null, 2) + "\n");
  });

  it("orders every object's keys per the canonical key lists", () => {
    const text = serializeReelFeed(reverseKeys(makeManifest()) as ReelFeedManifest);
    const parsed = JSON.parse(text) as {
      composition: object;
      reels: { scenes: { before?: object }[] }[];
    };
    expect(Object.keys(parsed)).toEqual([...MANIFEST_KEYS]);
    expect(Object.keys(parsed.composition)).toEqual([...COMPOSITION_KEYS]);
    // `persona` is optional (narrated only) and absent from this fixture.
    expect(Object.keys(parsed.reels[0]!)).toEqual(REEL_KEYS.filter((k) => k !== "persona"));
    const codeSceneKeys = Object.keys(parsed.reels[0]!.scenes[1]!);
    const expected = SCENE_KEYS.filter((k) => codeSceneKeys.includes(k));
    expect(codeSceneKeys).toEqual(expected);
    expect(Object.keys(parsed.reels[0]!.scenes[1]!.before!)).toEqual([...CODE_STEP_KEYS]);
  });

  it("uses two-space indentation, LF only, and exactly one trailing newline", () => {
    const text = serializeReelFeed(makeManifest());
    expect(text).not.toContain("\r");
    expect(text.endsWith("\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
    const lines = text.split("\n");
    expect(lines[0]).toBe("{");
    expect(lines[1]).toBe('  "schemaVersion": 1,');
    expect(lines[2]).toBe('  "mode": "deterministic",');
    expect(lines.at(-2)).toBe("}");
    for (const line of lines) {
      const indent = /^ */.exec(line)![0].length;
      expect(indent % 2).toBe(0);
      expect(line.startsWith("\t")).toBe(false);
    }
  });

  it("writes empty arrays as [] and omits undefined optional keys", () => {
    const manifest = makeManifest();
    manifest.reels = [];
    const text = serializeReelFeed(manifest);
    expect(text).toContain('  "reels": []\n');

    const withUndefined = makeManifest();
    withUndefined.reels[0]!.scenes[0]!.summary = undefined;
    withUndefined.reels[0]!.scenes[0]!.criteria = [];
    const out = serializeReelFeed(withUndefined);
    expect(out).not.toContain("summary");
    expect(out).toContain('"criteria": []');
  });

  it("ignores keys that are not part of the schema", () => {
    const manifest = makeManifest();
    const withExtra = { ...manifest, extra: "x" } as unknown as ReelFeedManifest;
    expect(serializeReelFeed(withExtra)).toBe(serializeReelFeed(manifest));
  });

  it("is byte-stable for deeply equal manifests and round-trips", () => {
    const a = makeManifest();
    const b = makeManifest();
    expect(serializeReelFeed(a)).toBe(serializeReelFeed(b));
    const result = parseReelFeedJson(serializeReelFeed(a));
    expect(result).toEqual({ ok: true, manifest: a });
  });
});
