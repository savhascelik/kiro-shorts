import { describe, expect, it } from "vitest";
import { numberToWords, PRONUNCIATIONS, speechInput } from "../src/host/tts/speech-input";
describe("numberToWords", () => {
  it("joins tens and ones with a space, never a hyphen", () => {
    expect(numberToWords(93)).toBe("ninety three");
    expect(numberToWords(92)).toBe("ninety two");
    expect(numberToWords(40)).toBe("forty");
    expect(numberToWords(7)).toBe("seven");
    expect(numberToWords(0)).toBe("zero");
  });
  it("spells hundreds, thousands and millions", () => {
    expect(numberToWords(186)).toBe("one hundred eighty six");
    expect(numberToWords(1235)).toBe("one thousand two hundred thirty five");
    expect(numberToWords(2_000_001)).toBe("two million one");
    expect(/-/.test(numberToWords(987_654_321))).toBe(false);
  });
});
describe("speechInput", () => {
  it("keeps plain text as one item", () => {
    expect(speechInput("Kiro wrote the tests.")).toEqual(["Kiro wrote the tests. "]);
  });
  it("speaks a number as words and keeps its digits as the subtitle", () => {
    expect(speechInput("Ninety-three tests, 93 passed.")[1]).toEqual({ type: "speech", value: "ninety three ", subtitles: "93 " });
    const items = speechInput("It ran 1,235 checks");
    expect(items).toContainEqual({ type: "speech", value: "one thousand two hundred thirty five ", subtitles: "1,235 " });
  });
  it("replaces a word of the pronunciation table by a phonetic item with the word as subtitle", () => {
    expect(PRONUNCIATIONS["hummed"]).toBe("hˈʌmd");
    expect(speechInput("The lab hummed, then slept.")).toEqual([
      "The lab ",
      { type: "phonetic", value: "hˈʌmd ", subtitles: "hummed " },
      ", then slept. ",
    ]);
    expect(speechInput("HUMMED")).toEqual([{ type: "phonetic", value: "hˈʌmd ", subtitles: "HUMMED " }]);
  });
  it("leaves Kiro to the dictionary rules", () => {
    expect(speechInput("Kiro")).toEqual(["Kiro "]);
  });
});
