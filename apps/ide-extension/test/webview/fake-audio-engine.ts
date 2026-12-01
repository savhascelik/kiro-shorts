// A fake AudioEngine that records what it was asked to play.
import type { AudioBus, AudioEngine, NoiseBurst, Tone } from "../../src/webview/audio/audio-engine";
export interface FakeAudioEngine extends AudioEngine {
  time: number;
  tones: Tone[];
  noises: NoiseBurst[];
  gains: { bus: AudioBus; value: number }[];
  stops: AudioBus[];
  /** Buffers played on the voice bus, with their delay in seconds. */
  buffers: { buffer: AudioBuffer; delay: number; stopped: boolean }[];
  isRunning: boolean;
}
export function fakeAudioEngine(): FakeAudioEngine {
  const engine: FakeAudioEngine = {
    time: 0,
    tones: [],
    noises: [],
    gains: [],
    stops: [],
    buffers: [],
    isRunning: true,
    now: () => engine.time,
    playTone: (tone) => engine.tones.push(tone),
    playNoise: (burst) => engine.noises.push(burst),
    setBusGain: (bus, value) => engine.gains.push({ bus, value }),
    stopBus: (bus) => engine.stops.push(bus),
    running: () => engine.isRunning,
    decode: () => Promise.resolve(null),
    playBuffer: (buffer, delay, onEnded) => {
      const played = { buffer, delay, stopped: false };
      engine.buffers.push(played);
      return {
        stop: () => {
          if (played.stopped) return;
          played.stopped = true;
          onEnded();
        },
      };
    },
  };
  return engine;
}
