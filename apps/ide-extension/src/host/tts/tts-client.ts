// The host's side of the neural voice runner (packages/tts-runner): a Node
// child process (the host's own executable run as Node) that holds the model
// in memory (about 700 MB) while jobs arrive. Started on the first job, one
// job at a time, and stopped after a minute without work. The protocol is
// documented in packages/tts-runner/src/runner.mjs. No vscode import.
import { spawn } from "node:child_process";
import type { WordTiming } from "../../shared/neural-audio";
import type { HeadInput } from "./speech-input";
export interface SynthesisJob {
  input: HeadInput[];
  voice: string;
  speed: number;
  /** Where the runner writes the WAV. */
  wavPath: string;
}
export interface SynthesisResult {
  durationMs: number;
  words: WordTiming[];
}
/** The parts of a child process the client uses. */
export interface RunnerChild {
  send(message: unknown): unknown;
  on(event: "message", listener: (message: unknown) => void): unknown;
  on(event: "exit" | "error", listener: () => void): unknown;
  kill(): unknown;
}
export type SpawnRunner = (modelDir: string) => RunnerChild;
/** Starts `runnerPath` as a Node child process that reads the model in `modelDir`. */
export function spawnRunner(runnerPath: string): SpawnRunner {
  return (modelDir) =>
    spawn(process.execPath, [runnerPath], {
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", KIRO_TTS_MODEL_ROOT: modelDir },
    });
}
export const STARTUP_TIMEOUT_MS = 120_000;
export const JOB_TIMEOUT_MS = 180_000;
export const IDLE_STOP_MS = 60_000;
type Message = { type?: unknown; id?: unknown; message?: unknown; durationMs?: unknown; words?: unknown };
interface Running {
  child: RunnerChild;
  ready: Promise<void>;
}
export class TtsClient {
  private running: Running | null = null;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private startTimer: ReturnType<typeof setTimeout> | undefined;
  private nextId = 1;
  private readonly waiting = new Map<number, { resolve(r: SynthesisResult): void; reject(e: Error): void }>();
  private chain: Promise<unknown> = Promise.resolve();
  constructor(
    private readonly spawnChild: SpawnRunner,
    private readonly modelDir: () => string,
  ) {}
  /** Synthesizes one line; calls are served one after another. */
  synthesize(job: SynthesisJob): Promise<SynthesisResult> {
    const run = this.chain.then(() => this.run(job));
    this.chain = run.catch(() => undefined);
    return run;
  }
  /** Stops the child process and fails the job in flight. */
  dispose(): void {
    this.stop(new Error("The voice runner was stopped."));
  }
  private async run(job: SynthesisJob): Promise<SynthesisResult> {
    if (this.idle !== undefined) clearTimeout(this.idle);
    const running = this.start();
    try {
      await running.ready;
      return await this.request(running.child, job);
    } finally {
      this.idle = setTimeout(() => this.stop(new Error("idle")), IDLE_STOP_MS);
      this.idle.unref?.();
    }
  }
  private start(): Running {
    if (this.running !== null) return this.running;
    const child = this.spawnChild(this.modelDir());
    let onReady!: () => void;
    let onFail!: (error: Error) => void;
    const ready = new Promise<void>((resolve, reject) => {
      onReady = resolve;
      onFail = reject;
    });
    const timer = setTimeout(() => this.stopIf(child, new Error("The voice runner did not start in time.")), STARTUP_TIMEOUT_MS);
    timer.unref?.();
    this.startTimer = timer;
    child.on("message", (raw) => {
      const message = (typeof raw === "object" && raw !== null ? raw : {}) as Message;
      if (message.type === "ready") {
        clearTimeout(timer);
        onReady();
      } else if (message.type === "startup-failed") {
        this.stop(new Error(`The voice runner failed to start: ${String(message.message)}`));
      } else if (typeof message.id === "number") {
        this.settle(message);
      }
    });
    const gone = (): void => this.stopIf(child, new Error("The voice runner stopped."));
    child.on("exit", gone);
    child.on("error", gone);
    this.running = { child, ready };
    ready.catch(() => undefined);
    this.failStart = onFail;
    return this.running;
  }
  private failStart: ((error: Error) => void) | null = null;
  private request(child: RunnerChild, job: SynthesisJob): Promise<SynthesisResult> {
    const id = this.nextId++;
    return new Promise<SynthesisResult>((resolve, reject) => {
      const timer = setTimeout(() => this.stop(new Error("The voice runner timed out.")), JOB_TIMEOUT_MS);
      timer.unref?.();
      this.waiting.set(id, {
        resolve: (result) => (clearTimeout(timer), resolve(result)),
        reject: (error) => (clearTimeout(timer), reject(error)),
      });
      child.send({ id, type: "synthesize", ...job });
    });
  }
  private settle(message: Message): void {
    const waiting = this.waiting.get(message.id as number);
    if (waiting === undefined) return;
    this.waiting.delete(message.id as number);
    if (message.type === "done" && typeof message.durationMs === "number" && Array.isArray(message.words)) {
      waiting.resolve({ durationMs: message.durationMs, words: message.words as WordTiming[] });
    } else {
      waiting.reject(new Error(String(message.message ?? "The voice runner failed.")));
    }
  }
  private stopIf(child: RunnerChild, reason: Error): void {
    if (this.running?.child === child) this.stop(reason);
  }
  private stop(reason: Error): void {
    const running = this.running;
    this.running = null;
    if (this.idle !== undefined) clearTimeout(this.idle);
    if (this.startTimer !== undefined) clearTimeout(this.startTimer);
    this.failStart?.(reason);
    this.failStart = null;
    if (running !== null) {
      try {
        running.child.kill();
      } catch {
        // Already gone.
      }
    }
    for (const waiting of [...this.waiting.values()]) waiting.reject(reason);
    this.waiting.clear();
  }
}
