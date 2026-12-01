import { beforeEach, describe, expect, it } from "vitest";
import { SETTING_KEYS, onSettingsChange, readSettings, writeSettings } from "../src/host/settings-store";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { ConfigurationTarget, configUpdates, configValues, resetStub, workspace } from "./vscode-stub";
beforeEach(() => resetStub());
describe("settings store", () => {
  it("reads the defaults when nothing is set", () => {
    expect(readSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it("reads every key and falls back per invalid value", () => {
    configValues.set("kiroShorts.shorts.mode", "manual");
    configValues.set("kiroShorts.narrator.model", "claude-sonnet-4.5");
    configValues.set("kiroShorts.audio.music", false);
    configValues.set("kiroShorts.audio.voice", "loud");
    configValues.set("kiroShorts.narrator.language", "de");
    configValues.set("kiroShorts.channel.location", "beside");
    expect(readSettings()).toEqual({ ...DEFAULT_SETTINGS, shorts: "manual", model: "claude-sonnet-4.5", music: false, channel: "beside" });
    configValues.set("kiroShorts.channel.location", "panel");
    expect(readSettings().channel).toBe("editor");
    configValues.set("kiroShorts.narrator.model", "--trust-all-tools");
    expect(readSettings().model).toBe("auto");
  });
  it("writes only changed fields to the user settings", async () => {
    const next: Settings = { ...DEFAULT_SETTINGS, model: "template", effects: false };
    await writeSettings(next);
    expect(configUpdates).toEqual([
      { key: `kiroShorts.${SETTING_KEYS.model}`, value: "template", target: ConfigurationTarget.Global },
      { key: `kiroShorts.${SETTING_KEYS.effects}`, value: false, target: ConfigurationTarget.Global },
    ]);
    expect(readSettings()).toEqual(next);
  });
  it("reports kiroShorts changes only", async () => {
    const seen: Settings[] = [];
    const subscription = onSettingsChange((settings) => seen.push(settings));
    await workspace.getConfiguration("editor").update("fontSize", 14, ConfigurationTarget.Global);
    await writeSettings({ ...DEFAULT_SETTINGS, shorts: "off" });
    subscription.dispose();
    await writeSettings({ ...DEFAULT_SETTINGS, shorts: "manual" });
    expect(seen.map((settings) => settings.shorts)).toEqual(["off"]);
  });
});
