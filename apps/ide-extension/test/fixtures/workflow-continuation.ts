// Synthetic episodes of a workflow run the orchestrator continues (no real
// prompt text), after the pattern recorded on 2026-12-01: the root turn runs a
// workflow, the creator starts inside it, worktree and planner steps chain
// 1 s apart, a <workflow_edit> session starts 2 s after the planner's Stop,
// FEAT steps follow, a step notification reaches the orchestrator, the user
// answers with a delegating turn 5 min later, converge starts inside that
// turn, review and land chain 1 s apart, the run's closing notification
// arrives, then an unrelated user turn 20 min later and a narration turn.
import type { Episode } from "../../src/shared/episode";
import { episode } from "./story-episodes";
const T0 = 1796200000000;
const ORCHESTRATOR = "sess_orch";
/** One session per spec, each starting `gap` ms after the previous Stop. */
function chain(after: Episode, specs: readonly { session: string; prompt: string; gap: number; duration: number; tools?: string[] }[]): Episode[] {
  const out: Episode[] = [];
  let previous = after;
  for (const spec of specs) {
    const start = previous.stoppedAt + spec.gap;
    previous = episode({ session: spec.session, start, stop: start + spec.duration, prompt: spec.prompt, tools: spec.tools ?? ["readFile", "executePwsh"] });
    out.push(previous);
  }
  return out;
}
export const ROOT_TURN = episode({
  session: ORCHESTRATOR,
  start: T0,
  stop: T0 + 100_000,
  prompt: "Build the demo feature and land it.",
  tools: ["readFile", "run_workflow"],
});
export const CREATOR = episode({
  session: "sess_creator",
  start: T0 + 60_000,
  stop: T0 + 80_000,
  prompt: "<workflow_prompt>\nTask: build the demo feature in e:\\work\\repo.\n</workflow_prompt>",
  tools: ["create_workflow"],
});
const [WORKTREE, PLANNER, EDIT, FEAT_1, FEAT_2] = chain(CREATOR, [
  { session: "sess_worktree", prompt: "Create the worktree for the demo run.", gap: 1000, duration: 60_000 },
  { session: "sess_planner", prompt: "Plan the demo feature and write the FEAT files.", gap: 1000, duration: 120_000, tools: ["readFile", "update_workflow"] },
  { session: "sess_edit", prompt: "<workflow_edit>\nThis is an edit of the running workflow.\n</workflow_edit>", gap: 2000, duration: 20_000, tools: ["update_workflow"] },
  { session: "sess_feat_1", prompt: "Implement FEAT-001 of the demo feature.", gap: 1000, duration: 300_000 },
  { session: "sess_feat_2", prompt: "Implement FEAT-002 of the demo feature.", gap: 1000, duration: 300_000 },
]) as [Episode, Episode, Episode, Episode, Episode];
export { EDIT, FEAT_1, FEAT_2, PLANNER, WORKTREE };
export const STEP_NOTICE = episode({
  session: ORCHESTRATOR,
  start: FEAT_2.stoppedAt + 3000,
  stop: FEAT_2.stoppedAt + 23_000,
  prompt: "A workflow step sent you a notification. The step needs an answer.",
  tools: ["inspect_workflow"],
});
export const ANSWER = episode({
  session: ORCHESTRATOR,
  start: STEP_NOTICE.stoppedAt + 300_000,
  stop: STEP_NOTICE.stoppedAt + 420_000,
  prompt: "Yes, fix both findings and then merge.",
  tools: ["update_workflow"],
});
export const CONVERGE = episode({
  session: "sess_converge",
  start: (ANSWER.startedAt ?? 0) + 30_000,
  stop: (ANSWER.startedAt ?? 0) + 90_000,
  prompt: "Converge the FEAT branches of the demo run.",
});
const [REVIEW, LAND] = chain(CONVERGE, [
  { session: "sess_review", prompt: "Review the whole branch diff of the demo run.", gap: 1000, duration: 120_000 },
  { session: "sess_land", prompt: "Land the demo branch with a fast-forward merge.", gap: 1000, duration: 60_000 },
]) as [Episode, Episode];
export { LAND, REVIEW };
export const CLOSING = episode({
  session: ORCHESTRATOR,
  start: LAND.stoppedAt + 3000,
  stop: LAND.stoppedAt + 23_000,
  prompt: 'A workflow you launched ("demo-run") completed.',
  tools: ["inspect_workflow"],
});
export const LATER = episode({
  session: ORCHESTRATOR,
  start: CLOSING.stoppedAt + 1_200_000,
  stop: CLOSING.stoppedAt + 1_260_000,
  prompt: "Rename the share button label.",
  tools: ["strReplace"],
});
export const NARRATION = episode({
  session: "sess_narration",
  start: LATER.stoppedAt + 600_000,
  stop: LATER.stoppedAt + 630_000,
  prompt: "<kiro_shorts_narration>\nWrite the storyboard JSON file.\n</kiro_shorts_narration>",
  tools: ["fsWrite"],
});
/** Every run member in start order, with its expected role. */
export const RUN_MEMBERS: readonly (readonly [Episode, string])[] = [
  [ROOT_TURN, "root"],
  [CREATOR, "step"],
  [WORKTREE, "step"],
  [PLANNER, "step"],
  [EDIT, "step"],
  [FEAT_1, "step"],
  [FEAT_2, "step"],
  [STEP_NOTICE, "notification"],
  [ANSWER, "turn"],
  [CONVERGE, "step"],
  [REVIEW, "step"],
  [LAND, "step"],
  [CLOSING, "notification"],
];
/** Every episode of the fixture folder. */
export function continuationEpisodes(): Episode[] {
  return [...RUN_MEMBERS.map(([item]) => item), LATER, NARRATION];
}
