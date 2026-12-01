// Text preparation before HeadTTS: spells numbers (see spell-numbers.mjs) and
// replaces words its rule-based G2P reads wrongly with a `phonetic` item.
import { spellNumbers } from "./spell-numbers.mjs";

// Word (lower case) -> IPA, with the spelling shown as the subtitle.
//   "Kiro": the fallback reads "kai-ro" (kIɹO); the product says "kee-roh".
//   "hummed": the fallback reads two syllables ("hum-med"); it is one.
export const PRONUNCIATIONS = {
  kiro: "kˈiɹO",
  hummed: "hˈʌmd",
};

const OVERRIDE = new RegExp(`\\b(${Object.keys(PRONUNCIATIONS).join("|")})\\b`, "i");

/** HeadTTS input items for one narration line: text chunks and phonetic overrides. */
export function prepare(line) {
  return spellNumbers(line)
    .split(new RegExp(OVERRIDE.source, "gi"))
    .filter(Boolean)
    .map((part) => {
      const ipa = PRONUNCIATIONS[part.toLowerCase()];
      return ipa === undefined ? part : { type: "phonetic", value: ipa, subtitles: part };
    });
}

/**
 * How many spoken words each whitespace token of `line` becomes: a number
 * becomes several words, every other token one. Used to give each token of
 * the narration its own start and end time.
 */
export function tokenWordCounts(line) {
  return line
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => ({ token, count: spellNumbers(token).split(/\s+/).filter(Boolean).length }));
}
