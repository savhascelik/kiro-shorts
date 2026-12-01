// What kind of turn a recorded prompt starts. Pure, no Node imports.
// Workflow steps and notifications arrive as ordinary UserPromptSubmit
// prompts in the IDE, so the prompt text is the only signal.
import type { Episode } from "../../shared/episode";
export type TurnKind = "user" | "workflow-start" | "notification" | "machine";
/** First prompt of the session that creates a workflow run. */
export const WORKFLOW_START_PREFIXES: readonly string[] = ["<workflow_prompt>", "<workflow_edit>"];
/** Prompt the orchestrator session gets when a run it launched ends. */
export const NOTIFICATION_PREFIXES: readonly string[] = ["A workflow you launched"];
/** Tool names that start workflow runs or subagents. */
export const DELEGATION_TOOL = /workflow|sub_?agent|delegate/i;
const MACHINE_TAG = /^<[a-z_]+>/;
/** Kind of the turn `prompt` starts; a missing prompt counts as a user turn. */
export function turnKind(prompt: string | null): TurnKind {
  if (prompt === null) return "user";
  const text = prompt.trimStart();
  if (WORKFLOW_START_PREFIXES.some((prefix) => text.startsWith(prefix))) return "workflow-start";
  if (NOTIFICATION_PREFIXES.some((prefix) => text.startsWith(prefix))) return "notification";
  return MACHINE_TAG.test(text) ? "machine" : "user";
}
/** True when the turn used a tool that starts workflow runs or subagents. */
export function delegates(episode: Episode): boolean {
  return episode.tools.some((tool) => DELEGATION_TOOL.test(tool.name));
}
