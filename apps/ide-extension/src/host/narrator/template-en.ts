// English phrases of the template narrator. Pure, no Node imports.
import { TEMPLATE_LINES } from "./template-lines";
import type { TemplatePhrases } from "./template-phrases";
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const unit = (workflow: boolean, n: number): string => (workflow ? plural(n, "workflow step", "workflow steps") : plural(n, "prompt", "prompts"));
export const EN: TemplatePhrases = {
  hook: [
    ({ workflow }) => (workflow ? "Here is what a Kiro workflow built." : "Here is what Kiro built with you."),
    ({ workflow, count }) =>
      workflow ? `A Kiro workflow took ${plural(count, "step", "steps")} on this one.` : `It took ${plural(count, "prompt", "prompts")} with Kiro to get here.`,
    ({ workflow }) => (workflow ? "This one is a full Kiro workflow run." : "This one is a single Kiro session."),
    ({ files }) => (files > 0 ? `Watch what changed in ${plural(files, "file", "files")}.` : "Watch how this one unfolded."),
  ],
  work: [
    ({ workflow, count, files }) => `${unit(workflow, count)} changed ${plural(files, "file", "files")}.`,
    ({ workflow, count, files }) => `Over ${unit(workflow, count)}, Kiro touched ${plural(files, "file", "files")}.`,
    ({ workflow, count, files }) =>
      `${workflow ? "Step by step" : "Prompt by prompt"}, ${unit(workflow, count)} reshaped ${plural(files, "file", "files")}.`,
  ],
  code: [
    (words) => `The key moment is in the ${words} file.`,
    (words) => `Look closely at the ${words} file.`,
    (words) => `The heart of it beats in the ${words} file.`,
  ],
  result: [
    (added, removed) => `${plural(added, "line", "lines")} in, ${removed} out.`,
    (added, removed) => `The tally: ${plural(added, "line", "lines")} added, ${removed} removed.`,
    (added, removed) => `${plural(added, "new line", "new lines")} arrived and ${removed} left.`,
  ],
  failed: (runs) => `${plural(runs, "test run", "test runs")} failed.`,
  passed: "The tests passed.",
  personas: TEMPLATE_LINES,
};
