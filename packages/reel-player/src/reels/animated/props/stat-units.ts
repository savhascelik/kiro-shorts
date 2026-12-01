// Units of the story numbers on stat props, in the short's language, and
// digit grouping done by hand. No Intl or toLocale*: the same number and
// language always give the same text on every machine.
import type { Stat } from "@kiro-shorts/scene-script";
/** The unit of a stat for a count of 1 (`one`) and for every other count. */
export interface UnitForms {
  one: string;
  other: string;
}
const same = (word: string): UnitForms => ({ one: word, other: word });
/** Units by language; a language without a separate singular uses one form. */
export const STAT_UNITS: Readonly<Record<"en" | "tr" | "es", Readonly<Record<Stat, UnitForms>>>> = {
  en: {
    files: { one: "file", other: "files" },
    added: { one: "line added", other: "lines added" },
    removed: { one: "line removed", other: "lines removed" },
    steps: { one: "step", other: "steps" },
    turns: { one: "prompt", other: "prompts" },
    "tests-passed": { one: "test passed", other: "tests passed" },
    "tests-failed": { one: "test failed", other: "tests failed" },
  },
  tr: {
    files: same("dosya"),
    added: same("satır eklendi"),
    removed: same("satır silindi"),
    steps: same("adım"),
    turns: same("istem"),
    "tests-passed": same("test geçti"),
    "tests-failed": same("test kaldı"),
  },
  es: {
    files: { one: "archivo", other: "archivos" },
    added: { one: "línea añadida", other: "líneas añadidas" },
    removed: { one: "línea eliminada", other: "líneas eliminadas" },
    steps: { one: "paso", other: "pasos" },
    turns: { one: "indicación", other: "indicaciones" },
    "tests-passed": { one: "prueba superada", other: "pruebas superadas" },
    "tests-failed": { one: "prueba fallida", other: "pruebas fallidas" },
  },
};
type UnitLanguage = keyof typeof STAT_UNITS;
const isUnitLanguage = (language: string): language is UnitLanguage => language === "en" || language === "tr" || language === "es";
/** The digit group separator of each language. */
const GROUP_SEPARATOR: Readonly<Record<UnitLanguage, string>> = { en: ",", tr: ".", es: "." };
/** The unit of `stat` for `value` in `language`; an unknown language uses English. */
export function statUnit(stat: Stat, value: number, language: string): string {
  const forms = STAT_UNITS[isUnitLanguage(language) ? language : "en"][stat];
  return value === 1 ? forms.one : forms.other;
}
/** `n` rounded to an integer with its digits grouped by three (`8,677` in English, `8.677` in Turkish and Spanish). */
export function formatCount(n: number, language: string): string {
  const rounded = Number.isFinite(n) ? Math.round(n) : 0;
  const digits = String(Math.abs(rounded));
  const separator = GROUP_SEPARATOR[isUnitLanguage(language) ? language : "en"];
  let grouped = "";
  for (let end = digits.length; end > 0; end -= 3) {
    const group = digits.slice(Math.max(0, end - 3), end);
    grouped = grouped === "" ? group : `${group}${separator}${grouped}`;
  }
  return rounded < 0 ? `-${grouped}` : grouped;
}
