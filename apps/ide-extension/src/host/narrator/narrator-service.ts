// Writes story shorts: one Kiro CLI headless run (or, for an `lm:` model, one
// request to the IDE's language model) per job, one job at a time, no
// retries, and the template narrator whenever AI is off or fails
// (decisions 5 and 6). No vscode import; every side effect is injected.
import { AUTO_MODEL, LM_MODEL_PREFIX, MODEL_ID, TEMPLATE_MODEL, type Settings } from "../../shared/settings";
import type { FallbackReason, Storyboard } from "../../shared/storyboard";
import type { Story } from "../story/group-stories";
import type { CliRunner } from "./cli-run";
import type { CliStatus } from "./cli-status";
import { buildNarratorPrompt } from "./narrator-prompt";
import type { StoryDigest } from "./story-digest";
import { extractJson, validateAiStoryboard } from "./storyboard-parse";
import { templateStoryboard } from "./template-narrator";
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
const isLmModel = (model: string): boolean => model.startsWith(LM_MODEL_PREFIX);
/** CLI arguments of one narrator run: no tool is trusted, and `--model` only for an explicit, valid Kiro CLI model id. */
export function narratorArgs(model: string): string[] {
  const args = ["chat", "--no-interactive", "--trust-tools="];
  if (model !== AUTO_MODEL && model !== TEMPLATE_MODEL && !isLmModel(model) && MODEL_ID.test(model)) args.push("--model", model);
  return args;
}
export class NarratorService {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly jobs = new Map<string, Promise<Storyboard>>();
  constructor(private readonly deps: NarratorDeps) {}
  /** The storyboard for `job`; never rejects. A job already queued or running for the same story and members is shared. */
  narrate(job: NarrateJob): Promise<Storyboard> {
    if (job.settings.model === TEMPLATE_MODEL) return Promise.resolve(this.template(job, "no-ai"));
    const key = `${job.ctx.storyId}\n${job.ctx.memberIds.join("\n")}`;
    const existing = this.jobs.get(key);
    if (existing !== undefined) return existing;
    const run = this.tail.then(() => (isLmModel(job.settings.model) ? this.runLm(job) : this.run(job)));
    this.tail = run;
    this.jobs.set(key, run);
    void run.then(() => {
      if (this.jobs.get(key) === run) this.jobs.delete(key);
    });
    return run;
  }
  private template(job: NarrateJob, reason: FallbackReason): Storyboard {
    const { storyId, memberIds } = job.ctx;
    return templateStoryboard(job.story, job.digest, { storyId, memberIds, language: job.settings.language }, reason);
  }
  /** The AI storyboard in `stdout`, else the template with invalid-output. */
  private reply(job: NarrateJob, stdout: string): Storyboard {
    const reply = validateAiStoryboard(extractJson(stdout), {
      ...job.ctx,
      model: job.settings.model,
      language: job.settings.language,
    });
    return reply.ok ? reply.storyboard : this.template(job, "invalid-output");
  }
  private async runLm(job: NarrateJob): Promise<Storyboard> {
    const lm = this.deps.lm;
    if (lm === undefined) return this.template(job, "lm-missing");
    try {
      const prompt = buildNarratorPrompt(job.digest, job.settings.language);
      const id = job.settings.model.slice(LM_MODEL_PREFIX.length);
      const result = await lm(id, prompt, this.deps.timeoutMs ?? NARRATOR_TIMEOUT_MS);
      if (result.missing) return this.template(job, "lm-missing");
      if (result.timedOut) return this.template(job, "timeout");
      if (result.failed) return this.template(job, "failed");
      return this.reply(job, result.stdout);
    } catch {
      return this.template(job, "failed");
    }
  }
  private async run(job: NarrateJob): Promise<Storyboard> {
    let dir: string | null = null;
    try {
      const status = await this.deps.detect();
      if (status.cli === "signed-out") return this.template(job, "signed-out");
      if (status.cli !== "ready" || status.path === null) return this.template(job, "cli-missing");
      const runner = this.deps.makeRunner(status.path);
      dir = this.deps.makeTempDir();
      const result = await runner(narratorArgs(job.settings.model), {
        stdin: buildNarratorPrompt(job.digest, job.settings.language),
        timeoutMs: this.deps.timeoutMs ?? NARRATOR_TIMEOUT_MS,
        cwd: dir,
      });
      if (result.timedOut) return this.template(job, "timeout");
      if (result.failed || result.code !== 0) return this.template(job, "failed");
      return this.reply(job, result.stdout);
    } catch {
      return this.template(job, "failed");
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
