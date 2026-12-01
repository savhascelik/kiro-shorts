// The story feed settings in VS Code's configuration. Every key has
// application scope in the manifest, so a cloned workspace cannot switch the
// narrator model or turn on AI runs that spend the user's credits.
import * as vscode from "vscode";
import { normalizeSettings, type Settings } from "../shared/settings";
export const SETTINGS_SECTION = "kiroShorts";
/** Configuration key (under SETTINGS_SECTION) of each settings field. */
export const SETTING_KEYS: Readonly<Record<keyof Settings, string>> = Object.freeze({
  shorts: "shorts.mode",
  model: "narrator.model",
  language: "narrator.language",
  voice: "audio.voice",
  music: "audio.music",
  effects: "audio.effects",
  animated: "shorts.animated",
  neuralVoice: "audio.neural",
  channel: "channel.location",
});
const FIELDS = Object.keys(SETTING_KEYS) as (keyof Settings)[];
/** The current settings; invalid or missing values take their defaults. */
export function readSettings(): Settings {
  const config = vscode.workspace.getConfiguration(SETTINGS_SECTION);
  const raw: Record<string, unknown> = {};
  for (const field of FIELDS) raw[field] = config.get<unknown>(SETTING_KEYS[field]);
  return normalizeSettings(raw);
}
/** Writes the fields that differ from the current settings to the user settings. */
export async function writeSettings(settings: Settings): Promise<void> {
  const config = vscode.workspace.getConfiguration(SETTINGS_SECTION);
  const current = readSettings();
  for (const field of FIELDS) {
    if (current[field] === settings[field]) continue;
    await config.update(SETTING_KEYS[field], settings[field], vscode.ConfigurationTarget.Global);
  }
}
/** Calls `listener` with the new settings after any kiroShorts setting changes. */
export function onSettingsChange(listener: (settings: Settings) => void): vscode.Disposable {
  return vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration(SETTINGS_SECTION)) listener(readSettings());
  });
}
