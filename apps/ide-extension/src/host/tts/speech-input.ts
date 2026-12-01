// Turns narration text into HeadTTS input. HeadTTS 1.4.0's English G2P reads
// numbers of 100 and more digit by digit or like years, so whole numbers are
// spelled out as `speech` items whose subtitle keeps the digits. Words in the
// pronunciation table become `phonetic` items. The subtitle of an item is the
// word the real word timings report, so captions keep the original text.
export type HeadInput = string | { type: "speech" | "phonetic"; value: string; subtitles: string };
/**
 * Pronunciations the dictionary and the letter-to-sound rules get wrong, in
 * the phoneme alphabet of the model. Past-tense forms of "m" verbs such as
 * "hummed" are missing from the dictionary and come out as "hum-med". Add a
 * word here after listening to it; matching is case-insensitive.
 */
export const PRONUNCIATIONS: Readonly<Record<string, string>> = Object.freeze({
  hummed: "hˈʌmd",
  strummed: "stɹˈʌmd",
  trimmed: "tɹˈɪmd",
  skimmed: "skˈɪmd",
  dimmed: "dˈɪmd",
});
const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES: readonly (readonly [number, string])[] = [
  [1e9, "billion"],
  [1e6, "million"],
  [1e3, "thousand"],
];
function belowThousand(value: number): string {
  const words: string[] = [];
  let n = value;
  if (n >= 100) {
    words.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) {
    // A space, not a hyphen: the dictionary has no "ninety-three" and would read it as "nin-eh-tee".
    words.push(n % 10 === 0 ? `${TENS[n / 10]}` : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`);
  } else if (n > 0 || words.length === 0) {
    words.push(`${ONES[n]}`);
  }
  return words.join(" ");
}
/** A non-negative integer below 1e12 as English words ("ninety three"). */
export function numberToWords(n: number): string {
  if (n < 1000) return belowThousand(n);
  const words: string[] = [];
  let rest = n;
  for (const [value, name] of SCALES) {
    if (rest >= value) {
      words.push(`${belowThousand(Math.floor(rest / value))} ${name}`);
      rest %= value;
    }
  }
  if (rest > 0) words.push(belowThousand(rest));
  return words.join(" ");
}
const TOKEN = /\b\d{1,3}(?:,\d{3})+\b|\b\d+\b|[A-Za-z][A-Za-z']*/g;
/** HeadTTS input for `text`; a plain string when nothing needs special handling. */
export function speechInput(text: string): HeadInput[] {
  const items: HeadInput[] = [];
  let plain = "";
  let last = 0;
  const flush = (): void => {
    if (plain !== "") items.push(plain);
    plain = "";
  };
  for (const match of text.matchAll(TOKEN)) {
    const token = match[0];
    const index = match.index ?? 0;
    let special: HeadInput | null = null;
    if (/^\d/.test(token)) {
      const n = Number(token.replace(/,/g, ""));
      if (Number.isSafeInteger(n) && n < 1e12) special = { type: "speech", value: numberToWords(n), subtitles: token };
    } else {
      const ipa = Object.prototype.hasOwnProperty.call(PRONUNCIATIONS, token.toLowerCase()) ? PRONUNCIATIONS[token.toLowerCase()] : undefined;
      if (ipa !== undefined) special = { type: "phonetic", value: ipa, subtitles: token };
    }
    if (special === null) continue;
    plain += text.slice(last, index);
    flush();
    items.push(special);
    last = index + token.length;
  }
  plain += text.slice(last);
  flush();
  // HeadTTS reads items back to back, so each item ends with a space.
  return items.flatMap((item): HeadInput[] => {
    if (typeof item !== "string") return [{ ...item, value: `${item.value} `, subtitles: `${item.subtitles} ` }];
    return item.trim() === "" ? [] : [`${item.trim()} `];
  });
}
