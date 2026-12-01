// Writes story shorts: one Kiro CLI headless run (or, for an `lm:` model, one
// request to the IDE's language model) per job, one job at a time, and the
// template narrator whenever AI is off or fails (decisions 5 and 6). With
// animated shorts on, scenes that fail the check get exactly one repair call
// on the same backend (decision 3 of v0.4), so a story takes at most two
// calls. No vscode import; every side effect is injected.
import { AUTO_MODEL, LM_MODEL_PREFIX, MODEL_ID, TEMPLATE_MODEL, type Settings } from "../../shared/settings";
import type { FallbackReason } from "../../shared/storyboard";
import type { Story } from "../story/group-stories";
import type { CliRunner } from "./cli-run";
import type { CliStatus } from "./cli-status";
import { buildNarratorPrompt } from "./narrator-prompt";
import { buildRepairPrompt, combineShots, needsRepair, parseRepair } from "./narrator-repair";
import { replyScript, storyScriptFacts, type NarrationResult } from "./scene-scripts";
import type { StoryDigest } from "./story-digest";
import { extractJson, SCENES_KEY, validateAiReply } from "./storyboard-parse";
import { templateStoryboard } from "./template-narrator";
export type { NarrationResult } from "./scene-scripts";
/** A narrator run is killed after this long. */
export const NARRATOR_TIMEOUT_MS = 120000;
/** Outcome of one IDE model request (src/host/lm/lm-runner.ts). */
export interface LmResult {
  stdout: string;
  failed: boolean;
  timedOut: boolean;
  /** No IDE model has this id (any more), or the IDE has no language model API. */
  missing: boolean;
}
export interface NarratorDeps {
  detect(): Promise<CliStatus>;
  makeRunner(path: string): CliRunner;
  /** A fresh, empty folder to run the CLI in. */
  makeTempDir(): string;
  removeDir(path: string): void;
  /** One request to IDE model `modelId` (without `lm:`); missing when the IDE has no model API. */
  lm?: (modelId: string, prompt: string, timeoutMs: number) => Promise<LmResult>;
  timeoutMs?: number;
}
export interface NarrateJob {
  story: Story;
  digest: StoryDigest;
  settings: Settings;
  ctx: { storyId: string; memberIds: readonly string[]; hunkCount: number };
}
/** Outcome of one narrator call: its output, or why there is none. */
export type CallResult = { ok: true; stdout: string } | { ok: false; reason: FallbackReason };
const isLmModel = (model: string): boolean => model.startsWith(LM_MODEL_PREFIX);
/** CLI arguments of one narrator run: no tool is trusted, and `--model` only for an explicit, valid Kiro CLI model id. */
export function narratorArgs(model: string): string[] {
  const args = ["chat", "--no-interactive", "--trust-tools="];
  if (model !== AUTO_MODEL && model !== TEMPLATE_MODEL && !isLmModel(model) && MODEL_ID.test(model)) args.push("--model", model);
  return args;
}
export class NarratorService {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly jobs = new Map<string, Promise<NarrationResult>>();
  constructor(private readonly deps: NarratorDeps) {}
  /**
   * The storyboard for `job`, with the narrator's scene script when animated
   * shorts are on and the reply had one shot per beat; never rejects. A job
   * already queued or running for the same story and members is shared.
   */
  narrate(job: NarrateJob): Promise<NarrationResult> {
    if (job.settings.model === TEMPLATE_MODEL) return Promise.resolve(this.template(job, "no-ai"));
    const key = `${job.ctx.storyId}\n${job.ctx.memberIds.join("\n")}`;
    const existing = this.jobs.get(key);
    if (existing !== undefined) return existing;
    const run = this.tail.then(() => this.run(job));
    this.tail = run;
    this.jobs.set(key, run);
    void run.then(() => {
      if (this.jobs.get(key) === run) this.jobs.delete(key);
    });
    return run;
  }
  private template(job: NarrateJob, reason: FallbackReason): NarrationResult {
    const { storyId, memberIds } = job.ctx;
    const storyboard = templateStoryboard(job.story, job.digest, { storyId, memberIds, language: job.settings.language }, reason);
    return { storyboard, script: null };
  }
  /** First call, reply check, and for scenes that need it one repair call; the storyboard never changes in the repair. */
  private async run(job: NarrateJob): Promise<NarrationResult> {
    const animated = job.settings.animated;
    const first = await this.call(job, buildNarratorPrompt(job.digest, job.settings.language, { scenes: animated }));
    if (!first.ok) return this.template(job, first.reason);
    const value = extractJson(first.stdout);
    const reply = validateAiReply(value, { ...job.ctx, model: job.settings.model, language: job.settings.language });
    if (!reply.ok) return this.template(job, "invalid-output");
    const { storyboard } = reply;
    const facts = storyScriptFacts(job.story);
    if (!animated) return { storyboard, script: null };
    if (!needsRepair(animated, reply)) return { storyboard, script: replyScript(storyboard, reply.shots, facts) };
    const beats = storyboard.beats.map((beat) => beat.kind);
    const previous = typeof value === "object" && value !== null ? (value as Record<string, unknown>)[SCENES_KEY] : undefined;
    const story = { persona: storyboard.persona, mood: storyboard.mood, testsPassed: facts.testsPassed, testsFailed: facts.testsFailed };
    const repair = await this.call(job, buildRepairPrompt({ beats, issues: reply.issues, previous, story }));
    const repaired = repair.ok ? parseRepair(repair.stdout, beats) : null;
    return { storyboard, script: replyScript(storyboard, combineShots(reply.shots, repaired), facts) };
  }
  /** One narrator call on the job's backend; never rejects. */
  private call(job: NarrateJob, prompt: string): Promise<CallResult> {
    return isLmModel(job.settings.model) ? this.callLm(job, prompt) : this.callCli(job, prompt);
  }
  private async callLm(job: NarrateJob, prompt: string): Promise<CallResult> {
    const lm = this.deps.lm;
    if (lm === undefined) return { ok: false, reason: "lm-missing" };
    try {
      const id = job.settings.model.slice(LM_MODEL_PREFIX.length);
      const result = await lm(id, prompt, this.deps.timeoutMs ?? NARRATOR_TIMEOUT_MS);
      if (result.missing) return { ok: false, reason: "lm-missing" };
      if (result.timedOut) return { ok: false, reason: "timeout" };
      if (result.failed) return { ok: false, reason: "failed" };
      return { ok: true, stdout: result.stdout };
    } catch {
      return { ok: false, reason: "failed" };
    }
  }
  /** One headless run in a fresh temp folder, removed afterwards. */
  private async callCli(job: NarrateJob, prompt: string): Promise<CallResult> {
    let dir: string | null = null;
    try {
      const status = await this.deps.detect();
      if (status.cli === "signed-out") return { ok: false, reason: "signed-out" };
      if (status.cli !== "ready" || status.path === null) return { ok: false, reason: "cli-missing" };
      const runner = this.deps.makeRunner(status.path);
      dir = this.deps.makeTempDir();
      const result = await runner(narratorArgs(job.settings.model), {
        stdin: prompt,
        timeoutMs: this.deps.timeoutMs ?? NARRATOR_TIMEOUT_MS,
        cwd: dir,
      });
      if (result.timedOut) return { ok: false, reason: "timeout" };
      if (result.failed || result.code !== 0) return { ok: false, reason: "failed" };
      return { ok: true, stdout: result.stdout };
    } catch {
      return { ok: false, reason: "failed" };
    } finally {
      if (dir !== null) {
        try {
          this.deps.removeDir(dir);
        } catch {
          // A folder the CLI still holds open is left to the OS temp cleanup.
        }
      }
    }
  }
}
