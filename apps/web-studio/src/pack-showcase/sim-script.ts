// The "Run in Kiro" simulation of the static showcase: a few seconds of the
// events the extension really sees for one story (hook, tools or workflow
// steps, the git tree diff, Stop, grouping, the narrator, the badge), built
// only from the story's card in the demo pack. Deterministic, no DOM.
import type { LoadedShort, PackCardFile } from "./pack-types";

/** How long one simulation runs before the short starts. */
export const SIM_TOTAL_MS = 4600;
/** Most file or step lines in one simulation. */
const MAX_LINES = 3;

export type SimKind = "hook" | "tool" | "step" | "git" | "stop" | "story" | "narrator" | "badge";

export interface SimEvent {
  atMs: number;
  kind: SimKind;
  /** Left column: the hook or source of the event. */
  label: string;
  text: string;
}

/** A 7-digit hex id that looks like a short git hash, derived from `seed`. */
export function fakeHash(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0").slice(0, 7);
}

/** The last two segments of a path. */
function shortPath(file: PackCardFile): string {
  return file.path.split("/").slice(-2).join("/");
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

function workLines(short: LoadedShort): Omit<SimEvent, "atMs">[] {
  const { card } = short.record;
  if (card.kind === "workflow-run") {
    const shown = Math.min(card.steps, MAX_LINES);
    const lines: Omit<SimEvent, "atMs">[] = [{ kind: "step", label: "workflow", text: `run started, ${plural(card.steps, "step")}` }];
    for (let i = 1; i <= shown; i++) {
      const step = i === shown ? card.steps : i;
      lines.push({ kind: "step", label: "workflow", text: `step ${step} of ${card.steps} done${i === shown - 1 && card.steps > shown ? " …" : ""}` });
    }
    return lines;
  }
  const lines: Omit<SimEvent, "atMs">[] = card.files
    .slice(0, MAX_LINES)
    .map((file) => ({ kind: "tool" as const, label: "PostToolUse", text: `fs_write ${shortPath(file)}  +${file.added} -${file.removed}` }));
  if (card.files.length === 0) lines.push({ kind: "tool", label: "PostToolUse", text: "execute_pwsh" });
  return lines;
}

function testLine(short: LoadedShort): Omit<SimEvent, "atMs"> | null {
  const { passed, failed } = short.record.card.testRuns;
  if (passed + failed === 0) return null;
  const parts = [passed > 0 ? `${passed} passed` : "", failed > 0 ? `${failed} failed` : ""].filter((part) => part !== "");
  return { kind: "tool", label: "PostToolUse", text: `execute_pwsh pnpm test, test runs: ${parts.join(", ")}` };
}

/** The events of one simulated Kiro run of `short`, spread over SIM_TOTAL_MS. */
export function buildSimulation(short: LoadedShort): SimEvent[] {
  const { card, storyboard } = short.record;
  const start = fakeHash(`${short.storyId}#start`);
  const end = fakeHash(`${short.storyId}#end`);
  const totals = card.totals ?? { files: card.files.length, added: 0, removed: 0 };
  const test = testLine(short);
  const story =
    card.kind === "workflow-run"
      ? `grouped as one workflow run (${plural(card.steps, "step")}), worth a short`
      : `grouped as one session (${plural(card.turns, "prompt")}), worth a short`;
  const lines: Omit<SimEvent, "atMs">[] = [
    { kind: "hook", label: "UserPromptSubmit", text: `prompt redacted, tree snapshot ${start}` },
    ...workLines(short),
    ...(test === null ? [] : [test]),
    { kind: "stop", label: "Stop", text: `tree snapshot ${end}` },
    { kind: "git", label: "git diff", text: `${start}..${end}: ${plural(totals.files, "file")}, +${totals.added} -${totals.removed}` },
    { kind: "story", label: "story", text: story },
    { kind: "narrator", label: "narrator", text: `${storyboard.persona} wrote "${storyboard.title}"` },
    { kind: "badge", label: "Reels", text: "Shorts +1" },
  ];
  const gap = SIM_TOTAL_MS / lines.length;
  return lines.map((line, i) => ({ ...line, atMs: Math.round(i * gap) }));
}
