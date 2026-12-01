// Spanish phrases and persona lines of the template narrator. Pure, no Node
// imports.
import type { TemplatePhrases } from "./template-phrases";
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const unit = (workflow: boolean, n: number): string =>
  workflow ? plural(n, "paso del workflow", "pasos del workflow") : plural(n, "prompt", "prompts");
const verb = (n: number, one: string, many: string): string => (n === 1 ? one : many);
export const ES: TemplatePhrases = {
  hook: [
    ({ workflow }) => (workflow ? "Esto es lo que construyó un workflow de Kiro." : "Esto es lo que Kiro construyó contigo."),
    ({ workflow, count }) =>
      workflow ? `Un workflow de Kiro dio ${plural(count, "paso", "pasos")} para esto.` : `Llegar aquí llevó ${plural(count, "prompt", "prompts")} con Kiro.`,
    ({ workflow }) => (workflow ? "Esta es una ejecución completa de un workflow de Kiro." : "Esta es la historia de una sesión de Kiro."),
    ({ files }) => (files > 0 ? `Mira lo que cambió en ${plural(files, "archivo", "archivos")}.` : "Mira cómo se desarrolló esto."),
  ],
  work: [
    ({ workflow, count, files }) => `${unit(workflow, count)} ${verb(count, "cambió", "cambiaron")} ${plural(files, "archivo", "archivos")}.`,
    ({ workflow, count, files }) => `En ${unit(workflow, count)}, Kiro tocó ${plural(files, "archivo", "archivos")}.`,
    ({ workflow, count, files }) =>
      `${workflow ? "Paso a paso" : "Prompt a prompt"}, ${unit(workflow, count)} ${verb(count, "dio", "dieron")} nueva forma a ${plural(files, "archivo", "archivos")}.`,
  ],
  code: [
    (words) => `El momento clave está en el archivo ${words}.`,
    (words) => `Mira de cerca el archivo ${words}.`,
    (words) => `El corazón de todo late en el archivo ${words}.`,
  ],
  result: [
    (added, removed) => `${plural(added, "línea añadida", "líneas añadidas")}, ${plural(removed, "eliminada", "eliminadas")}.`,
    (added, removed) => `El balance: ${plural(added, "línea añadida", "líneas añadidas")} y ${plural(removed, "eliminada", "eliminadas")}.`,
    (added, removed) => `Llegaron ${plural(added, "línea nueva", "líneas nuevas")} y ${removed === 1 ? "se fue una" : `se fueron ${removed}`}.`,
  ],
  failed: (runs) => (runs === 1 ? "Falló una ejecución de pruebas." : `Fallaron ${runs} ejecuciones de pruebas.`),
  passed: "Las pruebas pasaron.",
  personas: {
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
  },
};
