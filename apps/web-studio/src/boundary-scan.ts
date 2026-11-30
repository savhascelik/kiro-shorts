// apps/web-studio/src/boundary-scan.ts
// Test-only source scanner for boundaries.test.ts. It strips comments, blanks
// template-literal text (fixture code in the Demo_Fixtures is data, not code),
// lists import specifiers, and splits Source_Files into production code and
// test code. Only Vitest imports this module; the production bundle never does.

/** `*.test.ts` and `*.test.tsx` files. */
export const TEST_FILE = /\.test\.tsx?$/;

/** Characters after which a `/` starts a regular expression literal. */
const REGEX_PREV = /^[(,=:[!&|?{};]?$/;

const blank = (text: string): string => text.replace(/[^\n]/g, " ");

interface TemplateScan {
  end: number;
  text: string;
  opensExpr: boolean;
}

/** Scans template text from `start` to the closing backtick or the next `${`. */
function scanTemplateText(src: string, start: number): TemplateScan {
  let text = "";
  let i = start;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      text += blank(src.slice(i, i + 2));
      i += 2;
    } else if (c === "`") {
      return { end: i + 1, text: `${text}\``, opensExpr: false };
    } else if (c === "$" && src[i + 1] === "{") {
      return { end: i + 2, text: `${text}\${`, opensExpr: true };
    } else {
      text += c === "\n" ? "\n" : " ";
      i += 1;
    }
  }
  return { end: i, text, opensExpr: false };
}

/** End index of a quoted string or regex literal; strings and regexes stop at a newline. */
function scanDelimited(src: string, start: number, close: string): number {
  let i = start + 1;
  let inClass = false;
  while (i < src.length && src[i] !== "\n") {
    const c = src[i];
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (close === "/" && c === "[") inClass = true;
    if (close === "/" && c === "]") inClass = false;
    if (c === close && !inClass) return i + 1;
    i += 1;
  }
  return i;
}

/**
 * Returns `src` with comments removed and template-literal text blanked.
 * Quoted strings, `${…}` expressions, and every newline are kept.
 */
export function codeOf(src: string): string {
  let out = "";
  let prev = "";
  let depth = 0;
  const exprDepths: number[] = [];
  let i = 0;
  const template = (from: number): void => {
    const scan = scanTemplateText(src, from);
    out += scan.text;
    i = scan.end;
    if (scan.opensExpr) exprDepths.push(depth);
    prev = "";
  };
  while (i < src.length) {
    const c = src[i] ?? "";
    const next = src[i + 1];
    if (c === "/" && next === "/") {
      while (i < src.length && src[i] !== "\n") i += 1;
    } else if (c === "/" && next === "*") {
      const close = src.indexOf("*/", i + 2);
      const stop = close < 0 ? src.length : close + 2;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'" || (c === "/" && REGEX_PREV.test(prev))) {
      const stop = scanDelimited(src, i, c);
      out += src.slice(i, stop);
      i = stop;
      prev = c;
    } else if (c === "`") {
      out += "`";
      template(i + 1);
    } else if (c === "}" && exprDepths.length > 0 && exprDepths[exprDepths.length - 1] === depth) {
      exprDepths.pop();
      out += "}";
      template(i + 1);
    } else {
      if (c === "{") depth += 1;
      if (c === "}") depth -= 1;
      out += c;
      if (!/\s/.test(c)) prev = c;
      i += 1;
    }
  }
  return out;
}

const IMPORT_SPECIFIER = /(?<![\w$.])(?:from|import)\s*\(?\s*(["'])([^"'\n]+)\1/g;

/** Module specifiers of `import`, `export … from`, and `import()` in comment-free code. */
export function importSpecifiers(code: string): string[] {
  return Array.from(code.matchAll(IMPORT_SPECIFIER), (match) => match[2] ?? "");
}

/** Package name of a bare specifier: `@scope/name` or the first path segment. */
export function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? "");
}

/** Resolves a relative specifier from glob key `from` to another glob key, if any. */
export function resolveLocal(from: string, specifier: string, keys: ReadonlySet<string>): string | undefined {
  const parts = from.split("/").slice(0, -1);
  for (const segment of (specifier.split("?")[0] ?? "").split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== "." && segment !== "") parts.push(segment);
  }
  const base = parts.join("/");
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((key) =>
    keys.has(key),
  );
}

export interface SourceGraph {
  /** Comment-free code of every file. */
  code: ReadonlyMap<string, string>;
  /** Every import specifier of every file. */
  specifiers: ReadonlyMap<string, readonly string[]>;
  /** Glob keys of the local files each file imports. */
  localImports: ReadonlyMap<string, readonly string[]>;
  /** Test files, files that import vitest, and files imported only by test code. */
  testCode: ReadonlySet<string>;
  /** Every other Source_File except `.d.ts` declarations, sorted. */
  production: readonly string[];
}

/** Builds the import graph of `files` (glob key → raw text) and classifies each file. */
export function classifySources(files: Readonly<Record<string, string>>): SourceGraph {
  const keys = new Set(Object.keys(files));
  const code = new Map<string, string>();
  const specifiers = new Map<string, string[]>();
  const localImports = new Map<string, string[]>();
  for (const [key, text] of Object.entries(files)) {
    const fileCode = codeOf(text);
    const specs = importSpecifiers(fileCode);
    code.set(key, fileCode);
    specifiers.set(key, specs);
    const local = specs.filter((spec) => spec.startsWith(".")).map((spec) => resolveLocal(key, spec, keys));
    localImports.set(key, local.filter((target): target is string => target !== undefined));
  }
  const testCode = new Set(
    [...keys].filter((key) => TEST_FILE.test(key) || (specifiers.get(key) ?? []).includes("vitest")),
  );
  let grew = true;
  while (grew) {
    grew = false;
    for (const key of keys) {
      if (testCode.has(key) || key.endsWith(".d.ts")) continue;
      const importers = [...keys].filter((other) => (localImports.get(other) ?? []).includes(key));
      if (importers.length > 0 && importers.every((other) => testCode.has(other))) {
        testCode.add(key);
        grew = true;
      }
    }
  }
  const production = [...keys].filter((key) => !testCode.has(key) && !key.endsWith(".d.ts")).sort();
  return { code, specifiers, localImports, testCode, production };
}
