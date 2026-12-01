// The Web Audio engine of the panel: one AudioContext, created lazily, with a
// master gain and two buses (music, effects). Music and effects are generated
// in code (oscillators and seeded noise), so no audio files ship. Browsers
// start a context suspended until a user gesture, so the first pointer or key
// event resumes it.
import { noiseSamples } from "./sound-effects";
export type AudioBus = "music" | "effects" | "voice";
/** One oscillator note, timed in seconds on the engine clock. */
export interface Tone {
  bus: AudioBus;
  hz: number;
  start: number;
  duration: number;
  wave: OscillatorType;
  /** Peak gain of the note's envelope. */
  gain: number;
  /** Frequency at the end of the note, for slides; defaults to `hz`. */
  endHz?: number;
}
/** One band-passed noise burst whose filter sweeps from `fromHz` to `toHz`. */
export interface NoiseBurst {
  bus: AudioBus;
  start: number;
  duration: number;
  gain: number;
  fromHz: number;
  toHz: number;
  /** Seed of the noise samples, so a burst always sounds the same. */
  seed: number;
}
export interface AudioEngine {
  /** Current engine time in seconds, creating the context on first use; null without Web Audio. */
  now(): number | null;
  playTone(tone: Tone): void;
  playNoise(burst: NoiseBurst): void;
  /** Glides a bus gain to `value` (time constant `seconds`). */
  setBusGain(bus: AudioBus, value: number, seconds?: number): void;
  /** Stops every sound scheduled on a bus. */
  stopBus(bus: AudioBus): void;
  /** True when the context is running, so a played buffer is audible (it starts suspended until a user gesture). */
  running(): boolean;
  /** Decodes a WAV file; null when Web Audio is missing or the file is invalid. */
  decode(wav: ArrayBuffer): Promise<AudioBuffer | null>;
  /** Plays `buffer` on the voice bus after `delaySeconds`; `onEnded` fires once when it ends or is stopped. Null without Web Audio. */
  playBuffer(buffer: AudioBuffer, delaySeconds: number, onEnded: () => void): { stop(): void } | null;
}
/** Overall level of everything the engine plays. */
export const MASTER_GAIN = 0.7;
const ATTACK_S = 0.02;
interface Graph {
  ctx: AudioContext;
  buses: Record<AudioBus, GainNode>;
  sources: Record<AudioBus, Set<AudioScheduledSourceNode>>;
}
function contextClass(): typeof AudioContext | null {
  return typeof AudioContext === "undefined" ? null : AudioContext;
}
function buildGraph(Context: typeof AudioContext): Graph {
  const ctx = new Context();
  const master = ctx.createGain();
  master.gain.value = MASTER_GAIN;
  master.connect(ctx.destination);
  const bus = (): GainNode => {
    const node = ctx.createGain();
    node.connect(master);
    return node;
  };
  return {
    ctx,
    buses: { music: bus(), effects: bus(), voice: bus() },
    sources: { music: new Set(), effects: new Set(), voice: new Set() },
  };
}
function envelope(ctx: AudioContext, peak: number, start: number, duration: number): GainNode {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0, start);
  node.gain.linearRampToValueAtTime(peak, start + Math.min(ATTACK_S, duration / 2));
  node.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  return node;
}
function track(graph: Graph, bus: AudioBus, source: AudioScheduledSourceNode, end: number): void {
  graph.sources[bus].add(source);
  source.onended = () => {
    graph.sources[bus].delete(source);
    source.disconnect();
  };
  source.stop(end);
}
/** Creates the engine; nothing is allocated until the first sound or gesture. */
export function createAudioEngine(target: EventTarget | null = typeof window === "undefined" ? null : window): AudioEngine {
  let graph: Graph | null = null;
  const ensure = (): Graph | null => {
    if (graph !== null) return graph;
    const Context = contextClass();
    if (Context === null) return null;
    try {
      graph = buildGraph(Context);
    } catch {
      return null;
    }
    return graph;
  };
  const onGesture = (): void => {
    target?.removeEventListener("pointerdown", onGesture);
    target?.removeEventListener("keydown", onGesture);
    const ready = ensure();
    if (ready !== null && ready.ctx.state === "suspended") void ready.ctx.resume().catch(() => undefined);
  };
  target?.addEventListener("pointerdown", onGesture);
  target?.addEventListener("keydown", onGesture);
  return {
    now: () => ensure()?.ctx.currentTime ?? null,
    playTone(tone) {
      const ready = ensure();
      if (ready === null) return;
      const { ctx } = ready;
      const osc = ctx.createOscillator();
      osc.type = tone.wave;
      osc.frequency.setValueAtTime(tone.hz, tone.start);
      if (tone.endHz !== undefined) osc.frequency.exponentialRampToValueAtTime(tone.endHz, tone.start + tone.duration);
      const gain = envelope(ctx, tone.gain, tone.start, tone.duration);
      osc.connect(gain).connect(ready.buses[tone.bus]);
      osc.start(tone.start);
      track(ready, tone.bus, osc, tone.start + tone.duration + 0.05);
    },
    playNoise(burst) {
      const ready = ensure();
      if (ready === null) return;
      const { ctx } = ready;
      const length = Math.max(1, Math.round(ctx.sampleRate * burst.duration));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      buffer.getChannelData(0).set(noiseSamples(length, burst.seed));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 1.2;
      filter.frequency.setValueAtTime(burst.fromHz, burst.start);
      filter.frequency.exponentialRampToValueAtTime(burst.toHz, burst.start + burst.duration);
      const gain = envelope(ctx, burst.gain, burst.start, burst.duration);
      source.connect(filter).connect(gain).connect(ready.buses[burst.bus]);
      source.start(burst.start);
      track(ready, burst.bus, source, burst.start + burst.duration + 0.05);
    },
    setBusGain(bus, value, seconds = 0.15) {
      const ready = graph;
      if (ready === null) return;
      const param = ready.buses[bus].gain;
      param.cancelScheduledValues(ready.ctx.currentTime);
      param.setTargetAtTime(value, ready.ctx.currentTime, seconds);
    },
    running: () => graph?.ctx.state === "running",
    async decode(wav) {
      const ready = ensure();
      if (ready === null) return null;
      try {
        return await ready.ctx.decodeAudioData(wav);
      } catch {
        return null;
      }
    },
    playBuffer(buffer, delaySeconds, onEnded) {
      const ready = ensure();
      if (ready === null) return null;
      const source = ready.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ready.buses.voice);
      const start = ready.ctx.currentTime + Math.max(0, delaySeconds);
      let ended = false;
      const finish = (): void => {
        if (ended) return;
        ended = true;
        ready.sources.voice.delete(source);
        source.disconnect();
        onEnded();
      };
      source.onended = finish;
      ready.sources.voice.add(source);
      source.start(start);
      return {
        stop: () => {
          try {
            source.stop();
          } catch {
            // Not started yet or already stopped.
          }
          finish();
        },
      };
    },
    stopBus(bus) {
      const ready = graph;
      if (ready === null) return;
      for (const source of [...ready.sources[bus]]) {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
      }
      ready.sources[bus].clear();
    },
  };
}
let shared: AudioEngine | null = null;
/** The panel's one engine, created on first use. */
export function sharedAudioEngine(): AudioEngine {
  shared ??= createAudioEngine();
  return shared;
}
