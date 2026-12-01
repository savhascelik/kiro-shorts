// The timeline of an episode reel: a Prompt entry, an Activity entry (tools
// and changed files), then one entry per code scene of the episode's change
// set. Every entry carries its narration text. Pure and deterministic: no
// time, locale or randomness, so identical input gives an identical reel.
import type { Scene } from "@kiro-shorts/core-parser";
import type { Episode } from "../../shared/episode";
import type { EpisodeReel } from "../../shared/episode-reel";
/** Frames of the Activity entry. */
export const ACTIVITY_FRAMES = 120;
/** Most words of the prompt's first sentence that the narration reads. */
export const NARRATION_MAX_WORDS = 30;
/** One changed file as the Activity scene lists it. */
export interface ActivityFile {
  status: string;
  path: string;
}
interface EntryBase {
  /** First frame of the entry in the reel. */
  from: number;
  durationInFrames: number;
  /** What the voice reads when playback enters the entry. */
  narration: string;
}
export interface PromptEntry extends EntryBase {
  kind: "prompt";
  prompt: string | null;
  /** Workspace folder name, when the view knows it. */
  folder: string | null;
}
export interface ActivityEntry extends EntryBase {
  kind: "activity";
  tools: { name: string; count: number }[];
  files: ActivityFile[];
}
export interface CodeEntry extends EntryBase {
  kind: "code";
  scene: Scene;
  /** Index of the scene in `EpisodeReel.scenes` (and in its prepared code). */
  sceneIndex: number;
}
export type TimelineEntry = PromptEntry | ActivityEntry | CodeEntry;
export interface EpisodeTimeline {
  entries: TimelineEntry[];
  /** Sum of the entry durations. */
  durationInFrames: number;
}
function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== "");
}
/** Prompt duration: 60 frames plus 12 per word, clamped to [90, 360]. */
export function promptFrames(prompt: string | null): number {
  const count = prompt === null ? 0 : words(prompt).length;
  return Math.min(360, Math.max(90, 60 + 12 * count));
}
/** The prompt's first sentence (or line), at most 30 words, without end punctuation. */
export function firstSentence(prompt: string): string {
  const line = prompt.trim().split(/\r?\n/)[0] ?? "";
  const end = line.search(/[.!?](\s|$)/);
  const sentence = end === -1 ? line : line.slice(0, end);
  return words(sentence)
    .slice(0, NARRATION_MAX_WORDS)
    .join(" ")
    .replace(/[.!?,;:]+$/, "");
}
export function promptNarration(prompt: string | null): string {
  const sentence = prompt === null ? "" : firstSentence(prompt);
  return sentence === "" ? "No prompt was recorded." : `Prompt: ${sentence}.`;
}
const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;
export function activityNarration(toolCount: number, fileCount: number): string {
  if (fileCount === 0) return "Kiro changed no files.";
  return `Kiro used ${plural(toolCount, "tool")} and changed ${plural(fileCount, "file")}.`;
}
/** "<path>, lines X to Y." from the after step (the before step for a deletion). */
export function codeNarration(scene: Scene): string {
  const path = scene.path ?? "Code";
  const step = scene.after !== undefined && scene.after.code.length > 0 ? scene.after : scene.before;
  if (step === undefined || step.code.length === 0) return `${path}.`;
  const first = step.startLine;
  const last = first + step.code.length - 1;
  return first === last ? `${path}, line ${first}.` : `${path}, lines ${first} to ${last}.`;
}
function activityFiles(episode: Episode, reel: EpisodeReel | null): ActivityFile[] {
  if (reel !== null && reel.files.length > 0) {
    return reel.files.map((file) => ({ status: file.status, path: file.path }));
  }
  if (episode.changes.length > 0) return episode.changes.map((change) => ({ ...change }));
  return episode.files.map((path) => ({ status: "M", path }));
}
/**
 * Builds the reel timeline of `episode`. `reel` is the host's change-set data,
 * or null when no diff could be read (the reel then has no code entries).
 */
export function buildEpisodeTimeline(
  episode: Episode,
  reel: EpisodeReel | null,
  folder: string | null = null,
): EpisodeTimeline {
  const entries: TimelineEntry[] = [];
  let from = 0;
  const push = (entry: TimelineEntry): void => {
    entries.push(entry);
    from += entry.durationInFrames;
  };
  const promptDuration = promptFrames(episode.prompt);
  push({
    kind: "prompt",
    from,
    durationInFrames: promptDuration,
    narration: promptNarration(episode.prompt),
    prompt: episode.prompt,
    folder,
  });
  const files = activityFiles(episode, reel);
  const toolCount = episode.tools.reduce((sum, tool) => sum + tool.count, 0);
  push({
    kind: "activity",
    from,
    durationInFrames: ACTIVITY_FRAMES,
    narration: activityNarration(toolCount, files.length),
    tools: episode.tools.map((tool) => ({ ...tool })),
    files,
  });
  (reel?.scenes ?? []).forEach((scene, sceneIndex) => {
    push({
      kind: "code",
      from,
      durationInFrames: scene.durationInFrames,
      narration: codeNarration(scene),
      scene,
      sceneIndex,
    });
  });
  return { entries, durationInFrames: from };
}
/** Index of the entry that holds `frame`; the last entry for frames past the end. */
export function entryIndexAt(entries: readonly TimelineEntry[], frame: number): number {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry !== undefined && frame >= entry.from) return i;
  }
  return 0;
}
