// A fake AudioEngine that records what it was asked to play.
import type { AudioBus, AudioEngine, NoiseBurst, Tone } from "../../src/webview/audio/audio-engine";
export interface FakeAudioEngine extends AudioEngine {
  time: number;
  tones: Tone[];
  noises: NoiseBurst[];
  gains: { bus: AudioBus; value: number }[];
  stops: AudioBus[];
}
export function fakeAudioEngine(): FakeAudioEngine {
  const engine: FakeAudioEngine = {
    time: 0,
    tones: [],
    noises: [],
    gains: [],
    stops: [],
    now: () => engine.time,
    playTone: (tone) => engine.tones.push(tone),
    playNoise: (burst) => engine.noises.push(burst),
    setBusGain: (bus, value) => engine.gains.push({ bus, value }),
    stopBus: (bus) => engine.stops.push(bus),
  };
  return engine;
}
