/**
 * Fixed file extension → code language table (Requirement 21.11).
 *
 * Language ids are Shiki grammar ids, so the web studio can load a fixed
 * grammar set up front. Any extension missing from the table maps to
 * `DEFAULT_LANGUAGE`.
 */

import { basename, normalizePath } from "../paths/normalize.js";

/** Language used for extensions missing from the table (Requirement 21.11). */
export const DEFAULT_LANGUAGE = "text";

/** The fixed table: lowercase extension (with leading dot) → language id. */
export const LANGUAGE_TABLE: ReadonlyMap<string, string> = new Map<string, string>([
  [".ts", "typescript"],
  [".mts", "typescript"],
  [".cts", "typescript"],
  [".tsx", "tsx"],
  [".js", "javascript"],
  [".mjs", "javascript"],
  [".cjs", "javascript"],
  [".jsx", "jsx"],
  [".py", "python"],
  [".go", "go"],
  [".rs", "rust"],
  [".java", "java"],
  [".kt", "kotlin"],
  [".cs", "csharp"],
  [".rb", "ruby"],
  [".php", "php"],
  [".swift", "swift"],
  [".c", "c"],
  [".h", "c"],
  [".cc", "cpp"],
  [".cpp", "cpp"],
  [".hpp", "cpp"],
  [".json", "json"],
  [".md", "markdown"],
  [".yaml", "yaml"],
  [".yml", "yaml"],
  [".toml", "toml"],
  [".html", "html"],
  [".css", "css"],
  [".scss", "scss"],
  [".sql", "sql"],
  [".sh", "shellscript"],
  [".bash", "shellscript"],
  [".ps1", "powershell"],
  [".xml", "xml"],
]);

/**
 * Returns the language for `path` from the fixed table, or `"text"`.
 *
 * The path is normalized (Normalized_Path), and the extension is the part of
 * the Basename from its last `.`, lowercased so `App.TSX` maps like `App.tsx`.
 * A Basename whose only `.` is its first character (for example `.env`) or
 * that has no `.` has no extension and maps to `"text"`.
 */
export function languageForPath(path: string): string {
  const name = basename(normalizePath(path));
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return DEFAULT_LANGUAGE;
  const ext = name.slice(dot).toLowerCase();
  return LANGUAGE_TABLE.get(ext) ?? DEFAULT_LANGUAGE;
}
