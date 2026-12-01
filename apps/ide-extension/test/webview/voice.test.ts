import { describe, expect, it } from "vitest";
import { pickVoice, type VoiceLike } from "../../src/webview/voice";
const TOLGA: VoiceLike = { name: "Microsoft Tolga - Turkish", lang: "tr-TR", localService: true };
const DAVID: VoiceLike = { name: "Microsoft David - English (United States)", lang: "en-US", localService: true };
const HAZEL: VoiceLike = { name: "Microsoft Hazel - English (Great Britain)", lang: "en_GB", localService: true };
const ONLINE_US: VoiceLike = { name: "Google US English", lang: "en-US", localService: false };
describe("pickVoice", () => {
  it("prefers the exact en-US local voice over the first voice", () => {
    expect(pickVoice([TOLGA, DAVID])).toBe(DAVID);
  });
  it("falls back to another local English voice, reading _ as -", () => {
    expect(pickVoice([TOLGA, HAZEL])).toBe(HAZEL);
  });
  it("never picks a voice that is not local", () => {
    expect(pickVoice([ONLINE_US])).toBeNull();
    expect(pickVoice([ONLINE_US, TOLGA])).toBeNull();
  });
  it("returns null without voices", () => {
    expect(pickVoice([])).toBeNull();
  });
  it("matches the language case-insensitively and honours another wanted language", () => {
    expect(pickVoice([{ ...DAVID, lang: "EN-us" }])?.name).toBe(DAVID.name);
    expect(pickVoice([DAVID, TOLGA], "tr-TR")).toBe(TOLGA);
  });
});
