// The single Shiki highlighter for every Code_Transition (Requirement 8.4).
// Fixed theme, fixed grammar list, created once outside the per-frame render
// path (reel-rendering.md). Grammars and the theme are loaded with dynamic
// `import()` of bundled Shiki modules, which Vite emits as lazy same-origin
// chunks of the Studio itself (DD4). No `fetch`, no WASM (DD3).
import { createHighlighterCore } from "shiki/core";
import type { HighlighterCore, LanguageRegistration } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/** The one fixed dark theme used by every Code_Transition (Reel_Theme). */
export const REEL_THEME = "github-dark";

/** Shiki's built-in plain-text language; it needs no grammar module. */
export const TEXT_GRAMMAR = "text";

const GRAMMAR_IDS = [
  "typescript",
  "tsx",
  "javascript",
  "jsx",
  "python",
  "go",
  "rust",
  "java",
  "kotlin",
  "csharp",
  "ruby",
  "php",
  "swift",
  "c",
  "cpp",
  "json",
  "markdown",
  "yaml",
  "toml",
  "html",
  "css",
  "scss",
  "sql",
  "shellscript",
  "powershell",
  "xml",
] as const;

/** One grammar id of the Grammar_Set. */
export type GrammarId = (typeof GRAMMAR_IDS)[number];

/**
 * The Grammar_Set: the language names the core-parser language table produces.
 * `text` is handled natively by Shiki and is not part of this list.
 */
export const GRAMMAR_SET: readonly GrammarId[] = GRAMMAR_IDS;

/** Loads one bundled grammar module. */
type LangLoader = () => Promise<{ default: LanguageRegistration[] }>;

/**
 * Static `import()` thunks, one per Grammar_Set id. Each specifier is a string
 * literal so Vite can split every grammar into its own lazy chunk (DD4).
 */
export const LANG_LOADERS: Readonly<Record<GrammarId, LangLoader>> = {
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  csharp: () => import("shiki/langs/csharp.mjs"),
  ruby: () => import("shiki/langs/ruby.mjs"),
  php: () => import("shiki/langs/php.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  scss: () => import("shiki/langs/scss.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  powershell: () => import("shiki/langs/powershell.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
};

const GRAMMAR_LOOKUP: ReadonlySet<string> = new Set(GRAMMAR_IDS);

function isGrammarId(language: string): language is GrammarId {
  return GRAMMAR_LOOKUP.has(language);
}

/**
 * The grammar to tokenize a Scene with: the Scene `language` when it is in the
 * Grammar_Set, otherwise `text` (Requirement 8.5). Never auto-detects.
 */
export function resolveGrammar(language: string | undefined): GrammarId | typeof TEXT_GRAMMAR {
  return language !== undefined && isGrammarId(language) ? language : TEXT_GRAMMAR;
}

/**
 * Creates a highlighter with the Reel_Theme and the given grammars.
 * Exposed so tests can build a small highlighter (for example, `typescript` only).
 */
export function createReelHighlighter(grammars: readonly GrammarId[] = GRAMMAR_SET): Promise<HighlighterCore> {
  return createHighlighterCore({
    themes: [import("shiki/themes/github-dark.mjs")],
    langs: grammars.map((id) => LANG_LOADERS[id]()),
    engine: createJavaScriptRegexEngine(),
  });
}

let reelHighlighter: Promise<HighlighterCore> | undefined;

/**
 * The memoized Studio highlighter with the full Grammar_Set. The first call
 * starts loading; every later call returns the same promise, so the
 * highlighter is created exactly once (Requirement 8.4).
 */
export function getReelHighlighter(): Promise<HighlighterCore> {
  reelHighlighter ??= createReelHighlighter(GRAMMAR_SET);
  return reelHighlighter;
}

/**
 * Loads the grammars that `languages` resolve to and `highlighter` does not
 * have yet, through the same bundled loaders. `text` needs no grammar.
 * Lets a host start with a small highlighter and add grammars before
 * preparing a Reel's code.
 */
export async function ensureGrammars(
  highlighter: HighlighterCore,
  languages: readonly (string | undefined)[],
): Promise<void> {
  const loaded = new Set(highlighter.getLoadedLanguages());
  const missing = new Set<GrammarId>();
  for (const language of languages) {
    const id = resolveGrammar(language);
    if (id !== TEXT_GRAMMAR && !loaded.has(id)) missing.add(id);
  }
  if (missing.size === 0) return;
  await highlighter.loadLanguage(...[...missing].map((id) => LANG_LOADERS[id]));
}
