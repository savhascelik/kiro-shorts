import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, MODEL_ID, isSettings, normalizeSettings } from "../src/shared/settings";
describe("settings", () => {
  it("accepts the defaults and exact valid settings", () => {
    expect(DEFAULT_SETTINGS).toEqual({ shorts: "auto", model: "auto", language: "en", voice: true, music: true, effects: true, animated: false, neuralVoice: false, channel: "editor" });
    expect(isSettings({ ...DEFAULT_SETTINGS })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, animated: true })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, shorts: "manual", model: "claude-sonnet-4.5", music: false })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, model: "template" })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, language: "tr" })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, language: "es" })).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, channel: "beside" })).toBe(true);
  });
  it("rejects wrong shapes and values", () => {
    expect(isSettings(null)).toBe(false);
    expect(isSettings([])).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, extra: 1 })).toBe(false);
    const { effects: _effects, ...missing } = DEFAULT_SETTINGS;
    expect(isSettings(missing)).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, shorts: "always" })).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, language: "de" })).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, model: "--trust-all-tools" })).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, voice: "yes" })).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, animated: 1 })).toBe(false);
    const { animated: _animated, ...v02 } = DEFAULT_SETTINGS;
    expect(isSettings(v02)).toBe(false);
    expect(isSettings({ ...DEFAULT_SETTINGS, channel: "panel" })).toBe(false);
    const { channel: _channel, ...v03 } = DEFAULT_SETTINGS;
    expect(isSettings(v03)).toBe(false);
  });
  it("keeps model ids from ever reading as flags", () => {
    expect(MODEL_ID.test("claude-sonnet-4.5")).toBe(true);
    expect(MODEL_ID.test("anthropic:claude_x")).toBe(true);
    expect(MODEL_ID.test("-x")).toBe(false);
    expect(MODEL_ID.test("a b")).toBe(false);
    expect(MODEL_ID.test("a".repeat(81))).toBe(false);
    expect(MODEL_ID.test("")).toBe(false);
  });
  it("normalizes field by field", () => {
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ language: "es" }).language).toBe("es");
    expect(normalizeSettings({ shorts: "off", model: "--x", language: "de", voice: false, music: 1, effects: false })).toEqual({
      shorts: "off",
      model: "auto",
      language: "en",
      voice: false,
      music: true,
      effects: false,
      animated: false,
      neuralVoice: false,
      channel: "editor",
    });
    expect(normalizeSettings({ neuralVoice: true }).neuralVoice).toBe(true);
    expect(normalizeSettings({ neuralVoice: "yes" }).neuralVoice).toBe(false);
    expect(normalizeSettings({ model: "claude-haiku-4.5" }).model).toBe("claude-haiku-4.5");
    expect(normalizeSettings({ animated: true }).animated).toBe(true);
    expect(normalizeSettings({ animated: "yes" }).animated).toBe(false);
    expect(normalizeSettings({ channel: "beside" }).channel).toBe("beside");
    expect(normalizeSettings({ channel: "panel" }).channel).toBe("editor");
  });
});
