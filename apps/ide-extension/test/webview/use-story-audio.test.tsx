// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlayerEvent, PlayerEventListener, PlayerEventType, PlayerRef } from "@kiro-shorts/reel-player";
import { DUCK_GAIN } from "../../src/webview/audio/music-bed";
import { useStoryAudio, type StoryAudioOptions } from "../../src/webview/audio/use-story-audio";
import { buildStoryTimeline } from "../../src/webview/reel/story-timeline";
import { DAVID, installSpeech, TOLGA, type FakeSpeech } from "./dom-stubs";
import { fakeAudioEngine, type FakeAudioEngine } from "./fake-audio-engine";
import { STORYBOARD } from "./story-fixtures";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const TIMELINE = buildStoryTimeline(STORYBOARD, true);
const ALL_ON: StoryAudioOptions = { voice: true, music: true, effects: true, muted: false };
interface FakePlayer extends PlayerRef {
  emit(type: PlayerEventType, frame: number): void;
}
function fakePlayer(): FakePlayer {
  const listeners = new Map<PlayerEventType, Set<PlayerEventListener>>();
  let frame = 0;
  let playing = false;
  const player: FakePlayer = {
    play: () => player.emit("play", frame),
    pause: () => player.emit("pause", frame),
    toggle: () => undefined,
    seekTo: (to) => {
      frame = to;
    },
    getCurrentFrame: () => frame,
    isPlaying: () => playing,
    mute: () => undefined,
    unmute: () => undefined,
    isMuted: () => false,
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    emit: (type, at) => {
      frame = at;
      if (type === "play") playing = true;
      if (type === "pause") playing = false;
      const event: PlayerEvent = { type, frame: at };
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
    },
  };
  return player;
}
let container: HTMLDivElement;
let root: Root;
let speech: FakeSpeech;
let engine: FakeAudioEngine;
let player: FakePlayer;
function Harness({ options }: { options: StoryAudioOptions }) {
  const ref = useRef<PlayerRef | null>(player);
  useStoryAudio(ref, TIMELINE, STORYBOARD, options, engine);
  return null;
}
function mount(options: StoryAudioOptions = ALL_ON): void {
  act(() => root.render(<Harness options={options} />));
}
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
const musicTones = () => engine.tones.filter((tone) => tone.bus === "music").length;
describe("useStoryAudio", () => {
  it("starts the bed, a whoosh and the hook narration on play with the persona voice", () => {
    mount();
    act(() => player.emit("play", 0));
    expect(musicTones()).toBeGreaterThan(0);
    expect(engine.noises).toHaveLength(1);
    expect(speech.spoken.map((line) => line.text)).toEqual([STORYBOARD.beats[0]?.narration]);
    expect(speech.spoken[0]?.voice).toBe(DAVID);
    expect(speech.utterances[0]).toMatchObject({ rate: 1.12, pitch: 1.05 });
  });
  it("waits the persona's lead before the first sentence and its gap between sentences", () => {
    const board = { ...STORYBOARD, persona: "crypt-keeper" as const };
    function Slow() {
      const ref = useRef<PlayerRef | null>(player);
      useStoryAudio(ref, buildStoryTimeline(board, true), board, ALL_ON, engine);
      return null;
    }
    act(() => root.render(<Slow />));
    // Play from the result beat: "Forty lines in, six out. The tests passed."
    act(() => player.emit("play", buildStoryTimeline(board, true).entries.at(-1)?.from ?? 0));
    expect(speech.spoken).toEqual([]);
    act(() => vi.advanceTimersByTime(250));
    expect(speech.spoken.map((line) => line.text)).toEqual(["Forty lines in, six out."]);
    expect(speech.utterances[0]).toMatchObject({ rate: 0.85, pitch: 0.95 });
    act(() => speech.utterances[0]?.onstart?.());
    expect(engine.gains.at(-1)).toEqual({ bus: "music", value: DUCK_GAIN });
    act(() => speech.utterances[0]?.onend?.());
    expect(engine.gains.at(-1)).toEqual({ bus: "music", value: DUCK_GAIN });
    act(() => vi.advanceTimersByTime(449));
    expect(speech.spoken).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(speech.spoken.map((line) => line.text)).toEqual(["Forty lines in, six out.", "The tests passed."]);
    act(() => speech.utterances[1]?.onstart?.());
    act(() => speech.utterances[1]?.onend?.());
    expect(engine.gains.at(-1)).toEqual({ bus: "music", value: 1 });
  });
  it("drops a pending lead when playback pauses", () => {
    const board = { ...STORYBOARD, persona: "ghost" as const };
    function Slow() {
      const ref = useRef<PlayerRef | null>(player);
      useStoryAudio(ref, buildStoryTimeline(board, true), board, ALL_ON, engine);
      return null;
    }
    act(() => root.render(<Slow />));
    act(() => player.emit("play", 0));
    act(() => player.emit("pause", 1));
    act(() => vi.advanceTimersByTime(1000));
    expect(speech.spoken).toEqual([]);
  });
  it("ducks the bed while speaking and restores it when the line ends", () => {
    mount();
    act(() => player.emit("play", 0));
    act(() => speech.utterances[0]?.onstart?.());
    expect(engine.gains.at(-1)).toEqual({ bus: "music", value: DUCK_GAIN });
    act(() => speech.utterances[0]?.onend?.());
    expect(engine.gains.at(-1)).toEqual({ bus: "music", value: 1 });
  });
  it("speaks each beat as playback enters it, with a chime on code and a sting on the result", () => {
    mount();
    act(() => player.emit("play", 0));
    let frame = 0;
    for (const entry of TIMELINE.entries.slice(1)) {
      while (frame < entry.from) {
        frame = Math.min(entry.from, frame + 20);
        act(() => player.emit("frameupdate", frame));
      }
    }
    // The first sentence of each beat; the next sentence waits for the end of the previous one.
    expect(speech.spoken.map((line) => line.text)).toEqual(
      STORYBOARD.beats.map((beat) => beat.narration.split(/(?<=[.!?])\s+/)[0]),
    );
    expect(engine.noises).toHaveLength(4);
    expect(engine.tones.filter((tone) => tone.bus === "effects")).toHaveLength(4);
  });
  it("stops speech and the bed on pause, on a seek and on unmount", () => {
    mount();
    act(() => player.emit("play", 0));
    const cancels = speech.cancels;
    act(() => player.emit("pause", 5));
    expect(speech.cancels).toBeGreaterThan(cancels);
    expect(engine.stops).toContain("music");
    act(() => player.emit("play", 5));
    const stops = engine.stops.length;
    act(() => player.emit("frameupdate", 200));
    expect(engine.stops.length).toBeGreaterThan(stops);
    act(() => root.unmount());
    expect(engine.stops.length).toBeGreaterThan(stops + 1);
    root = createRoot(container);
  });
  it("plays and speaks nothing when muted", () => {
    mount({ ...ALL_ON, muted: true });
    act(() => player.emit("play", 0));
    act(() => player.emit("frameupdate", TIMELINE.entries[1]?.from ?? 0));
    expect(speech.spoken).toEqual([]);
    expect(engine.tones).toEqual([]);
    expect(engine.noises).toEqual([]);
  });
  it("honours each layer's own setting", () => {
    mount({ voice: false, music: true, effects: false, muted: false });
    act(() => player.emit("play", 0));
    expect(speech.spoken).toEqual([]);
    expect(engine.noises).toEqual([]);
    expect(musicTones()).toBeGreaterThan(0);
  });
});
