// Sentences of the template narrator in each narration language, plus the
// persona openers and closers for Turkish and Spanish (English ones live in
// template-lines.ts). Every line is speakable: no symbols, paths or URLs.
// Pure, no Node imports.
import type { Persona } from "@kiro-shorts/core-parser";
import type { NarrationLanguage } from "../../shared/settings";
import { TEMPLATE_LINES, type PersonaLines } from "./template-lines";
export interface TemplatePhrases {
  /** Who did the work, said after the opener. */
  who: (workflow: boolean) => string;
  /** `steps` workflow steps or `prompts` prompts changed `files` files. */
  work: (workflow: boolean, count: number, files: number) => string;
  /** The code beat, `words` being the file name as words. */
  code: (words: string) => string;
  lines: (added: number, removed: number) => string;
  failed: (runs: number) => string;
  passed: string;
}
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const EN: TemplatePhrases = {
  who: (workflow) => (workflow ? "Here is what a Kiro workflow built." : "Here is what Kiro built with you."),
  work: (workflow, count, files) =>
    `${workflow ? plural(count, "workflow step", "workflow steps") : plural(count, "prompt", "prompts")} changed ${plural(files, "file", "files")}.`,
  code: (words) => `The key moment is in the ${words} file.`,
  lines: (added, removed) => `${plural(added, "line", "lines")} in, ${removed} out.`,
  failed: (runs) => `${plural(runs, "test run", "test runs")} failed.`,
  passed: "The tests passed.",
};
// Turkish counts take no plural suffix: "3 dosya", "2 adım".
const TR: TemplatePhrases = {
  who: (workflow) => (workflow ? "İşte bir Kiro workflow'unun kurdukları." : "İşte Kiro ile birlikte kurduklarınız."),
  work: (workflow, count, files) => `${count} ${workflow ? "workflow adımı" : "prompt"}, ${files} dosyayı değiştirdi.`,
  code: (words) => `Asıl an, ${words} dosyasında.`,
  lines: (added, removed) => `${added} satır eklendi, ${removed} satır silindi.`,
  failed: (runs) => `${runs} test çalıştırması başarısız oldu.`,
  passed: "Testler geçti.",
};
const ES: TemplatePhrases = {
  who: (workflow) => (workflow ? "Esto es lo que construyó un workflow de Kiro." : "Esto es lo que Kiro construyó contigo."),
  work: (workflow, count, files) =>
    `${workflow ? plural(count, "paso del workflow", "pasos del workflow") : plural(count, "prompt", "prompts")} ${count === 1 ? "cambió" : "cambiaron"} ${plural(files, "archivo", "archivos")}.`,
  code: (words) => `El momento clave está en el archivo ${words}.`,
  lines: (added, removed) => `${plural(added, "línea añadida", "líneas añadidas")}, ${plural(removed, "eliminada", "eliminadas")}.`,
  failed: (runs) => (runs === 1 ? "Falló una ejecución de pruebas." : `Fallaron ${runs} ejecuciones de pruebas.`),
  passed: "Las pruebas pasaron.",
};
const PHRASES: Readonly<Record<NarrationLanguage, TemplatePhrases>> = { en: EN, tr: TR, es: ES };
const TR_LINES: Readonly<Record<Persona, PersonaLines>> = {
  "crypt-keeper": {
    openers: ["Yaklaşın, lanetli küçük bir hikâye var.", "Bugün mahzenden bir şey sürünerek çıktı.", "Cesaretin varsa bu karanlık hikâyeyi dinle."],
    closers: ["Mahzen şimdilik sessiz.", "Çıkarken örümcek ağlarına dikkat et.", "Testler izin verirse iyi uykular."],
  },
  "mad-scientist": {
    openers: ["Laboratuvara!", "Laboratuvardan taze bir deney.", "Makineler uğuldadı ve plan şekillendi."],
    closers: ["Yaşıyor!", "Masadan bir yaratık daha kalktı.", "Laboratuvarın ışıkları onayla titriyor."],
  },
  ghost: {
    openers: ["Belgelerin arasında yumuşak bir fısıltı dolaşıyor.", "Çok uzun zaman önce, tam bu depoda.", "Sayfalar yazılanları hatırlıyor."],
    closers: ["Bu sözler bir süre dosyalarda dolaşacak.", "Depo hatırlıyor.", "Ve mürekkep, bir hayalet gibi sessizce kuruyor."],
  },
};
const ES_LINES: Readonly<Record<Persona, PersonaLines>> = {
  "crypt-keeper": {
    openers: ["Acércate para un pequeño cuento maldito.", "Algo salió arrastrándose de la cripta hoy.", "Escucha esta historia sombría, si te atreves."],
    closers: ["La cripta se calla, por ahora.", "Cuidado con las telarañas al salir.", "Que duermas bien, si las pruebas te dejan."],
  },
  "mad-scientist": {
    openers: ["¡Al laboratorio!", "Recién salido del laboratorio, un nuevo experimento.", "Las máquinas zumbaron y el plan tomó forma."],
    closers: ["¡Está vivo!", "Otra criatura se levanta de la mesa.", "Las luces del laboratorio parpadean con aprobación."],
  },
  ghost: {
    openers: ["Un susurro suave recorre la documentación.", "Hace mucho tiempo, en este mismo repositorio.", "Las páginas recuerdan lo que se escribió."],
    closers: ["Las palabras rondarán estos archivos un tiempo.", "El repositorio recuerda.", "Y la tinta se asienta, callada como un fantasma."],
  },
};
const LINES: Readonly<Record<NarrationLanguage, Readonly<Record<Persona, PersonaLines>>>> = {
  en: TEMPLATE_LINES,
  tr: TR_LINES,
  es: ES_LINES,
};
export function phrasesFor(language: NarrationLanguage): TemplatePhrases {
  return PHRASES[language];
}
export function personaLinesFor(language: NarrationLanguage, persona: Persona): PersonaLines {
  return LINES[language][persona];
}
