// Writes story shorts: one Kiro CLI headless run per job, one job at a time,
// no retries, and the template narrator whenever AI is off or fails
// (decisions 5 and 6). No vscode import; every side effect is injected.
import { AUTO_MODEL, MODEL_ID, TEMPLATE_MODEL, type Settings } from "../../shared/settings";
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
export interface NarratorDeps {
  detect(): Promise<CliStatus>;
  makeRunner(path: string): CliRunner;
  /** A fresh, empty folder to run the CLI in. */
  makeTempDir(): string;
  removeDir(path: string): void;
  timeoutMs?: number;
}
export interface NarrateJob {
  story: Story;
  digest: StoryDigest;
  settings: Settings;
  ctx: { storyId: string; memberIds: readonly string[]; hunkCount: number };
}
/** CLI arguments of one narrator run: no tool is trusted, and `--model` only for an explicit, valid model id. */
export function narratorArgs(model: string): string[] {
  const args = ["chat", "--no-interactive", "--trust-tools="];
  if (model !== AUTO_MODEL && model !== TEMPLATE_MODEL && MODEL_ID.test(model)) args.push("--model", model);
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
    const run = this.tail.then(() => this.run(job));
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
      const reply = validateAiStoryboard(extractJson(result.stdout), {
        ...job.ctx,
        model: job.settings.model,
        language: job.settings.language,
      });
      return reply.ok ? reply.storyboard : this.template(job, "invalid-output");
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
