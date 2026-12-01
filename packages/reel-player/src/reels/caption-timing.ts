// Word timing of a karaoke caption: each word of the narration gets an
// integer frame span inside the caption's Sequence, weighted by its length.
// Pure and deterministic: identical text and duration give identical spans.

/** One word of a caption and the local frames it is spoken in, `[from, to)`. */
export interface WordSpan {
  word: string;
  from: number;
  to: number;
}

/** Frames kept free after the last word so the line settles before the cut. */
const TAIL_FRAMES = 6;

/**
 * Splits `text` into words and spreads them across `[leadIn, duration - 6]`.
 * Each word weighs its length plus 2, so short words still get a beat.
 */
export function wordSpans(text: string, durationInFrames: number, leadIn = 6): WordSpan[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return [];
  const start = Math.max(0, Math.floor(leadIn));
  const end = Math.max(start + words.length, Math.floor(durationInFrames) - TAIL_FRAMES);
  const weights = words.map((word) => word.length + 2);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const span = end - start;
  const spans: WordSpan[] = [];
  let acc = 0;
  let from = start;
  words.forEach((word, index) => {
    acc += weights[index] ?? 0;
    const to = index === words.length - 1 ? end : start + Math.round((acc / total) * span);
    const safeTo = Math.max(to, from + 1);
    spans.push({ word, from, to: safeTo });
    from = safeTo;
  });
  return spans;
}

/** Index of the word being spoken at `frame` (the last started), or -1 before the first. */
export function activeWord(spans: readonly WordSpan[], frame: number): number {
  let active = -1;
  spans.forEach((span, index) => {
    if (frame >= span.from) active = index;
  });
  return active;
}
