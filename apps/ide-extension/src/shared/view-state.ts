// What the Reels view shows about recording, setup and the narrator: which
// scopes record, the absolute paths a setup would write, the saved settings
// and the Kiro CLI status. Environment-neutral: no Node or DOM imports.
import { isSettings, LM_MODEL_PREFIX, MODEL_ID, type Settings } from "./settings";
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
export type LmState = "unchecked" | "checking" | "unsupported" | "none" | "available";
/** A language model of the IDE (`vscode.lm`); its model value is `lm:<id>`. */
export interface LmModel {
  id: string;
  label: string;
}
/** Kiro CLI as the setup screen shows it; models are listed only when signed in. */
export interface NarratorStatus {
  cli: NarratorCli;
  version: string | null;
  models: string[];
  /** The IDE's language models, checked with the CLI. */
  lm: { state: LmState; models: LmModel[] };
}
/** Most model ids one state carries. */
export const MAX_NARRATOR_MODELS = 100;
/** Most IDE language models one state carries, and the longest label. */
export const MAX_LM_MODELS = 20;
export const MAX_LM_LABEL_CHARS = 60;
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
  /** Demo mode is on: the feed and the channel show the bundled demo shorts. */
  demo: boolean;
}
const RECORDING: readonly unknown[] = ["off", "workspace", "global", "both"];
const NARRATOR_CLI: readonly unknown[] = ["unchecked", "checking", "missing", "signed-out", "ready"];
const LM_STATES: readonly unknown[] = ["unchecked", "checking", "unsupported", "none", "available"];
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
function isLmModel(value: unknown): value is LmModel {
  if (!isObject(value) || Object.keys(value).length !== 2 || !isString(value.id) || !isString(value.label)) return false;
  return MODEL_ID.test(`${LM_MODEL_PREFIX}${value.id}`) && value.label.length <= MAX_LM_LABEL_CHARS;
}
function isLmStatus(value: unknown): value is NarratorStatus["lm"] {
  if (!isObject(value) || Object.keys(value).length !== 2 || !LM_STATES.includes(value.state)) return false;
  const models = value.models;
  return Array.isArray(models) && models.length <= MAX_LM_MODELS && models.every(isLmModel);
}
/** True when `value` has the shape of a `NarratorStatus` with valid model ids. */
export function isNarratorStatus(value: unknown): value is NarratorStatus {
  if (!isObject(value) || !NARRATOR_CLI.includes(value.cli) || !isStringOrNull(value.version)) return false;
  const models = value.models;
  return (
    Array.isArray(models) &&
    models.length <= MAX_NARRATOR_MODELS &&
    models.every((model) => isString(model) && MODEL_ID.test(model)) &&
    isLmStatus(value.lm)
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
    isStringOrNull(value.setupError) &&
    typeof value.demo === "boolean"
  );
}
