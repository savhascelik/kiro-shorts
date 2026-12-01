// Persona lines of the template narrator. Each story picks one opener and one
// closer by its id, so the same phrase does not end every short. Every line
// is speakable: no symbols, paths or URLs.
import type { Persona } from "@kiro-shorts/core-parser";
export interface PersonaLines {
  openers: readonly string[];
  closers: readonly string[];
}
export const TEMPLATE_LINES: Readonly<Record<Persona, PersonaLines>> = {
  "crypt-keeper": {
    openers: ["Gather close for a cursed little tale.", "Something crawled out of the crypt today.", "Hear this grim story, if you dare."],
    closers: ["The crypt grows quiet, for now.", "Mind the cobwebs on your way out.", "Sleep well, if the tests let you."],
  },
  "mad-scientist": {
    openers: ["To the laboratory!", "Fresh from the lab, a new experiment.", "The machines hummed and the plan took shape."],
    closers: ["It lives!", "Another creature walks off the table.", "The lab lights flicker with approval."],
  },
  ghost: {
    openers: ["A soft whisper drifts through the docs.", "Long ago, in this very repository.", "The pages remember what was written."],
    closers: ["The words will haunt these files a while.", "The repository remembers.", "And the ink settles, quiet as a ghost."],
  },
};
/** Deterministic index into a list of `length` items for `key`. */
export function pick(key: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  // Mix the low bits: with base 31 alone, keys that differ in one character
  // fall into one or two buckets modulo 4.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x45d9f3b) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return length === 0 ? 0 : hash % length;
}
