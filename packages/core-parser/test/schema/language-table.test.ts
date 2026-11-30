import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_TABLE,
  languageForPath,
} from "../../src/schema/language-table";
import {
  CODE_STEP_KEYS,
  COMPOSITION_KEYS,
  MANIFEST_KEYS,
  REEL_KEYS,
  SCENE_KEYS,
} from "../../src/schema/keys";
import { COMPOSITION_DEFAULTS, REEL_KINDS, REEL_MODES } from "../../src/schema/types";

// Requirement 21.11: code scene language comes from a fixed extension table, `text` otherwise.
describe("languageForPath", () => {
  it("maps every Code_File extension to a non-default language", () => {
    const exts = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".java",
      ".kt", ".cs", ".rb", ".php", ".swift", ".c", ".cc", ".cpp", ".h", ".hpp"];
    for (const ext of exts) {
      expect(languageForPath(`src/file${ext}`)).not.toBe(DEFAULT_LANGUAGE);
    }
    expect(languageForPath("src/App.tsx")).toBe("tsx");
    expect(languageForPath("a/b.ts")).toBe("typescript");
  });

  it("normalizes the path and uses the Basename's last extension", () => {
    expect(languageForPath("src\\lib\\util.py")).toBe("python");
    expect(languageForPath("./a//b.test.ts")).toBe("typescript");
    expect(languageForPath("dir.go/README")).toBe(DEFAULT_LANGUAGE);
  });

  it("matches extensions case-insensitively", () => {
    expect(languageForPath("App.TSX")).toBe("tsx");
    expect(languageForPath("Main.Java")).toBe("java");
  });

  it("returns text for missing, unknown, or dotfile-only extensions", () => {
    expect(languageForPath("Makefile")).toBe("text");
    expect(languageForPath("notes.unknownext")).toBe("text");
    expect(languageForPath(".env")).toBe("text");
    expect(languageForPath("file.")).toBe("text");
    expect(languageForPath("")).toBe("text");
    expect(languageForPath("x.constructor")).toBe("text");
  });

  it("stores only lowercase dotted extensions", () => {
    for (const ext of LANGUAGE_TABLE.keys()) {
      expect(ext).toMatch(/^\.[a-z0-9]+$/);
    }
  });
});

// Requirements 21.1, 22.1, 22.7: schema constants and canonical key orders.
describe("schema constants", () => {
  it("exposes Composition_Defaults, Reel_Kinds in feed order, and modes", () => {
    expect(COMPOSITION_DEFAULTS).toEqual({ width: 1080, height: 1920, fps: 30 });
    expect(REEL_KINDS).toEqual([
      "commit-magic-move", "bugfix-story", "spec-to-code", "steering-brain", "hook-xray",
    ]);
    expect(REEL_MODES).toEqual(["deterministic", "narrated"]);
  });

  it("defines canonical key orders", () => {
    expect(MANIFEST_KEYS).toEqual([
      "schemaVersion", "mode", "generator", "composition", "source", "reels",
    ]);
    expect(COMPOSITION_KEYS).toEqual(["width", "height", "fps"]);
    expect(REEL_KEYS).toEqual(["id", "kind", "title", "persona", "durationInFrames", "scenes"]);
    expect(CODE_STEP_KEYS).toEqual(["code", "startLine"]);
    expect(SCENE_KEYS.slice(0, 2)).toEqual(["kind", "durationInFrames"]);
    expect(SCENE_KEYS.slice(-2)).toEqual(["narration", "audioSrc"]);
    expect(new Set(SCENE_KEYS).size).toBe(SCENE_KEYS.length);
  });
});
