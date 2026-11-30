// Guard test: every core-parser Source_File stays within the line limit.
// Validates: Requirements 1.5
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Maximum number of lines a Source_File may contain (Requirement 1.5). */
const MAX_SOURCE_LINES = 250;

/** Absolute path of this test file's directory (packages/core-parser/test/guards). */
const HERE = dirname(fileURLToPath(import.meta.url));

/** Absolute path of packages/core-parser/src. */
const SRC_DIR = resolve(HERE, "..", "..", "src");

/** Source_File extensions (glossary: any `.ts` or `.tsx` file under `src/`). */
const SOURCE_FILE = /\.tsx?$/;

interface SourceFile {
  /** Path relative to `src/`, using "/" separators. */
  path: string;
  /** Line count per {@link countLines}. */
  lines: number;
}

/**
 * Count lines in `text`:
 * 1. Normalize CRLF (`\r\n`) to LF (`\n`).
 * 2. Split on `\n`; every resulting segment is a line, blank lines included.
 * 3. A single trailing newline terminates the last line and does not add an extra empty line.
 * So "" has 0 lines, "a" and "a\n" have 1, "a\n\n" has 2.
 */
function countLines(text: string): number {
  const segments = text.replace(/\r\n/g, "\n").split("\n");
  if (segments[segments.length - 1] === "") segments.pop();
  return segments.length;
}

/** Recursively collect every Source_File under `dir`, sorted by relative path. */
function listSourceFiles(dir: string): SourceFile[] {
  const files: SourceFile[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const abs = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile() && SOURCE_FILE.test(entry.name)) {
        files.push({
          path: relative(dir, abs).split(sep).join("/"),
          lines: countLines(readFileSync(abs, "utf8")),
        });
      }
    }
  };
  walk(dir);
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

describe("source line-limit guard", () => {
  it("counts lines with the documented rule", () => {
    expect(countLines("")).toBe(0);
    expect(countLines("a")).toBe(1);
    expect(countLines("a\n")).toBe(1);
    expect(countLines("a\r\nb\r\n")).toBe(2);
    expect(countLines("a\n\n")).toBe(2);
    expect(countLines("\n\n\n")).toBe(3);
  });

  const files = listSourceFiles(SRC_DIR);

  it("finds Source_Files under src/", () => {
    expect(files.length, `no .ts/.tsx files found under ${SRC_DIR}`).toBeGreaterThan(0);
  });

  it(`every Source_File has ${MAX_SOURCE_LINES} lines or fewer`, () => {
    const offenders = files
      .filter((f) => f.lines > MAX_SOURCE_LINES)
      .map((f) => `src/${f.path}: ${f.lines} lines`);
    expect(offenders, `files over ${MAX_SOURCE_LINES} lines:\n${offenders.join("\n")}`).toEqual(
      [],
    );
  });
});
