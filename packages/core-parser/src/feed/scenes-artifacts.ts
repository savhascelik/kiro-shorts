/**
 * Artifact reel builders: `spec-to-code`, `steering-brain`, `hook-xray`
 * (Requirements 21.4, 21.6, 21.7, 21.9, 21.10).
 *
 * - `buildSpecToCodeReel`: a requirement scene (first requirement title and
 *   at most its first 3 acceptance criteria), a task progress scene
 *   (completed / total task count over every task item), and a code scene
 *   for the linked hunk when one is given. Commit-to-spec linking and
 *   choosing the top-ranked linked hunk belong to the feed builder.
 * - `buildSteeringBrainReel`: one scene per steering record, then one per
 *   agent record, in input order; `undefined` when both lists are empty.
 * - `buildHookXrayReel`: one scene per hook record, in input order;
 *   `undefined` when there are no hooks.
 *
 * Every emitted string goes through `safeText`; optional fields are omitted
 * rather than set to `undefined`. Nothing here throws.
 */
import { HOOK_XRAY_REEL_ID, STEERING_BRAIN_REEL_ID, specReelId } from "./reel-ids.js";
import { SCENE_FRAMES, buildCodeScene, makeReel } from "./scenes.js";
import { safeText } from "./safe-text.js";
import type { ScoredHunk } from "../diff/score.js";
import type { AgentRecord, HookRecord, SpecRecord, SteeringRecord } from "../kiro/types.js";
import type { Reel, Scene } from "../schema/types.js";

/** At most this many acceptance criteria appear on a requirement scene (Requirement 21.4). */
export const MAX_SCENE_CRITERIA = 3;

/** True when a spec has a requirements or tasks part, so it gets a reel (Requirement 21.4). */
export function hasSpecReelContent(spec: SpecRecord): boolean {
  return spec.requirements !== undefined || spec.tasks !== undefined;
}

/**
 * Requirement scene: the first requirement's title (or `Requirement <id>`
 * when untitled) and its first criteria. Without any requirement, the
 * requirements document title, else the spec name, with no criteria.
 */
function requirementScene(spec: SpecRecord): Scene {
  const first = spec.requirements?.items[0];
  let title: string;
  let criteria: string[] = [];
  if (first !== undefined) {
    title = first.title !== "" ? first.title : `Requirement ${first.id}`;
    criteria = first.criteria.slice(0, MAX_SCENE_CRITERIA).map((c) => safeText(c.text));
  } else {
    const docTitle = spec.requirements?.title ?? "";
    title = docTitle !== "" ? docTitle : spec.name;
  }
  return {
    kind: "requirement",
    durationInFrames: SCENE_FRAMES.requirement,
    title: safeText(title),
    criteria,
  };
}

/** Task progress scene: completed and total task items (0 / 0 without a tasks part). */
function taskProgressScene(spec: SpecRecord): Scene {
  const items = spec.tasks?.items ?? [];
  let completed = 0;
  for (const item of items) {
    if (item.completed) completed++;
  }
  return {
    kind: "task-progress",
    durationInFrames: SCENE_FRAMES.taskProgress,
    title: "Task progress",
    text: `${completed} of ${items.length} tasks done`,
    completedTasks: completed,
    totalTasks: items.length,
  };
}

/**
 * One `spec-to-code` reel (Requirement 21.4). `linked` is the top-ranked
 * hunk of the commits linked to the spec, when such a hunk exists.
 */
export function buildSpecToCodeReel(spec: SpecRecord, linked?: ScoredHunk): Reel {
  const scenes: Scene[] = [requirementScene(spec), taskProgressScene(spec)];
  if (linked !== undefined) scenes.push(buildCodeScene(linked));
  return makeReel(specReelId(spec.name), "spec-to-code", spec.name, scenes);
}

/** Steering scene: title, summary, inclusion mode, and `fileMatchPattern` when set. */
function steeringScene(record: SteeringRecord): Scene {
  const scene: Scene = {
    kind: "steering",
    durationInFrames: SCENE_FRAMES.steering,
    title: safeText(record.title),
    summary: safeText(record.summary),
    inclusion: record.inclusion,
  };
  if (record.fileMatchPattern !== undefined) {
    scene.fileMatchPattern = safeText(record.fileMatchPattern);
  }
  return scene;
}

/** Agent scene: title and summary. */
function agentScene(record: AgentRecord): Scene {
  return {
    kind: "agent",
    durationInFrames: SCENE_FRAMES.agent,
    title: safeText(record.title),
    summary: safeText(record.summary),
  };
}

/**
 * The single `steering-brain` reel (Requirement 21.6), or `undefined` when
 * there are no steering and no agent records.
 */
export function buildSteeringBrainReel(
  steering: readonly SteeringRecord[],
  agents: readonly AgentRecord[],
): Reel | undefined {
  if (steering.length === 0 && agents.length === 0) return undefined;
  const scenes: Scene[] = [...steering.map(steeringScene), ...agents.map(agentScene)];
  return makeReel(STEERING_BRAIN_REEL_ID, "steering-brain", "Steering and agents", scenes);
}

/**
 * Hook scene: name as title, trigger, matcher when set, action type, and the
 * command (command hooks) or prompt (agent hooks) text when present.
 */
function hookScene(record: HookRecord): Scene {
  const scene: Scene = {
    kind: "hook",
    durationInFrames: SCENE_FRAMES.hook,
    title: safeText(record.name),
    trigger: safeText(record.trigger),
  };
  if (record.matcher !== undefined) scene.matcher = safeText(record.matcher);
  scene.actionType = record.actionType;
  if (record.actionType === "command" && record.command !== undefined) {
    scene.command = safeText(record.command);
  }
  if (record.actionType === "agent" && record.prompt !== undefined) {
    scene.prompt = safeText(record.prompt);
  }
  return scene;
}

/** The single `hook-xray` reel (Requirement 21.7), or `undefined` without hooks. */
export function buildHookXrayReel(hooks: readonly HookRecord[]): Reel | undefined {
  if (hooks.length === 0) return undefined;
  return makeReel(HOOK_XRAY_REEL_ID, "hook-xray", "Hooks", hooks.map(hookScene));
}
