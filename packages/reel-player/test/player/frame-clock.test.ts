// FrameClock with a fake time source, a fake frame scheduler, and fake audio
// elements: wall-clock playback, seeking, the end, looping, and audio sync.
import { describe, expect, it, vi } from "vitest";
import type { AudioElementLike } from "../../src/player/audio-tracks";
import { FrameClock } from "../../src/player/frame-clock";
import type { ClockHost, FrameClockOptions } from "../../src/player/frame-clock";

/** A host whose time moves only when the test says so. */
function fakeHost() {
  let time = 0;
  let next = 1;
  const pending = new Map<number, () => void>();
  const host: ClockHost = {
    now: () => time,
    requestFrame: (callback) => {
      const id = next++;
      pending.set(id, callback);
      return id;
    },
    cancelFrame: (id) => {
      pending.delete(id);
    },
  };
  /** Advances time by `ms` and runs the frame callbacks queued before. */
  function advance(ms: number): void {
    time += ms;
    const callbacks = [...pending.values()];
    pending.clear();
    for (const callback of callbacks) callback();
  }
  return { host, advance, pending };
}

class FakeAudio implements AudioElementLike {
  currentTime = 0;
  muted = false;
  paused = true;
  ended = false;
  playCalls = 0;
  play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
}

const FPS = 30;
/** One frame at 30 fps, rounded up so a tick always lands on the next frame. */
const FRAME_MS = 1000 / FPS + 0.01;

function makeClock(options: Partial<FrameClockOptions> = {}) {
  const fake = fakeHost();
  const clock = new FrameClock(fake.host, { fps: FPS, durationInFrames: 90, ...options });
  return { clock, ...fake };
}

describe("FrameClock on wall time", () => {
  it("advances while playing and holds while paused", () => {
    const onFrame = vi.fn();
    const onPlayingChange = vi.fn();
    const { clock, advance } = makeClock({ onFrame, onPlayingChange });
    clock.play();
    expect(clock.playing).toBe(true);
    expect(onPlayingChange).toHaveBeenLastCalledWith(true);
    advance(FRAME_MS * 10);
    expect(clock.frame).toBe(10);
    expect(onFrame).toHaveBeenLastCalledWith(10);
    clock.pause();
    expect(onPlayingChange).toHaveBeenLastCalledWith(false);
    advance(FRAME_MS * 10);
    expect(clock.frame).toBe(10);
  });

  it("seeks, clamps the target, and keeps playing from there", () => {
    const { clock, advance } = makeClock();
    clock.seekTo(40);
    expect(clock.frame).toBe(40);
    clock.seekTo(500);
    expect(clock.frame).toBe(89);
    clock.seekTo(-3);
    expect(clock.frame).toBe(0);
    clock.seekTo(20);
    clock.play();
    advance(FRAME_MS * 5);
    expect(clock.frame).toBe(25);
  });

  it("stops at the last frame and fires onEnded without loop", () => {
    const onEnded = vi.fn();
    const { clock, advance, pending } = makeClock({ onEnded, durationInFrames: 30 });
    clock.play();
    advance(FRAME_MS * 40);
    expect(clock.frame).toBe(29);
    expect(clock.playing).toBe(false);
    expect(onEnded).toHaveBeenCalledTimes(1);
    expect(pending.size).toBe(0);
  });

  it("wraps to frame 0 with loop", () => {
    const onEnded = vi.fn();
    const { clock, advance } = makeClock({ onEnded, durationInFrames: 30, loop: true });
    clock.play();
    advance(FRAME_MS * 40);
    expect(clock.frame).toBe(0);
    expect(clock.playing).toBe(true);
    advance(FRAME_MS * 3);
    expect(clock.frame).toBe(3);
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("toggles and restarts from 0 when played at the end", () => {
    const { clock } = makeClock({ initialFrame: 89 });
    clock.toggle();
    expect(clock.playing).toBe(true);
    expect(clock.frame).toBe(0);
    clock.toggle();
    expect(clock.playing).toBe(false);
  });
});

describe("FrameClock with audio", () => {
  const track = { src: "a.wav", from: 30, durationInFrames: 30 };

  it("starts the track when its slot is entered, at the matching time", () => {
    const element = new FakeAudio();
    const { clock, advance } = makeClock({ initialFrame: 28 });
    clock.setAudio([{ track, element }]);
    clock.play();
    expect(element.paused).toBe(true);
    advance(FRAME_MS * 2);
    expect(clock.frame).toBe(30);
    expect(element.paused).toBe(false);
    expect(element.currentTime).toBe(0);
  });

  it("follows currentTime while the track plays", () => {
    const element = new FakeAudio();
    const { clock, advance } = makeClock({ initialFrame: 30 });
    clock.setAudio([{ track, element }]);
    clock.play();
    expect(element.playCalls).toBe(1);
    // The audio runs ahead of wall time: the clock follows the audio.
    element.currentTime = 0.5;
    advance(1);
    expect(clock.frame).toBe(45);
    // The audio stalls: the clock waits for it.
    advance(FRAME_MS * 5);
    expect(clock.frame).toBe(45);
  });

  it("continues on wall time after the track ends and pauses it when the slot is left", () => {
    const element = new FakeAudio();
    const { clock, advance } = makeClock({ initialFrame: 30 });
    clock.setAudio([{ track, element }]);
    clock.play();
    element.currentTime = 0.5;
    advance(1);
    expect(clock.frame).toBe(45);
    element.ended = true;
    advance(FRAME_MS * 5);
    expect(clock.frame).toBe(50);
    advance(FRAME_MS * 10);
    expect(clock.frame).toBe(60);
    expect(element.paused).toBe(true);
  });

  it("re-positions the track on seek and pauses it on pause", () => {
    const element = new FakeAudio();
    const { clock } = makeClock();
    clock.setAudio([{ track, element }]);
    clock.play();
    clock.seekTo(45);
    expect(element.currentTime).toBe(0.5);
    expect(element.paused).toBe(false);
    clock.pause();
    expect(element.paused).toBe(true);
  });

  it("runs on wall time when play() is rejected", async () => {
    const element = new FakeAudio();
    element.play = () => Promise.reject(new Error("blocked"));
    const { clock, advance } = makeClock({ initialFrame: 30 });
    clock.setAudio([{ track, element }]);
    clock.play();
    await Promise.resolve();
    advance(FRAME_MS * 3);
    expect(clock.frame).toBe(33);
  });

  it("passes mute to every element", () => {
    const a = new FakeAudio();
    const b = new FakeAudio();
    const { clock } = makeClock({ muted: true });
    clock.setAudio([
      { track, element: a },
      { track: { ...track, from: 60 }, element: b },
    ]);
    expect(a.muted).toBe(true);
    expect(b.muted).toBe(true);
    clock.setMuted(false);
    expect(clock.muted).toBe(false);
    expect([a.muted, b.muted]).toEqual([false, false]);
  });
});
