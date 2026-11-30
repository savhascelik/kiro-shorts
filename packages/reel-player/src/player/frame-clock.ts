// The playback clock of `<Player>`. It advances the frame on animation-frame
// ticks from wall time, and while an audio track plays it follows that
// element's `currentTime`, so narration and frames stay in step. Time and
// frame scheduling are injected, so tests drive the clock with fakes.
import { inTrack } from "./audio-tracks";
import type { AudioElementLike, AudioTrack } from "./audio-tracks";
/** Time source and frame scheduler of a clock. */
export interface ClockHost {
  /** Milliseconds from a monotonic origin. */
  now(): number;
  requestFrame(callback: () => void): number;
  cancelFrame(id: number): void;
}
export interface FrameClockOptions {
  fps: number;
  durationInFrames: number;
  loop?: boolean;
  initialFrame?: number;
  muted?: boolean;
  onFrame?: (frame: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onEnded?: () => void;
}
/** One audio track and the element that plays it. */
export interface ClockAudio {
  track: AudioTrack;
  element: AudioElementLike;
}
function startElement(element: AudioElementLike): void {
  try {
    const started = element.play();
    // Autoplay rules or a missing file reject; the clock then runs on wall time.
    if (started !== undefined) started.catch(() => undefined);
  } catch {
    // Same as a rejection.
  }
}
export class FrameClock {
  readonly #host: ClockHost;
  readonly #options: FrameClockOptions;
  #frame: number;
  #playing = false;
  #muted: boolean;
  #anchorFrame = 0;
  #anchorTime = 0;
  #tickId: number | null = null;
  #audio: readonly ClockAudio[] = [];
  #current: ClockAudio | undefined;
  constructor(host: ClockHost, options: FrameClockOptions) {
    this.#host = host;
    this.#options = options;
    this.#frame = this.#clamp(options.initialFrame ?? 0);
    this.#muted = options.muted ?? true;
  }
  get frame(): number {
    return this.#frame;
  }
  get playing(): boolean {
    return this.#playing;
  }
  get muted(): boolean {
    return this.#muted;
  }
  get #lastFrame(): number {
    return Math.max(this.#options.durationInFrames - 1, 0);
  }
  #clamp(frame: number): number {
    if (!Number.isFinite(frame)) return 0;
    return Math.min(Math.max(Math.floor(frame), 0), this.#lastFrame);
  }
  play(): void {
    if (this.#playing) return;
    // Playing at the end starts over.
    if (this.#frame >= this.#lastFrame && this.#lastFrame > 0) this.#setFrame(0);
    this.#playing = true;
    this.#anchor();
    this.#syncAudio(true);
    this.#schedule();
    this.#options.onPlayingChange?.(true);
  }
  pause(): void {
    if (!this.#playing) return;
    this.#playing = false;
    this.#cancel();
    this.#syncAudio(false);
    this.#options.onPlayingChange?.(false);
  }
  toggle(): void {
    if (this.#playing) this.pause();
    else this.play();
  }
  seekTo(frame: number): void {
    this.#setFrame(this.#clamp(frame));
    this.#anchor();
    if (this.#playing) this.#syncAudio(true);
  }
  setMuted(muted: boolean): void {
    this.#muted = muted;
    for (const { element } of this.#audio) element.muted = muted;
  }
  setAudio(audio: readonly ClockAudio[]): void {
    this.#current?.element.pause();
    this.#current = undefined;
    this.#audio = audio;
    for (const { element } of audio) element.muted = this.#muted;
    if (this.#playing) this.#syncAudio(true);
  }
  /** Stops playback and releases the audio elements; the clock stays usable. */
  dispose(): void {
    this.pause();
    this.setAudio([]);
  }
  #anchor(): void {
    this.#anchorFrame = this.#frame;
    this.#anchorTime = this.#host.now();
  }
  #setFrame(frame: number): void {
    if (frame === this.#frame) return;
    this.#frame = frame;
    this.#options.onFrame?.(frame);
  }
  #schedule(): void {
    this.#tickId = this.#host.requestFrame(this.#tick);
  }
  #cancel(): void {
    if (this.#tickId !== null) this.#host.cancelFrame(this.#tickId);
    this.#tickId = null;
  }
  readonly #tick = (): void => {
    this.#tickId = null;
    if (!this.#playing) return;
    const now = this.#host.now();
    const { fps } = this.#options;
    const current = this.#current;
    let position: number;
    if (current !== undefined && !current.element.paused && !current.element.ended) {
      position = current.track.from + current.element.currentTime * fps;
      this.#anchorFrame = position;
      this.#anchorTime = now;
    } else {
      position = this.#anchorFrame + ((now - this.#anchorTime) * fps) / 1000;
    }
    // Ticks never step back; the epsilon absorbs float error in `currentTime * fps`.
    const next = Math.max(Math.floor(position + 1e-6), this.#frame);
    if (next > this.#lastFrame) {
      if (this.#options.loop === true) {
        this.#setFrame(0);
        this.#anchor();
        this.#syncAudio(true);
      } else {
        this.#setFrame(this.#lastFrame);
        this.pause();
        this.#options.onEnded?.();
        return;
      }
    } else if (next !== this.#frame) {
      this.#setFrame(next);
      this.#syncAudio(false);
    }
    this.#schedule();
  };
  /**
   * Plays the track whose slot holds the current frame and pauses any other.
   * `restart` re-positions the active element even when it already plays.
   */
  #syncAudio(restart: boolean): void {
    const frame = this.#frame;
    const slot = this.#playing ? this.#audio.find((audio) => inTrack(audio.track, frame)) : undefined;
    if (this.#current !== undefined && this.#current !== slot) {
      this.#current.element.pause();
      this.#current = undefined;
    }
    if (slot === undefined || (slot === this.#current && !restart)) return;
    slot.element.currentTime = (frame - slot.track.from) / this.#options.fps;
    this.#current = slot;
    startElement(slot.element);
  }
}
