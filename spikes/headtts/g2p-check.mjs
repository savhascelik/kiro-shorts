// Prints the phonemes HeadTTS's en-us G2P produces for narration-style
// inputs, to check how numbers and project words are read. No model needed.
// Run: node g2p-check.mjs
import { fileURLToPath } from "node:url";
import { spellNumbers } from "./spell-numbers.mjs";

const main = import.meta.resolve("@met4citizen/headtts");
const { Language } = await import(new URL("./language-en-us.mjs", main).href);
const language = new Language({ trace: 0 });
await language.loadDictionary(fileURLToPath(new URL("../dictionaries/en-us.txt", main)));

const inputs = [
  "186 files.",
  "8693 lines came, 981 went.",
  "1235 lines in, 0 out.",
  "13 steps, 4 test runs failed.",
  "8,693 lines and 186 files.",
  ["Kiro touched ", { type: "number", value: "186" }, " files."],
  "Kiro, worktree, steering, the reel director, Kokoro.",
];
for (const input of [...inputs, spellNumbers("186 files, 981 went, 1235 lines in.")]) {
  try {
    const { phonemes } = language.generate(input);
    console.log(`${JSON.stringify(input)}\n  -> ${phonemes.join("")}`);
  } catch (error) {
    console.log(`${JSON.stringify(input)}\n  -> ERROR ${error.message}`);
  }
}
