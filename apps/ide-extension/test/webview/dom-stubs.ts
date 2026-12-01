// jsdom stubs shared by the webview tests: ResizeObserver, matchMedia (reduced
// motion on, so reels never autoplay in tests), an animation frame that never
// ticks, and a fake speech engine that records what it was asked to say.
import { vi } from "vitest";
import type { VoiceLike } from "../../src/webview/voice";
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
export interface SpokenLine {
  text: string;
  lang: string;
  voice: VoiceLike | null;
}
export interface FakeSpeech {
  spoken: SpokenLine[];
  cancels: number;
}
/** Installs a speech engine that lists `voices`; returns what it recorded. */
export function installSpeech(voices: VoiceLike[]): FakeSpeech {
  const fake: FakeSpeech = { spoken: [], cancels: 0 };
  class FakeUtterance {
    voice: VoiceLike | null = null;
    lang = "";
    constructor(readonly text: string) {}
  }
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => voices,
    speak: (utterance: FakeUtterance) =>
      fake.spoken.push({ text: utterance.text, lang: utterance.lang, voice: utterance.voice }),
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
