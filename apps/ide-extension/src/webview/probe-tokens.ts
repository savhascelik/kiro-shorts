// Keyed, positioned tokens for the probe composition: a fixed two-step
// TypeScript snippet tokenized with `codeToKeyedTokens`, keys matched across
// the steps with `syncTokenKeys`. Prepared once, never per frame.
import { codeToKeyedTokens, syncTokenKeys } from "@shikijs/magic-move/core";
import type { KeyedToken } from "@shikijs/magic-move/core";
import type { HighlighterCore } from "shiki/core";
import { PROBE_LANG, PROBE_THEME } from "./probe-highlighter";
export const PROBE_BEFORE = ["function greet(name: string) {", '  return "Hello " + name;', "}"].join("\n");
export const PROBE_AFTER = [
  "export function greet(name: string): string {",
  "  const greeting = `Hello, ${name}!`;",
  "  return greeting;",
  "}",
].join("\n");
export interface ProbeToken {
  key: string;
  content: string;
  color: string | undefined;
  line: number;
  column: number;
}
export interface ProbeTokens {
  from: ProbeToken[];
  to: ProbeToken[];
  bg: string;
  fg: string;
}
/** Line and column of each visible token; newline-only tokens are dropped. */
function position(tokens: readonly KeyedToken[]): ProbeToken[] {
  const out: ProbeToken[] = [];
  let line = 0;
  let column = 0;
  for (const token of tokens) {
    const parts = token.content.split("\n");
    const first = parts[0] ?? "";
    if (first !== "") out.push({ key: token.key, content: first, color: token.color, line, column });
    if (parts.length > 1) {
      line += parts.length - 1;
      column = (parts[parts.length - 1] ?? "").length;
    } else {
      column += first.length;
    }
  }
  return out;
}
/** Prepares both steps of the probe snippet. Deterministic. */
export function prepareProbeTokens(highlighter: HighlighterCore): ProbeTokens {
  const options = { lang: PROBE_LANG, theme: PROBE_THEME };
  const synced = syncTokenKeys(
    codeToKeyedTokens(highlighter, PROBE_BEFORE, options),
    codeToKeyedTokens(highlighter, PROBE_AFTER, options),
  );
  return {
    from: position(synced.from.tokens),
    to: position(synced.to.tokens),
    bg: synced.to.bg ?? "#0d1117",
    fg: synced.to.fg ?? "#e6edf3",
  };
}
