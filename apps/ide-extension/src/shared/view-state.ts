// What the Reels view shows about recording: which scopes record, which
// onboarding card to show and the absolute paths a setup would write.
// Environment-neutral: no Node or DOM imports.
export type RecordingScope = "off" | "workspace" | "global" | "both";
export type OnboardingMode = "full" | "compact" | "hidden";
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
export interface ViewState {
  recording: RecordingScope;
  onboarding: OnboardingMode;
  paths: ViewPaths;
  /** False without an open folder or in Restricted Mode. */
  canRecordWorkspace: boolean;
  /** Message of the last failed setup from the view, else null. */
  setupError: string | null;
}
const RECORDING: readonly unknown[] = ["off", "workspace", "global", "both"];
const ONBOARDING: readonly unknown[] = ["full", "compact", "hidden"];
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
/** True when `value` has the exact shape of a `ViewState`. */
export function isViewState(value: unknown): value is ViewState {
  return (
    isObject(value) &&
    RECORDING.includes(value.recording) &&
    ONBOARDING.includes(value.onboarding) &&
    isViewPaths(value.paths) &&
    typeof value.canRecordWorkspace === "boolean" &&
    isStringOrNull(value.setupError)
  );
}
