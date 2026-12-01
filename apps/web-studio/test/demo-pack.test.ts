// (jsdom like the other tests: the shared setup file needs a window.)
// The committed demo pack (showcase/demo-pack/): manifest, shorts and neural
// audio satisfy the shared contract with the extension's Demo mode. Reads the
// files from disk; the extension's own guards (isStoredShort, isStoryboard)
// were run over the same files once; the extension's Demo mode loads them too.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { isSceneText, shotIssues } from "@kiro-shorts/scene-script";
import { describe, expect, it } from "vitest";
import { isPackShort, isPackWords, readManifest } from "../src/pack-showcase/pack-guard";
import type { PackShort } from "../src/pack-showcase/pack-types";
import { wavDurationMs } from "../src/pack-showcase/wav";

// Vitest runs from apps/web-studio.
const PACK = resolve(process.cwd(), "../../showcase/demo-pack");
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(PACK, path), "utf8"));
const manifest = readManifest(readJson("manifest.json"));
const entries = manifest?.shorts ?? [];
const shorts = entries.map((entry) => readJson(entry.file) as PackShort);

/** Absolute paths, secrets and addresses must never be in the pack. */
const LEAKS: readonly RegExp[] = [
  /[A-Za-z]:[\\/]/,
  /\/(?:Users|home)\//,
  /\\Users\\/,
  /AKIA[0-9A-Z]{12}/,
  /\b(?:sk|ghp|gho|xox[bp])[-_][A-Za-z0-9]{16,}/,
  /-----BEGIN [A-Z ]*KEY/,
  /[\w.+-]+@[\w-]+\.[\w.-]+/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}/,
];

describe("demo pack manifest", () => {
  it("lists 5 to 8 shorts with the contract keys", () => {
    expect(manifest).not.toBeNull();
    expect(entries.length).toBeGreaterThanOrEqual(5);
    expect(entries.length).toBeLessThanOrEqual(8);
    for (const entry of entries) {
      expect(Object.keys(entry).sort()).toEqual(entry.curated === undefined ? ["file", "storyId"] : ["curated", "file", "storyId"]);
      expect(entry.file).toBe(`shorts/${entry.storyId}.json`);
    }
    expect(new Set(entries.map((entry) => entry.storyId)).size).toBe(entries.length);
  });

  it("flags every hand-written short as curated", () => {
    expect(entries.every((entry) => entry.curated === true)).toBe(true);
  });
});

describe("demo pack shorts", () => {
  it("are English StoredShort records that pass the storyboard and scene validators", () => {
    expect(shorts).toHaveLength(entries.length);
    shorts.forEach((short, i) => {
      expect(isPackShort(short), entries[i]?.storyId).toBe(true);
      expect(short.storyboard.storyId).toBe(entries[i]?.storyId);
      expect(short.storyboard.language).toBe("en");
      const beats = short.storyboard.beats.map((beat) => beat.kind);
      // The strict check of every shot, with requireCode like the narrator's reply check.
      expect(shotIssues(short.script?.shots, { beats, isSafeText: (text) => isSceneText(text, 60), requireCode: short.scene !== null })).toEqual([]);
    });
  });

  it("show variety: three personas, at least six sets, several moods", () => {
    expect(new Set(shorts.map((s) => s.storyboard.persona)).size).toBe(3);
    const sets = new Set(shorts.flatMap((s) => (s.script?.shots ?? []).map((shot) => shot.set)));
    expect(sets.size).toBeGreaterThanOrEqual(6);
    expect(new Set(shorts.map((s) => s.storyboard.mood)).size).toBeGreaterThanOrEqual(3);
  });

  it("carry no absolute path, secret or address", () => {
    for (const entry of entries) {
      const text = readFileSync(join(PACK, entry.file), "utf8");
      for (const leak of LEAKS) expect(text, `${entry.file} ${leak}`).not.toMatch(leak);
    }
  });

  it("only name workspace-relative files", () => {
    for (const short of shorts) {
      for (const file of [...short.card.files, ...(short.file === null ? [] : [short.file])]) {
        expect(file.path.startsWith("/") || file.path.includes("\\") || file.path.includes("..")).toBe(false);
      }
    }
  });
});

describe("demo pack audio", () => {
  const WAV_RATE = 24000;
  it("has a mono 16-bit WAV and a words file for every beat", () => {
    let wavBytes = 0;
    for (const short of shorts) {
      const { storyId, beats } = short.storyboard;
      const dir = join(PACK, "audio", storyId);
      expect(readdirSync(dir).sort()).toEqual(beats.flatMap((_, i) => [`${i}.wav`, `${i}.words.json`]).sort());
      beats.forEach((beat, i) => {
        const bytes = readFileSync(join(dir, `${i}.wav`));
        wavBytes += bytes.length;
        const view = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const durationMs = wavDurationMs(view);
        expect(durationMs, `${storyId}/${i}`).not.toBeNull();
        expect(bytes.readUInt32LE(24)).toBe(WAV_RATE);
        const words = JSON.parse(readFileSync(join(dir, `${i}.words.json`), "utf8")) as unknown;
        expect(isPackWords(words), `${storyId}/${i}`).toBe(true);
        const list = (words as { words: { word: string; startMs: number; endMs: number }[] }).words;
        // One entry per token of the narration, in order, inside the audio.
        expect(list.map((w) => w.word)).toEqual(beat.narration.split(/\s+/).filter(Boolean));
        expect(list[list.length - 1]?.endMs ?? 0).toBeLessThanOrEqual((durationMs ?? 0) + 5);
        expect(durationMs ?? 0).toBeGreaterThan(2000);
      });
    }
    // Stays small enough to commit and to ship in the .vsix.
    expect(wavBytes).toBeLessThan(20 * 1024 * 1024);
    expect(statSync(join(PACK, "manifest.json")).size).toBeLessThan(2000);
  });
});
