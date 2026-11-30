// Static checks over every Source_File under src/: size, naming, no network
// APIs, no app or Remotion imports, and pure reel compositions (no time,
// randomness, timers, locale APIs, or CSS gradients in src/reels/). Only
// src/player/ may use requestAnimationFrame and performance.now.
// Comments are stripped before content checks, so a comment naming a
// forbidden API does not count.
// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PACKAGE_DIR = fileURLToPath(new URL("../..", import.meta.url));
const SRC_DIR = join(PACKAGE_DIR, "src");

function listSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listSources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Source text without block and line comments (line count preserved). */
function codeOf(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

function importSpecifiers(code: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
  return [...code.matchAll(pattern)].map((match) => match[1] ?? "");
}

const FILES = listSources(SRC_DIR).map((path) => {
  const text = readFileSync(path, "utf8");
  return { key: relative(SRC_DIR, path).split(sep).join("/"), text, code: codeOf(text) };
});
const REELS = FILES.filter((file) => file.key.startsWith("reels/"));
const matching = (files: typeof FILES, pattern: RegExp): string[] =>
  files.filter((file) => pattern.test(file.code)).map((file) => file.key);

const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*";
const KEBAB_TS = new RegExp(`^${KEBAB}\\.ts$`);
const PASCAL_TSX = /^[A-Z][A-Za-z0-9]*\.tsx$/;

describe("reel-player sources", () => {
  it("finds the runtime and the reels", () => {
    const keys = FILES.map((file) => file.key);
    expect(keys).toContain("index.ts");
    expect(keys).toContain("player/Player.tsx");
    expect(keys).toContain("reels/ReelComposition.tsx");
  });

  it("keeps every Source_File at 250 lines or fewer", () => {
    const tooLong = FILES.map(({ key, text }) => {
      const lines = text.split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop();
      return { key, lines: lines.length };
    }).filter((file) => file.lines > 250);
    expect(tooLong).toEqual([]);
  });

  it("names modules kebab-case .ts and components PascalCase .tsx", () => {
    const badNames = FILES.map((file) => file.key).filter((key) => {
      const name = key.slice(key.lastIndexOf("/") + 1);
      return name.endsWith(".tsx") ? !PASCAL_TSX.test(name) : !KEBAB_TS.test(name);
    });
    expect(badNames).toEqual([]);
  });

  it("uses no network APIs", () => {
    expect(matching(FILES, /(?<![\w$])fetch\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/)).toEqual([]);
  });

  it("imports nothing from an app and nothing from Remotion", () => {
    const bad = FILES.flatMap(({ key, code }) =>
      importSpecifiers(code)
        .filter((spec) => /apps\/|web-studio|ide-extension|remotion/.test(spec))
        .map((spec) => `${key}: ${spec}`),
    );
    expect(bad).toEqual([]);
  });

  it("keeps the frame clock APIs inside src/player/", () => {
    const clockApis = /\brequestAnimationFrame\b|\bperformance\s*\.\s*now\b/;
    expect(matching(FILES, clockApis).filter((key) => !key.startsWith("player/"))).toEqual([]);
  });

  it("keeps reel code free of time, randomness, timers, and locale APIs", () => {
    expect(REELS.length).toBeGreaterThan(0);
    const impure =
      /\bDate\b|\bperformance\s*\.\s*now\b|\bMath\s*\.\s*random\b|\bcrypto\b|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b|\bIntl\b|\btoLocale\w*/;
    expect(matching(REELS, impure)).toEqual([]);
  });

  it("draws no CSS gradients in reels", () => {
    expect(matching(REELS, /gradient\(/)).toEqual([]);
  });
});
