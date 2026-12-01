// What the Reels view shows about recording, setup and the narrator: which
// scopes record, the absolute paths a setup would write, the saved settings
// and the Kiro CLI status. Environment-neutral: no Node or DOM imports.
import { isSettings, MODEL_ID, type Settings } from "./settings";
export type RecordingScope = "off" | "workspace" | "global" | "both";
export interface ViewPaths {
  globalHook: string;
  globalRecorder: string;
  streamDir: string;
  /** Null without an open folder. */
  workspaceHook: string | null;
  workspaceRecorder: string | null;
  /** `<folder>/.kiro/episodes/`, which workspace setup creates; null without a folder. */
  workspaceEpisodes: string | null;
}
export type NarratorCli = "unchecked" | "checking" | "missing" | "signed-out" | "ready";
/** Kiro CLI as the setup screen shows it; models are listed only when signed in. */
export interface NarratorStatus {
  cli: NarratorCli;
  version: string | null;
  models: string[];
}
/** Most model ids one state carries. */
export const MAX_NARRATOR_MODELS = 100;
export interface ViewState {
  recording: RecordingScope;
  paths: ViewPaths;
  /** False without an open folder or in Restricted Mode. */
  canRecordWorkspace: boolean;
  /** The window is in Restricted Mode: no recording setup, git or narrator runs. */
  restricted: boolean;
  /** The one-screen setup was saved once. */
  setupDone: boolean;
  settings: Settings;
  narrator: NarratorStatus;
  /** Message of the last failed setup from the view, else null. */
  setupError: string | null;
}
const RECORDING: readonly unknown[] = ["off", "workspace", "global", "both"];
const NARRATOR_CLI: readonly unknown[] = ["unchecked", "checking", "missing", "signed-out", "ready"];
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isStringOrNull = (value: unknown): boolean => value === null || isString(value);
function isViewPaths(value: unknown): value is ViewPaths {
  return (
    isObject(value) &&
    isString(value.globalHook) &&
    isString(value.globalRecorder) &&
    isString(value.streamDir) &&
    isStringOrNull(value.workspaceHook) &&
    isStringOrNull(value.workspaceRecorder) &&
    isStringOrNull(value.workspaceEpisodes)
  );
}
/** True when `value` has the shape of a `NarratorStatus` with valid model ids. */
export function isNarratorStatus(value: unknown): value is NarratorStatus {
  if (!isObject(value) || !NARRATOR_CLI.includes(value.cli) || !isStringOrNull(value.version)) return false;
  const models = value.models;
  return (
    Array.isArray(models) &&
    models.length <= MAX_NARRATOR_MODELS &&
    models.every((model) => isString(model) && MODEL_ID.test(model))
  );
}
/** True when `value` has the shape of a `ViewState`. */
export function isViewState(value: unknown): value is ViewState {
  return (
    isObject(value) &&
    RECORDING.includes(value.recording) &&
    isViewPaths(value.paths) &&
    typeof value.canRecordWorkspace === "boolean" &&
    typeof value.restricted === "boolean" &&
    typeof value.setupDone === "boolean" &&
    isSettings(value.settings) &&
    isNarratorStatus(value.narrator) &&
    isStringOrNull(value.setupError)
  );
}
