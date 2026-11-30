// The probe's Shiki highlighter, configured like web-studio's reel
// highlighter: Shiki core with the JavaScript regex engine (no WASM, no fetch)
// and the theme and grammar loaded through `import()`, so the bundler emits
// them as lazy chunks next to webview.js. Created once.
import { createHighlighterCore } from "shiki/core";
import type { HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
export const PROBE_THEME = "github-dark";
export const PROBE_LANG = "typescript";
let highlighter: Promise<HighlighterCore> | undefined;
/** The memoized probe highlighter (github-dark + typescript). */
export function getProbeHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [import("shiki/themes/github-dark.mjs")],
    langs: [import("shiki/langs/typescript.mjs")],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}
