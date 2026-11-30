// Shared helpers for workspace-level invariant and example tests.
// They read repository files directly through node:fs so the tests run
// under core-parser's Vitest without any extra workspace package.
// Validates: Requirements 8.3 (front-matter structure reader)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Absolute path of this helpers file's directory. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** Absolute path of the repository root (packages/core-parser/test/workspace → root). */
export const REPO_ROOT: string = resolve(HERE, "..", "..", "..", "..");

/** Workspace globs from pnpm-workspace.yaml, expressed as parent directories. */
export const WORKSPACE_PARENT_DIRS = ["packages", "apps"] as const;

/** Steering directory relative to the repo root. */
export const STEERING_DIR = ".kiro/steering";

/** Steering files the foundation is required to ship. */
export const EXPECTED_STEERING_FILES = [
  "product.md",
  "tech.md",
  "structure.md",
  "reel-rendering.md",
] as const;

export type ExpectedSteeringFile = (typeof EXPECTED_STEERING_FILES)[number];

/** Minimal shape of a workspace package.json used by the tests. */
export interface PackageManifest {
  name?: string;
  version?: string;
  private?: boolean;
  license?: string;
  type?: string;
  types?: string;
  packageManager?: string;
  engines?: Record<string, string>;
  scripts?: Record<string, string>;
  exports?: unknown;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  [key: string]: unknown;
}

export interface ManifestEntry {
  /** Path of the package.json relative to the repo root, using "/" separators. */
  path: string;
  /** Directory of the package relative to the repo root ("." for the root). */
  dir: string;
  /** Parsed JSON contents. */
  json: PackageManifest;
}

export interface TsconfigEntry {
  /** Path of the tsconfig.json relative to the repo root, using "/" separators. */
  path: string;
  /** Absolute directory containing the tsconfig.json. */
  absDir: string;
  /** Parsed JSON contents. */
  json: { extends?: string; compilerOptions?: Record<string, unknown>; [key: string]: unknown };
}

export interface SteeringFile {
  /** File name, e.g. "product.md". */
  name: string;
  /** Path relative to the repo root, using "/" separators. */
  path: string;
  /** Raw file contents. */
  text: string;
}

export interface FrontMatter {
  /** Flat key/value pairs from the front-matter block, quotes stripped. */
  data: Record<string, string>;
  /** 1-based line number of the closing `---`. */
  endLine: number;
}

/** Normalise a relative path to forward slashes. */
function toPosix(p: string): string {
  return p.split(sep).join("/");
}

/** Absolute path for a repo-relative path. */
export function repoPath(relPath: string): string {
  return resolve(REPO_ROOT, relPath);
}

/** Whether a repo-relative path exists. */
export function exists(relPath: string): boolean {
  return existsSync(repoPath(relPath));
}

/** Read a repo-relative file as UTF-8 text. */
export function readText(relPath: string): string {
  return readFileSync(repoPath(relPath), "utf8");
}

/** Read and parse a repo-relative JSON file. */
export function readJson<T = unknown>(relPath: string): T {
  return JSON.parse(readText(relPath)) as T;
}

/** Split text into lines, accepting both LF and CRLF endings. A single trailing newline does not add an empty line. */
export function splitLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Repo-relative directories of every workspace package (packages/* and apps/*) that has a package.json. */
export function listPackageDirs(): string[] {
  const dirs: string[] = [];
  for (const parent of WORKSPACE_PARENT_DIRS) {
    const absParent = repoPath(parent);
    if (!existsSync(absParent)) continue;
    for (const name of readdirSync(absParent).sort()) {
      const absDir = join(absParent, name);
      if (statSync(absDir).isDirectory() && existsSync(join(absDir, "package.json"))) {
        dirs.push(`${parent}/${name}`);
      }
    }
  }
  return dirs;
}

/** All workspace manifests: the root package.json first, then every workspace package. */
export function listManifests(): ManifestEntry[] {
  const dirs = [".", ...listPackageDirs()];
  return dirs.map((dir) => {
    const path = dir === "." ? "package.json" : `${dir}/package.json`;
    return { path, dir, json: readJson<PackageManifest>(path) };
  });
}

/** The tsconfig.json of every workspace package that has one. */
export function listSkeletonTsconfigs(): TsconfigEntry[] {
  return listPackageDirs()
    .filter((dir) => exists(`${dir}/tsconfig.json`))
    .map((dir) => {
      const path = `${dir}/tsconfig.json`;
      return { path, absDir: repoPath(dir), json: readJson<TsconfigEntry["json"]>(path) };
    });
}

/** Every `.md` file currently present in `.kiro/steering/`, sorted by name. */
export function listSteeringFiles(): SteeringFile[] {
  const absDir = repoPath(STEERING_DIR);
  if (!existsSync(absDir)) return [];
  return readdirSync(absDir)
    .filter((name) => name.endsWith(".md") && statSync(join(absDir, name)).isFile())
    .sort()
    .map((name) => {
      const path = toPosix(relative(REPO_ROOT, join(absDir, name)));
      return { name, path, text: readFileSync(join(absDir, name), "utf8") };
    });
}

/** Strip one pair of matching surrounding single or double quotes. */
function stripQuotes(value: string): string {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' || first === "'") && first === last) return value.slice(1, -1);
  }
  if (/^["']|["']$/.test(value)) throw new Error(`Unbalanced quotes in value: ${value}`);
  return value;
}

const KEY_VALUE = /^([A-Za-z_][A-Za-z0-9_-]*):[ \t]+(\S.*)$/;

/**
 * Parse a YAML front-matter block at the top of `text`.
 * Line 1 must be exactly `---`; the next line that is exactly `---` closes it.
 * Enclosed lines must be flat `key: value` pairs (blank lines and `#` comments allowed).
 * Throws on a missing opener/closer, malformed lines, duplicate keys, or an empty block.
 */
export function parseFrontMatter(text: string): FrontMatter {
  const lines = splitLines(text.replace(/^\uFEFF/, ""));
  if (lines[0] !== "---") throw new Error("Front-matter must start with '---' on line 1");
  const closeIndex = lines.indexOf("---", 1);
  if (closeIndex === -1) throw new Error("Front-matter is missing a closing '---' line");

  const data: Record<string, string> = {};
  for (let i = 1; i < closeIndex; i++) {
    const line = lines[i] ?? "";
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const match = KEY_VALUE.exec(line.trimEnd());
    const key = match?.[1];
    const raw = match?.[2];
    if (key === undefined || raw === undefined) {
      throw new Error(`Malformed front-matter line ${i + 1}: ${line}`);
    }
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      throw new Error(`Duplicate front-matter key '${key}' on line ${i + 1}`);
    }
    data[key] = stripQuotes(raw.trim());
  }
  if (Object.keys(data).length === 0) throw new Error("Front-matter block is empty");
  return { data, endLine: closeIndex + 1 };
}
