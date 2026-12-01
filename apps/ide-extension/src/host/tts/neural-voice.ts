// Background neural narration of English shorts. After a short is written
// (AI or template), or when a window asks for the audio of a short that has
// none yet, every beat is synthesized one job at a time and stored in the audio
// cache next to the short. The webviews play the cached audio when it is
// complete and fall back to the system voice until then. Nothing runs unless
// the user enabled the voice, pressed Save and the model is installed; hooks
// and the Kiro chat are never involved. No vscode import.
import type { HostMessage } from "../../shared/messages";
import type { Settings } from "../../shared/settings";
import type { Storyboard } from "../../shared/storyboard";
import type { AudioCache } from "./audio-cache";
import { audioKey } from "./audio-cache";
import { PERSONA_VOICES } from "./model-spec";
import { speechInput } from "./speech-input";
import type { SynthesisJob, SynthesisResult } from "./tts-client";
export interface NeuralVoiceDeps {
  settings(): Settings;
  modelInstalled(): boolean;
  cache: AudioCache;
  client: { synthesize(job: SynthesisJob): Promise<SynthesisResult>; dispose(): void };
  /** The stored storyboard of `storyId`, or null. */
  board(storyId: string): Storyboard | null;
  post(message: HostMessage): Promise<unknown>;
}
/** Most shorts that wait for their audio. */
export const MAX_QUEUED = 12;
export class NeuralVoice {
  private readonly queue: Storyboard[] = [];
  /** Story id and key of the jobs that failed in this session; they are not retried. */
  private readonly failed = new Set<string>();
  private running = false;
  constructor(private readonly deps: NeuralVoiceDeps) {}
  /** True when English shorts are voiced: the option is on, voice is on and the model is installed. */
  enabled(): boolean {
    const settings = this.deps.settings();
    return settings.neuralVoice && settings.voice && this.deps.modelInstalled();
  }
  /**
   * Queues the audio of `board` when it is English, enabled and not made yet.
   * A short a window asks for (`urgent`) goes first; at most MAX_QUEUED shorts
   * wait, the oldest waiting one is dropped (a window asks for it again).
   */
  schedule(board: Storyboard, urgent = false): void {
    if (board.language !== "en" || !this.enabled() || this.deps.cache.complete(board)) return;
    const key = audioKey(board);
    if (this.failed.has(`${board.storyId}:${key}`)) return;
    const queued = this.queue.findIndex((item) => item.storyId === board.storyId);
    if (queued >= 0) this.queue.splice(queued, 1);
    if (urgent) this.queue.unshift(board);
    else this.queue.push(board);
    this.queue.length = Math.min(this.queue.length, MAX_QUEUED);
    void this.pump();
  }
  /** Answers a window's request with the cached audio (or null) and queues missing audio. */
  async request(storyId: string): Promise<void> {
    const board = this.deps.board(storyId);
    if (board === null || board.language !== "en" || !this.enabled()) return void (await this.post(storyId, null));
    const audio = this.deps.cache.complete(board) ? this.deps.cache.read(board) : null;
    await this.post(storyId, audio);
    if (audio === null) this.schedule(board, true);
  }
  /** Drops queued work and stops the runner (the option was turned off). */
  stop(): void {
    this.queue.length = 0;
    this.deps.client.dispose();
  }
  private post(storyId: string, audio: ReturnType<AudioCache["read"]>): Promise<unknown> {
    return this.deps.post({ type: "audio", storyId, audio });
  }
  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (let board = this.queue.shift(); board !== undefined; board = this.queue.shift()) {
        if (!this.enabled() || this.deps.cache.complete(board)) continue;
        const ok = await this.make(board);
        if (ok && this.enabled()) await this.post(board.storyId, this.deps.cache.read(board));
      }
    } finally {
      this.running = false;
    }
  }
  /** Synthesizes every beat of `board`; false when a beat failed (the partial audio is removed). */
  private async make(board: Storyboard): Promise<boolean> {
    const { cache, client } = this.deps;
    const { voice, speed } = PERSONA_VOICES[board.persona];
    cache.begin(board.storyId, audioKey(board));
    try {
      for (const [beat, line] of board.beats.entries()) {
        const result = await client.synthesize({ input: speechInput(line.narration), voice, speed, wavPath: cache.wavPath(board.storyId, beat) });
        cache.writeWords(board.storyId, beat, result.words);
      }
      return true;
    } catch {
      cache.remove(board.storyId);
      this.failed.add(`${board.storyId}:${audioKey(board)}`);
      return false;
    }
  }
}
