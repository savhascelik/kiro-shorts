// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlayerEvent, PlayerEventListener, PlayerEventType, PlayerRef } from "@kiro-shorts/reel-player";
import { decodeStory, type NeuralStory } from "../../src/webview/audio/neural-store";
import { useStoryAudio } from "../../src/webview/audio/use-story-audio";
import { buildStoryTimeline, NEURAL_LEAD_FRAMES } from "../../src/webview/reel/story-timeline";
import { DAVID, installSpeech, TOLGA, type FakeSpeech } from "./dom-stubs";
import { fakeAudioEngine, type FakeAudioEngine } from "./fake-audio-engine";
import { STORYBOARD } from "./story-fixtures";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const OPTIONS = { voice: true, music: true, effects: true, muted: false };
const BUFFER = { duration: 2 } as AudioBuffer;
const words = [{ word: "Hi", startMs: 0, endMs: 200 }];
const NEURAL: NeuralStory = {
  persona: STORYBOARD.persona,
  beats: STORYBOARD.beats.map((_, i) => (i === 1 ? null : { buffer: BUFFER, durationMs: 2000, words })),
};
const TIMELINE = buildStoryTimeline(STORYBOARD, true, NEURAL.beats);
function fakePlayer() {
  const listeners = new Map<PlayerEventType, Set<PlayerEventListener>>();
  let frame = 0;
  let playing = false;
  const player = {
    getCurrentFrame: () => frame,
    isPlaying: () => playing,
    addEventListener: (type: PlayerEventType, listener: PlayerEventListener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type: PlayerEventType, listener: PlayerEventListener) => listeners.get(type)?.delete(listener),
    emit: (type: PlayerEventType, at: number) => {
      frame = at;
      if (type === "play") playing = true;
      if (type === "pause") playing = false;
      const event: PlayerEvent = { type, frame: at };
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
    },
  };
  return player as typeof player & PlayerRef;
}
let container: HTMLDivElement;
let root: Root;
let speech: FakeSpeech;
let engine: FakeAudioEngine;
let player: ReturnType<typeof fakePlayer>;
function Harness({ neural }: { neural: NeuralStory | null }) {
  const ref = useRef<PlayerRef | null>(player);
  useStoryAudio(ref, TIMELINE, STORYBOARD, OPTIONS, engine, neural);
  return null;
}
const mount = (neural: NeuralStory | null): void => act(() => root.render(<Harness neural={neural} />));
beforeEach(() => {
  vi.useFakeTimers();
  speech = installSpeech([TOLGA, DAVID]);
  engine = fakeAudioEngine();
  player = fakePlayer();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("useStoryAudio with neural narration", () => {
  it("plays the beat's buffer after the lead instead of the system voice", () => {
    mount(NEURAL);
    act(() => player.emit("play", 0));
    expect(engine.buffers).toHaveLength(1);
    expect(engine.buffers[0]?.delay).toBeCloseTo(NEURAL_LEAD_FRAMES / 30);
    expect(speech.spoken).toEqual([]);
    expect(engine.gains.some((gain) => gain.bus === "music" && gain.value < 1)).toBe(true);
  });
  it("stops the buffer on pause", () => {
    mount(NEURAL);
    act(() => player.emit("play", 0));
    act(() => player.emit("pause", 10));
    expect(engine.buffers[0]?.stopped).toBe(true);
  });
  it("speaks a beat without neural audio with the system voice", () => {
    mount(NEURAL);
    const second = TIMELINE.entries[1];
    act(() => player.emit("play", second?.from ?? 0));
    expect(engine.buffers).toEqual([]);
    expect(speech.spoken.map((line) => line.text)).toEqual([second?.narration]);
  });
  it("uses the system voice when the context is not running or the persona differs", () => {
    engine.isRunning = false;
    mount(NEURAL);
    act(() => player.emit("play", 0));
    expect(engine.buffers).toEqual([]);
    expect(speech.spoken).toHaveLength(1);
    act(() => player.emit("pause", 0));
    engine.isRunning = true;
    mount({ ...NEURAL, persona: STORYBOARD.persona === "ghost" ? "crypt-keeper" : "ghost" });
    act(() => player.emit("play", 0));
    expect(engine.buffers).toEqual([]);
  });
});
describe("decodeStory", () => {
  it("decodes every beat, keeps the words and turns a failed decode into null", async () => {
    const decoded = fakeAudioEngine();
    let calls = 0;
    decoded.decode = async () => (calls++ === 1 ? null : ({ duration: 1.5 } as AudioBuffer));
    const story = await decodeStory({ persona: "ghost", beats: [{ wav: btoa("RIFF"), words }, { wav: btoa("RIFF"), words }, null] }, decoded);
    expect(story.persona).toBe("ghost");
    expect(story.beats[0]).toMatchObject({ durationMs: 1500, words });
    expect(story.beats[1]).toBeNull();
    expect(story.beats[2]).toBeNull();
  });
});
