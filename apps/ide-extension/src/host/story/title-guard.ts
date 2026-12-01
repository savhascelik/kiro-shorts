// Keeps machine text out of story titles. Workflow briefs, step prompts,
// review requests and orchestrator notifications are recorded as prompts
// too; none of them may become a title. When no clean prompt is left, the
// title is built from the folder or file that changed most often. Pure, no
// Node imports.
import type { StoryMember } from "./group-stories";
import { displayPath, fileWords } from "./story-text";
/** Openings and phrases of agent briefs, workflow notifications and system text. */
const INSTRUCTION_PATTERNS: readonly RegExp[] = [
  /^\s*[<[{]/,
  /^\s*(task|repo|context|goal|goals|constraints|instructions?|important|warning|note|step|feat-\d+|iteration \d+)\b\s*[:(\-]/i,
  /^\s*(you are|you're|act as|this is an edit|a workflow|a workflow step|workflow step|the workflow|the user's|review the|land (the )?branch|cross-feat|integrate|integration|implement feat|convergence|fixed review|address (the )?review)\b/i,
  /\b(worktree|verdict\.json|review\.md|feat-\d{3}|run-supplied|step agent|orchestrator|fast-forward|ff-only|git -c)\b/i,
  /\bnotification\b.*\b(step|workflow)\b/i,
  /^\s*#{1,6}\s/,
];
/** True when `title` reads like an agent brief or system message, not a person's ask. */
export function isInstructionLike(title: string): boolean {
  return INSTRUCTION_PATTERNS.some((pattern) => pattern.test(title));
}
/** Folders that only group code; the name after them says more. */
const GROUPING = new Set(["apps", "packages", "src", "lib", "libs", ".kiro", "test", "tests"]);
/** The most telling folder (or root file) name of `path`, as words. */
function areaOf(path: string): string {
  const parts = displayPath(path).split("/").filter((part) => part !== "");
  if (parts.length <= 1) return fileWords(parts[0] ?? "");
  const folders = parts.slice(0, -1);
  const telling = folders.find((part) => !GROUPING.has(part.toLowerCase())) ?? folders[folders.length - 1] ?? "";
  return fileWords(telling);
}
/** "Work on <area>" for the area most changed files of `members` sit in, or "". */
export function areaTitle(members: readonly StoryMember[]): string {
  const counts = new Map<string, number>();
  for (const { episode } of members) {
    const paths = new Set([...episode.files, ...episode.changes.map((change) => change.path)]);
    for (const path of paths) {
      const area = areaOf(path);
      if (area !== "") counts.set(area, (counts.get(area) ?? 0) + 1);
    }
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return best === undefined ? "" : `Work on ${best[0]}`;
}
