// jsdom stubs shared by the webview tests: ResizeObserver, matchMedia (reduced
// motion on, so reels never autoplay in tests), an animation frame that never
// ticks, and a fake speech engine that records what it was asked to say.
import { vi } from "vitest";
import type { VoiceLike } from "../../src/webview/audio/speech";
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
export function installDomStubs(): void {
  vi.stubGlobal("ResizeObserver", NoopResizeObserver);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes("reduce"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}
/**
 * Animation frames that run only when the test says so, on a clock it moves.
 * `finish()` jumps past the end of any short and runs the queued frames, so
 * a playing Player reaches its last frame and fires `ended`.
 */
export function installFrameDriver(): { finish(): void } {
  let now = 0;
  let pending: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => pending.push(callback));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return {
    finish: () => {
      now += 10_000_000;
      const due = pending;
      pending = [];
      for (const callback of due) callback(now);
    },
  };
}
export interface SpokenLine {
  text: string;
  lang: string;
  voice: VoiceLike | null;
}
/** A recorded utterance; tests call its handlers to play speech start and end. */
export interface FakeUtteranceLike {
  text: string;
  rate?: number;
  pitch?: number;
  onstart?: (() => void) | null;
  onend?: (() => void) | null;
}
export interface FakeSpeech {
  spoken: SpokenLine[];
  cancels: number;
  utterances: FakeUtteranceLike[];
}
/** Installs a speech engine that lists `voices`; returns what it recorded. */
export function installSpeech(voices: VoiceLike[]): FakeSpeech {
  const fake: FakeSpeech = { spoken: [], cancels: 0, utterances: [] };
  class FakeUtterance {
    voice: VoiceLike | null = null;
    lang = "";
    constructor(readonly text: string) {}
  }
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => voices,
    speak: (utterance: FakeUtterance) => {
      fake.utterances.push(utterance);
      fake.spoken.push({ text: utterance.text, lang: utterance.lang, voice: utterance.voice });
    },
    cancel: () => {
      fake.cancels += 1;
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  return fake;
}
export const DAVID: VoiceLike = { name: "Microsoft David - English (United States)", lang: "en-US", localService: true };
export const TOLGA: VoiceLike = { name: "Microsoft Tolga - Turkish", lang: "tr-TR", localService: true };
