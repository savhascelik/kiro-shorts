// The phrase banks of the template narrator, one per narration language
// (template-en.ts, template-tr.ts, template-es.ts). Each beat has several
// variants; the narrator picks one per story with pick() from
// template-lines.ts. Every line is speakable (no symbols, paths or URLs) and
// never holds prompt text. Pure, no Node imports.
import type { Persona } from "@kiro-shorts/core-parser";
import type { NarrationLanguage } from "../../shared/settings";
import { EN } from "./template-en";
import { ES } from "./template-es";
import type { PersonaLines } from "./template-lines";
import { TR } from "./template-tr";
/** Most characters of one template narration line. */
export const TEMPLATE_LINE_CHARS = 110;
/** The story facts a template line may say. */
export interface StoryFacts {
  workflow: boolean;
  /** Workflow steps of a run, or prompts of a session. */
  count: number;
  files: number;
}
export interface TemplatePhrases {
  /** Said after the persona opener. */
  hook: readonly ((facts: StoryFacts) => string)[];
  work: readonly ((facts: StoryFacts) => string)[];
  /** `words` is the file name as words. */
  code: readonly ((words: string) => string)[];
  /** Where to look first; `words` is the most important changed file as words. */
  review: readonly ((words: string) => string)[];
  /** Said instead of `review` when no file name is known. */
  reviewDiff: string;
  failed: (runs: number) => string;
  passed: string;
  personas: Readonly<Record<Persona, PersonaLines>>;
}
const PHRASES: Readonly<Record<NarrationLanguage, TemplatePhrases>> = { en: EN, tr: TR, es: ES };
export function phrasesFor(language: NarrationLanguage): TemplatePhrases {
  return PHRASES[language];
}
export function personaLinesFor(language: NarrationLanguage, persona: Persona): PersonaLines {
  return PHRASES[language].personas[persona];
}
