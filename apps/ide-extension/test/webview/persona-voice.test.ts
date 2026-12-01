import { describe, expect, it } from "vitest";
import { PERSONA_PROSODY, pickPersonaVoice } from "../../src/webview/audio/persona-voice";
import { pickVoice, type VoiceLike } from "../../src/webview/audio/speech";
const TOLGA: VoiceLike = { name: "Microsoft Tolga - Turkish", lang: "tr-TR", localService: true };
const MARK: VoiceLike = { name: "Microsoft Mark - English (United States)", lang: "en-US", localService: true };
const ZIRA: VoiceLike = { name: "Microsoft Zira - English (United States)", lang: "en-US", localService: true };
const DAVID: VoiceLike = { name: "Microsoft David - English (United States)", lang: "en-US", localService: true };
const HAZEL: VoiceLike = { name: "Microsoft Hazel - English (Great Britain)", lang: "en_GB", localService: true };
const ONLINE_ZIRA: VoiceLike = { ...ZIRA, name: "Online Zira", localService: false };
const MACHINE = [TOLGA, MARK, ZIRA, DAVID];
describe("pickPersonaVoice", () => {
  it("picks the voice that fits each persona", () => {
    expect(pickPersonaVoice(MACHINE, "ghost", "en")).toBe(ZIRA);
    expect(pickPersonaVoice(MACHINE, "crypt-keeper", "en")).toBe(DAVID);
    expect(pickPersonaVoice(MACHINE, "mad-scientist", "en")).toBe(MARK);
  });
  it("never picks the Turkish voice for English", () => {
    for (const persona of ["ghost", "crypt-keeper", "mad-scientist"] as const) {
      expect(pickPersonaVoice([TOLGA], persona, "en")).toBeNull();
      expect(pickPersonaVoice([TOLGA, HAZEL], persona, "en-US")).toBe(HAZEL);
      expect(pickPersonaVoice(MACHINE, persona, "en-US")).not.toBe(TOLGA);
    }
  });
  it("takes the first local voice of the language when no name fits", () => {
    const plain: VoiceLike = { name: "Local English", lang: "en-US", localService: true };
    expect(pickPersonaVoice([TOLGA, plain], "ghost", "en")).toBe(plain);
  });
  it("never picks a voice that is not local", () => {
    expect(pickPersonaVoice([ONLINE_ZIRA, DAVID], "ghost", "en")).toBe(DAVID);
    expect(pickPersonaVoice([ONLINE_ZIRA], "ghost", "en")).toBeNull();
  });
  it("gives each persona its own rate, pitch and pauses", () => {
    expect(PERSONA_PROSODY["crypt-keeper"]).toMatchObject({ rate: 0.85, pitch: 0.95, leadMs: 250, gapMs: 450 });
    expect(PERSONA_PROSODY["mad-scientist"]).toMatchObject({ rate: 1.12, pitch: 1.05, leadMs: 0, gapMs: 150 });
    expect(PERSONA_PROSODY.ghost).toMatchObject({ rate: 0.82, pitch: 1.0, leadMs: 400, gapMs: 600 });
  });
  it("keeps every pitch near normal, so system voices such as Tolga do not break", () => {
    for (const prosody of Object.values(PERSONA_PROSODY)) {
      expect(prosody.pitch).toBeGreaterThanOrEqual(0.95);
      expect(prosody.pitch).toBeLessThanOrEqual(1.05);
    }
  });
});
describe("pickVoice", () => {
  it("prefers the exact language, then the same primary language, else null", () => {
    expect(pickVoice([TOLGA, HAZEL, DAVID])).toBe(DAVID);
    expect(pickVoice([TOLGA, HAZEL])).toBe(HAZEL);
    expect(pickVoice([TOLGA])).toBeNull();
    expect(pickVoice([DAVID, TOLGA], "tr-TR")).toBe(TOLGA);
  });
});
