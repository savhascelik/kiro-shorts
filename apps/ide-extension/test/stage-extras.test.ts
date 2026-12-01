import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COMMON_SPECIFIER, COMMON_STAGED, HEADTTS_FILES, ORT_FILES, RUNNER_FILES, stageDemoPack, stageTts } from "../build/stage-extras";
const REPO = fileURLToPath(new URL("../../../", import.meta.url));
let stage: string;
beforeEach(() => {
  stage = mkdtempSync(join(tmpdir(), "kiro-shorts-stage-"));
});
afterEach(() => rmSync(stage, { recursive: true, force: true }));
describe("stageTts", () => {
  it("copies the runner and only the HeadTTS and onnxruntime-web files it loads, with no native binary", () => {
    stageTts(REPO, stage);
    for (const file of RUNNER_FILES) expect(statSync(join(stage, "tts", file)).size).toBeGreaterThan(0);
    for (const file of HEADTTS_FILES) expect(statSync(join(stage, "tts", "lib", "headtts", file)).size).toBeGreaterThan(0);
    for (const file of ORT_FILES) expect(statSync(join(stage, "tts", "lib", "ort", file)).size).toBeGreaterThan(0);
    // onnxruntime-web's Node build imports onnxruntime-common: staged beside it, import rewritten to a relative path.
    const entry = readFileSync(join(stage, "tts", "lib", "ort", "ort.node.min.mjs"), "utf8");
    expect(entry).toContain(`from"${COMMON_STAGED}"`);
    expect(entry).not.toContain(`from"${COMMON_SPECIFIER}"`);
    expect(statSync(join(stage, "tts", "lib", "ort-common", "index.js")).size).toBeGreaterThan(0);
    expect(readFileSync(join(stage, "tts", "lib", "ort-common", "package.json"), "utf8")).toContain('"module"');
    expect(HEADTTS_FILES.some((file) => /\.(node|dll|so|dylib)$/.test(file))).toBe(false);
  });
});
describe("stageDemoPack", () => {
  it("copies showcase/demo-pack when it has a manifest and reports false when it does not", () => {
    const root = mkdtempSync(join(tmpdir(), "kiro-shorts-repo-"));
    try {
      expect(stageDemoPack(root, stage)).toBe(false);
      mkdirSync(join(root, "showcase", "demo-pack", "shorts"), { recursive: true });
      writeFileSync(join(root, "showcase", "demo-pack", "manifest.json"), '{"v":1,"shorts":[]}');
      writeFileSync(join(root, "showcase", "demo-pack", "shorts", "a.json"), "{}");
      expect(stageDemoPack(root, stage)).toBe(true);
      expect(statSync(join(stage, "demo-pack", "shorts", "a.json")).size).toBe(2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
