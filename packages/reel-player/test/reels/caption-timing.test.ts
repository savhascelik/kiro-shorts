// Word timing of the karaoke caption: spans cover the caption in order,
// longer words get more frames, and the result is deterministic.
import { describe, expect, it } from "vitest";
import { activeWord, wordSpans } from "../../src/reels/caption-timing";

describe("wordSpans", () => {
  it("splits on whitespace and spans [leadIn, duration - 6] in order", () => {
    const spans = wordSpans("  The crypt   opened wide ", 120);
    expect(spans.map((span) => span.word)).toEqual(["The", "crypt", "opened", "wide"]);
    expect(spans[0]?.from).toBe(6);
    expect(spans[spans.length - 1]?.to).toBe(114);
    spans.forEach((span, index) => {
      expect(Number.isInteger(span.from) && Number.isInteger(span.to)).toBe(true);
      expect(span.to).toBeGreaterThan(span.from);
      if (index > 0) expect(span.from).toBe(spans[index - 1]?.to);
    });
  });

  it("gives longer words more frames", () => {
    const [short, long] = wordSpans("a extraordinary", 200);
    expect((long?.to ?? 0) - (long?.from ?? 0)).toBeGreaterThan((short?.to ?? 0) - (short?.from ?? 0));
  });

  it("honours a custom lead-in and returns [] for blank text", () => {
    expect(wordSpans("one two", 90, 20)[0]?.from).toBe(20);
    expect(wordSpans("   ", 90)).toEqual([]);
  });

  it("is deterministic", () => {
    const text = "Five workflow steps changed twelve files tonight.";
    expect(wordSpans(text, 240)).toEqual(wordSpans(text, 240));
  });

  it("keeps every word at least one frame when the caption is short", () => {
    const spans = wordSpans("one two three four five six seven eight", 10);
    spans.forEach((span) => expect(span.to - span.from).toBeGreaterThanOrEqual(1));
  });
});

describe("activeWord", () => {
  const spans = wordSpans("one two three", 90);

  it("is -1 before the first word and the last index after the end", () => {
    expect(activeWord(spans, 0)).toBe(-1);
    expect(activeWord(spans, 6)).toBe(0);
    expect(activeWord(spans, 500)).toBe(2);
  });

  it("never decreases as the frame grows", () => {
    let last = -1;
    for (let frame = 0; frame < 90; frame += 1) {
      const index = activeWord(spans, frame);
      expect(index).toBeGreaterThanOrEqual(last);
      last = index;
    }
  });
});
