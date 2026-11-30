// Guard test: no core-parser source file uses a banned global API or
// imports a banned module (react, react-dom, vite, any Node builtin).
// node:fs / node:path / node:module are allowed here because this is a test.
// Validates: Requirements 1.4
import { readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
const SOURCE_EXT = /\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/;

interface Violation {
  line: number;
  rule: string;
}

/** Replace every char except line breaks with a space, keeping offsets and lines stable. */
function blank(ch: string): string {
  if (ch === "") return "";
  return ch === "\n" || ch === "\r" ? ch : " ";
}

const REGEX_PRECEDING_CHARS = new Set("(,=:[!&|?{};+-*%<>~^".split(""));
const REGEX_PRECEDING_WORDS = new Set([
  "return", "typeof", "case", "do", "else", "in", "of", "new", "delete",
  "void", "throw", "instanceof", "yield", "await",
]);

/** Heuristic: a `/` starts a regex literal when the previous token cannot end an expression. */
function regexAllowed(out: string): boolean {
  let end = out.length - 1;
  while (end >= 0 && /\s/.test(out.charAt(end))) end--;
  if (end < 0) return true;
  const last = out.charAt(end);
  if (REGEX_PRECEDING_CHARS.has(last)) return true;
  if (!/[\w$]/.test(last)) return false;
  let start = end;
  while (start > 0 && /[\w$]/.test(out.charAt(start - 1))) start--;
  return REGEX_PRECEDING_WORDS.has(out.slice(start, end + 1));
}

/**
 * Blank out comments, string/template contents, and regex-literal bodies.
 * Quotes and `${ }` delimiters are kept, and code inside template
 * interpolations stays visible. Output has the same length as the input.
 */
function stripNonCode(source: string): string {
  const n = source.length;
  const braceStack: number[] = []; // brace depth per open `${` interpolation
  let out = "";
  let i = 0;
  let inTemplate = false;
  while (i < n) {
    const ch = source.charAt(i);
    const next = source.charAt(i + 1);
    if (inTemplate) {
      if (ch === "\\") {
        out += blank(ch) + blank(next);
        i += 2;
      } else if (ch === "`") {
        out += ch;
        inTemplate = false;
        i++;
      } else if (ch === "$" && next === "{") {
        out += "${";
        braceStack.push(0);
        inTemplate = false;
        i += 2;
      } else {
        out += blank(ch);
        i++;
      }
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < n && source.charAt(i) !== "\n") out += blank(source.charAt(i++));
      continue;
    }
    if (ch === "/" && next === "*") {
      const close = source.indexOf("*/", i + 2);
      const stop = close === -1 ? n : close + 2;
      while (i < stop) out += blank(source.charAt(i++));
      continue;
    }
    if (ch === "'" || ch === '"') {
      out += ch;
      i++;
      while (i < n) {
        const c = source.charAt(i);
        if (c === "\\") {
          out += blank(c) + blank(source.charAt(i + 1));
          i += 2;
          continue;
        }
        if (c === ch || c === "\n") break;
        out += blank(c);
        i++;
      }
      if (i < n) out += source.charAt(i++);
      continue;
    }
    if (ch === "`") {
      out += ch;
      inTemplate = true;
      i++;
      continue;
    }
    if (ch === "/" && regexAllowed(out)) {
      out += ch;
      i++;
      let inClass = false;
      while (i < n) {
        const c = source.charAt(i);
        if (c === "\\") {
          out += blank(c) + blank(source.charAt(i + 1));
          i += 2;
          continue;
        }
        if (c === "\n" || (c === "/" && !inClass)) break;
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        out += blank(c);
        i++;
      }
      if (i < n && source.charAt(i) === "/") out += source.charAt(i++);
      continue;
    }
    if (braceStack.length > 0 && (ch === "{" || ch === "}")) {
      const depth = braceStack.pop() ?? 0;
      if (ch === "{") braceStack.push(depth + 1);
      else if (depth > 0) braceStack.push(depth - 1);
      else inTemplate = true; // closes the `${` interpolation
    }
    out += ch;
    i++;
  }
  return out;
}

// A banned global is a bare identifier (not a property access like `obj.window`),
// or an explicit global-object access such as `globalThis.fetch`.
const GLOBAL = String.raw`(?:(?<![\w$.])|(?<=(?<![\w$.])(?:globalThis|self|global|window)\s*\.\s*))`;
const END = String.raw`(?![\w$])`;

const BARE_GLOBALS = [
  "fetch", "XMLHttpRequest", "window", "document", "localStorage", "crypto",
  "setTimeout", "setInterval", "requestAnimationFrame", "Intl",
] as const;

const CODE_RULES: ReadonlyArray<{ rule: string; re: RegExp }> = [
  ...BARE_GLOBALS.map((name) => ({ rule: name, re: new RegExp(`${GLOBAL}${name}${END}`, "g") })),
  { rule: "new Date", re: new RegExp(String.raw`(?<![\w$.])new\s+(?:globalThis\s*\.\s*)?Date${END}`, "g") },
  { rule: "Date.now", re: new RegExp(String.raw`${GLOBAL}Date\s*\.\s*now${END}`, "g") },
  { rule: "performance.now", re: new RegExp(String.raw`${GLOBAL}performance\s*\.\s*now${END}`, "g") },
  { rule: "Math.random", re: new RegExp(String.raw`${GLOBAL}Math\s*\.\s*random${END}`, "g") },
  // Banned as a method too, so `.localeCompare` counts.
  { rule: "localeCompare", re: new RegExp(String.raw`(?<![\w$])localeCompare${END}`, "g") },
  { rule: "require(", re: new RegExp(String.raw`${GLOBAL}require\s*\(`, "g") },
  { rule: "import(non-literal)", re: /(?<![\w$.])import\s*\(\s*(?!["'`])/g },
];

const NODE_BUILTINS = new Set<string>(builtinModules);
const BANNED_PACKAGES = new Set(["react", "react-dom", "vite"]);

function isBannedSpecifier(spec: string): boolean {
  if (spec.startsWith("node:")) return true;
  const root = spec.split("/")[0] ?? spec;
  return BANNED_PACKAGES.has(root) || NODE_BUILTINS.has(spec) || NODE_BUILTINS.has(root);
}

/** `import x from "m"`, `import "m"`, `export ... from "m"`, `import("m")`. */
const SPECIFIER_RE = /(?<![\w$.])(?:from|import)\s*(?:\(\s*)?(["'`])/g;

function lineAt(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length;
}

/** Scan one source text; returns every violation in source order. */
function scanSource(source: string): Violation[] {
  const code = stripNonCode(source);
  const found: Array<Violation & { offset: number }> = [];
  for (const { rule, re } of CODE_RULES) {
    for (const m of code.matchAll(re)) {
      const offset = m.index;
      found.push({ offset, line: lineAt(source, offset), rule });
    }
  }
  for (const m of code.matchAll(SPECIFIER_RE)) {
    const quote = m[1] ?? '"';
    const open = m.index + m[0].length - 1;
    const close = code.indexOf(quote, open + 1);
    const spec = source.slice(open + 1, close === -1 ? source.length : close);
    if (isBannedSpecifier(spec)) {
      found.push({ offset: open, line: lineAt(source, open), rule: `import:${spec}` });
    }
  }
  found.sort((a, b) => a.offset - b.offset);
  return found.map(({ line, rule }) => ({ line, rule }));
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listSourceFiles(full));
    else if (entry.isFile() && SOURCE_EXT.test(entry.name)) files.push(full);
  }
  return files.sort();
}

describe("banned-API guard (Requirement 1.4)", () => {
  const files = listSourceFiles(SRC_DIR);

  it("finds the src/ tree", () => {
    expect(files.length).toBeGreaterThan(0);
    expect(files.map((f) => relative(SRC_DIR, f))).toContain("index.ts");
  });

  it("no src/ file uses a banned global API or imports a banned module", () => {
    const report: string[] = [];
    for (const file of files) {
      const rel = relative(SRC_DIR, file).split("\\").join("/");
      for (const v of scanSource(readFileSync(file, "utf8"))) {
        report.push(`src/${rel}:${v.line} ${v.rule}`);
      }
    }
    expect(report).toEqual([]);
  });
});

describe("banned-API scanner self-test", () => {
  const truePositives: Array<[string, string]> = [
    ["fetch", "const r = fetch(url);"],
    ["fetch", "globalThis.fetch(url);"],
    ["XMLHttpRequest", "const x = new XMLHttpRequest();"],
    ["window", "window.alert(1);"],
    ["document", "const t = document.title;"],
    ["localStorage", 'localStorage.getItem("k");'],
    ["new Date", "const d = new Date();"],
    ["Date.now", "const t = Date.now();"],
    ["performance.now", "const t = performance.now();"],
    ["Math.random", "const r = Math.random();"],
    ["crypto", "crypto.getRandomValues(buf);"],
    ["setTimeout", "setTimeout(f, 1);"],
    ["setInterval", "setInterval(f, 1);"],
    ["requestAnimationFrame", "requestAnimationFrame(f);"],
    ["Intl", "const f = new Intl.NumberFormat();"],
    ["localeCompare", "names.sort((a, b) => a.localeCompare(b));"],
    ["import:react", 'import React from "react";'],
    ["import:react-dom/client", "import { createRoot } from 'react-dom/client';"],
    ["import:vite", 'import { defineConfig } from "vite";'],
    ["import:node:fs", 'import { readFileSync } from "node:fs";'],
    ["import:fs", 'import * as fs from "fs";'],
    ["import:path", 'export { join } from "path";'],
    ["import:node:process", 'import "node:process";'],
    ["import:node:fs", 'const m = await import("node:fs");'],
    ["require(", 'const fs = require("fs");'],
    ["import(non-literal)", "const m = await import(name);"],
    ["fetch", "const t = `a ${fetch(u)} b`;"],
    ["fetch", "const re = /[\"'/]/; fetch(u);"],
    ["window", "const q = a / b; window.x = q / 2;"],
  ];

  it.each(truePositives)("detects %s in %j", (rule, code) => {
    expect(scanSource(code).map((v) => v.rule)).toContain(rule);
  });

  const falsePositives: string[] = [
    "// Prefer compareCodeUnits; localeCompare is banned.",
    "/** Parse a front-matter document. */",
    "/* window building happens here */",
    "const w = buildCodeWindow(x); type T = CodeWindow;",
    'import { buildCodeWindow } from "./window.js";',
    'export { MAX_WINDOW_LINES } from "../diff/window.js";',
    'const s = "fetch window document Date.now() Math.random()";',
    "const s = 'new Date() localStorage';",
    "const t = `Date.now ${a} window ${b.c} document`;",
    "const ok = /window|document|fetch/.test(x);",
    "const v = obj.window + obj.document + obj.crypto + clock.now();",
    "const f = myfetch(fetcher, setTimeoutMs, Mathematical.random);",
    "const s = requireString(p, 'k');",
    "const SPEC_RE = /^\\.kiro\\/specs\\/([^/]+)\\/(a|b)\\.md$/;",
  ];

  it.each(falsePositives)("ignores %j", (code) => {
    expect(scanSource(code)).toEqual([]);
  });

  it("reports the source line of each violation", () => {
    const code = ["/* a", "   b */", "const x = 1; fetch(u);", "// window", "Math.random();"].join("\n");
    expect(scanSource(code)).toEqual([
      { line: 3, rule: "fetch" },
      { line: 5, rule: "Math.random" },
    ]);
  });

  it("stripping preserves length and line breaks", () => {
    const code = "a /* x\ny */ 'q' `t\n${b}` /r/g // c\nd";
    const stripped = stripNonCode(code);
    expect(stripped.length).toBe(code.length);
    expect(stripped.split("\n").length).toBe(code.split("\n").length);
  });
});
