// Tokenizes every CodeStep of a Reel before playback (Requirement 8.4).
// Runs once per Reel and Highlighter, never per frame. The input is an already
// redacted Reel from core-parser (Requirement 11.1); this module never
// inspects or rewrites the code text, so lines stay verbatim (Requirement 8.8).
import { codeToKeyedTokens, syncTokenKeys } from "@shikijs/magic-move/core";
import type { CodeStep, Reel, Scene } from "@kiro-shorts/core-parser";
import type { HighlighterCore } from "shiki/core";
import { layoutTokens } from "./code-layout";
import type { PositionedSegment } from "./code-layout";
import { REEL_THEME, resolveGrammar } from "./highlighter";

/** One code line of a CodeStep, for the gutter and the plain fallback. */
export interface PositionedLine {
  /** 0-based row in the code area. */
  line: number;
  /** Gutter line number: `startLine + line` (Requirement 8.3). */
  number: number;
  /** Verbatim line text (Requirement 8.8). */
  text: string;
}

/** Prepared code for one `code` Scene. */
export interface PreparedCodeScene {
  /** `tokens` when highlighted; `plain` when the Highlighter failed (Requirement 8.7). */
  kind: "tokens" | "plain";
  /** Grammar used for tokenization (Requirement 8.5). */
  lang: string;
  before: PositionedLine[];
  after: PositionedLine[];
  /** Keyed, positioned segments of the `before` step; empty for `plain`. */
  from: PositionedSegment[];
  /** Keyed, positioned segments of the `after` step; empty for `plain`. */
  to: PositionedSegment[];
  /** Widest line of either step, in visual columns (tabs expanded). */
  maxColumns: number;
  /** Line count of the longer step. */
  maxLines: number;
  /** Theme background color; only set for `tokens`. */
  bg?: string;
}

/** Prepared code by Scene index; `undefined` for non-code Scenes. */
export type PreparedCode = ReadonlyArray<PreparedCodeScene | undefined>;

const EMPTY_STEP: CodeStep = { code: [], startLine: 1 };

function positionedLines(step: CodeStep): PositionedLine[] {
  return step.code.map((text, line) => ({ line, number: step.startLine + line, text }));
}

/** Widest line in visual columns, using the same tab-aware grid as the tokens. */
function widestColumns(segments: readonly PositionedSegment[]): number {
  let max = 0;
  for (const segment of segments) max = Math.max(max, segment.column + segment.width);
  return max;
}

/** Lays out a step as one uncolored token, only to measure its width. */
function plainSegments(code: string): PositionedSegment[] {
  return layoutTokens([{ key: "plain", content: code }]);
}

function prepareScene(scene: Scene, highlighter: HighlighterCore | null): PreparedCodeScene {
  const before = scene.before ?? EMPTY_STEP;
  const after = scene.after ?? EMPTY_STEP;
  const codeBefore = before.code.join("\n");
  const codeAfter = after.code.join("\n");
  const lang = resolveGrammar(scene.language);
  const maxLines = Math.max(before.code.length, after.code.length);
  const lines = { before: positionedLines(before), after: positionedLines(after) };

  if (highlighter === null) {
    const maxColumns = Math.max(
      widestColumns(plainSegments(codeBefore)),
      widestColumns(plainSegments(codeAfter)),
    );
    return { kind: "plain", lang, ...lines, from: [], to: [], maxColumns, maxLines };
  }

  const options = { lang, theme: REEL_THEME };
  const synced = syncTokenKeys(
    codeToKeyedTokens(highlighter, codeBefore, options),
    codeToKeyedTokens(highlighter, codeAfter, options),
  );
  const from = layoutTokens(synced.from.tokens);
  const to = layoutTokens(synced.to.tokens);
  const prepared: PreparedCodeScene = {
    kind: "tokens",
    lang,
    ...lines,
    from,
    to,
    maxColumns: Math.max(widestColumns(from), widestColumns(to)),
    maxLines,
  };
  const bg = synced.to.bg ?? synced.from.bg;
  if (bg !== undefined) prepared.bg = bg;
  return prepared;
}

/**
 * Plain (uncolored) prepared code for one Scene. `SceneView` uses it as the
 * fallback when a `code` Scene arrives without prepared code.
 */
export function preparePlainCodeScene(scene: Scene): PreparedCodeScene {
  return prepareScene(scene, null);
}
/**
 * Prepares every `code` Scene of a Reel. With a Highlighter, both steps are
 * tokenized with `codeToKeyedTokens`, their keys synced with `syncTokenKeys`,
 * and laid out with `layoutTokens`. With `null` (Highlighter failed), every
 * code Scene is `plain` (Requirement 8.7). Deterministic for identical input.
 */
export function prepareReelCode(reel: Reel, highlighter: HighlighterCore | null): PreparedCode {
  return reel.scenes.map((scene) =>
    scene.kind === "code" ? prepareScene(scene, highlighter) : undefined,
  );
}
