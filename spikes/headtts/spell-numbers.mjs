// Spells whole numbers as English words before text reaches HeadTTS.
// HeadTTS 1.4.0's en-us G2P reads 100-999 digit by digit ("186" becomes
// "one eight six") and 1001-1999 like years ("1235" becomes "twelve
// thirty-five"), and its `number` input item throws. Narration counts files,
// lines and steps, so an integration needs this step.
const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = [
  [1e9, "billion"],
  [1e6, "million"],
  [1e3, "thousand"],
];

function belowThousand(n) {
  const words = [];
  if (n >= 100) {
    words.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) {
    words.push(n % 10 ? `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}` : TENS[n / 10]);
  } else if (n > 0 || words.length === 0) {
    words.push(ONES[n]);
  }
  return words.join(" ");
}

/** Converts a non-negative integer to English words. */
export function numberToWords(n) {
  if (n < 1000) return belowThousand(n);
  const words = [];
  for (const [value, name] of SCALES) {
    if (n >= value) {
      words.push(`${belowThousand(Math.floor(n / value))} ${name}`);
      n %= value;
    }
  }
  if (n > 0) words.push(belowThousand(n));
  return words.join(" ");
}

/** Replaces every whole number (with optional thousands commas) in `text`. */
export function spellNumbers(text) {
  return text.replace(/\b\d{1,3}(?:,\d{3})+\b|\b\d+\b/g, (m) => {
    const n = Number(m.replace(/,/g, ""));
    return Number.isSafeInteger(n) && n < 1e12 ? numberToWords(n) : m;
  });
}
