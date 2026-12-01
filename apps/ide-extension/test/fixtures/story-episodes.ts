// Synthetic episodes with the timing pattern recorded on 2026-12-01 (no real
// prompt text): an orchestrator turn that runs a workflow, the workflow
// creator starting inside it, five chained step sessions 0.6 to 2 s apart,
// each recorded twice (global hook, then the old workspace hook 0.4 s later),
// one step paused for 4.9 h, the run's notification, a later user turn and a
// synthetic spike-check episode.
import { SPIKE_CHECK_SESSION, safeSessionId, type Episode, type HookScope } from "../../src/shared/episode";
export interface EpisodeSpec {
  session: string;
  start: number | null;
  stop: number;
  prompt: string | null;
  tools?: string[];
  scope?: HookScope;
  synthetic?: boolean;
  treeStart?: string | null;
  treeEnd?: string | null;
  changes?: string[];
  testRuns?: { passed: number; failed: number };
}
/** An episode built from `spec`, with the id the recorder would give it. */
export function episode(spec: EpisodeSpec): Episode {
  const built: Episode = {
    v: 1,
    id: `${spec.stop}-${safeSessionId(spec.session)}`,
    sessionId: spec.session,
    scope: spec.scope ?? "global",
    synthetic: spec.synthetic ?? false,
    startedAt: spec.start,
    stoppedAt: spec.stop,
    writtenAt: spec.stop + 50,
    prompt: spec.prompt,
    tools: (spec.tools ?? []).map((name) => ({ name, count: 1 })),
    files: [],
    treeStart: spec.treeStart ?? null,
    treeEnd: spec.treeEnd ?? null,
    changes: (spec.changes ?? []).map((path) => ({ status: "M", path })),
    eventCount: 3,
  };
  if (spec.testRuns !== undefined) built.testRuns = spec.testRuns;
  return built;
}
/** The double install recorded the same turn again 0.4 s later in workspace scope. */
export function duplicate(original: Episode): Episode {
  return episode({
    session: original.sessionId,
    start: original.startedAt === null ? null : original.startedAt + 400,
    stop: original.stoppedAt + 400,
    prompt: original.prompt,
    tools: original.tools.map((tool) => tool.name),
    scope: "workspace",
  });
}
export const T0 = 1796112256918;
const tree = (n: number): string => n.toString(16).padStart(40, "0");
export const ROOT_TURN = episode({
  session: "sess_orchestrator",
  start: T0,
  stop: 1796112360117,
  prompt: "Plan the story feed and launch the build workflow.",
  tools: ["readFile", "run_workflow"],
  treeStart: tree(1),
  treeEnd: tree(1),
});
export const CREATOR = episode({
  session: "sess_creator",
  start: 1796112338734,
  stop: 1796112383734,
  prompt:
    '<workflow_prompt>\nTask: turn the kiro-shorts IDE extension (apps/ide-extension, v0.1.0) from "one boring reel per prompt" into a narrated story feed. Read e:\\work\\x\\plan.md first.\n</workflow_prompt>',
  tools: ["create_workflow"],
  treeStart: tree(1),
  treeEnd: tree(1),
});
const STEP_GAPS = [600, 1200, 2000, 900, 1500];
const STEP_DURATIONS = [240_000, 17_640_000, 300_000, 180_000, 420_000];
function chainSteps(): Episode[] {
  const steps: Episode[] = [];
  let previousStop = CREATOR.stoppedAt;
  STEP_GAPS.forEach((gap, index) => {
    const start = previousStop + gap;
    const stop = start + (STEP_DURATIONS[index] ?? 0);
    steps.push(
      episode({
        session: `sess_step_${index + 1}`,
        start,
        stop,
        prompt: `Read FIRST e:\\work\\tasks\\FEAT-00${index + 1}.json and implement step ${index + 1}.`,
        tools: ["readFile", "strReplace", "executePwsh"],
        treeStart: tree(10 + index),
        treeEnd: tree(11 + index),
        testRuns: { passed: 1, failed: index === 2 ? 1 : 0 },
      }),
    );
    previousStop = stop;
  });
  return steps;
}
export const STEPS = chainSteps();
const lastStep = STEPS[STEPS.length - 1] ?? CREATOR;
export const SPIKE = episode({
  session: SPIKE_CHECK_SESSION,
  start: null,
  stop: (STEPS[0]?.stoppedAt ?? T0) + 3000,
  prompt: null,
  synthetic: true,
});
export const NOTIFICATION = episode({
  session: "sess_orchestrator",
  start: lastStep.stoppedAt + 3000,
  stop: lastStep.stoppedAt + 28_000,
  prompt: "A workflow you launched has finished: 6 steps completed.",
  tools: ["inspect_workflow"],
});
export const LATER_TURN = episode({
  session: "sess_orchestrator",
  start: NOTIFICATION.stoppedAt + 300_000,
  stop: NOTIFICATION.stoppedAt + 390_000,
  prompt: "Make the narrator voice a little warmer.",
  tools: ["strReplace"],
  treeStart: tree(30),
  treeEnd: tree(31),
});
/** Every recorded episode of the fixture folder, in file-name order. */
export function recordedEpisodes(): Episode[] {
  const all = [ROOT_TURN, CREATOR, duplicate(CREATOR), ...STEPS.flatMap((step) => [step, duplicate(step)]), SPIKE, NOTIFICATION, LATER_TURN];
  return all.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
