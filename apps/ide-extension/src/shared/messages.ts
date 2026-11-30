// Typed protocol between the extension host and the webview. Both sides run
// every incoming message through a guard; anything that fails it is dropped.
// Environment-neutral: no Node or DOM imports.
import { toEpisode, type Episode } from "./episode";
export type EpisodeVia = "vscode-watcher" | "fs-watch";
export interface ReelProbeResult {
  highlighterReady: boolean;
  playerMounted: boolean;
  framesAdvanced: number;
  error: string | null;
}
export interface SpeechProbeResult {
  available: boolean;
  voiceCount: number;
  localVoiceCount: number;
  localVoiceNames: string[];
}
export type SpikeAnswerValue = "yes" | "no" | "not verified";
export interface SpikeAnswer {
  id: 1 | 2 | 3 | 4 | 5;
  question: string;
  answer: SpikeAnswerValue;
  detail: string;
  howChecked: string;
}
export type HostMessage =
  | { type: "episode"; episode: Episode; hostReceivedAt: number; via: EpisodeVia }
  | { type: "runProbes" }
  | { type: "spikeResults"; answers: SpikeAnswer[] };
export type WebviewMessage =
  | { type: "ready" }
  | { type: "episodeAck"; id: string; webviewReceivedAt: number }
  | { type: "probeResults"; reel: ReelProbeResult; speech: SpeechProbeResult; cspViolations: string[] };
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}
function isReelProbe(value: unknown): value is ReelProbeResult {
  return (
    isObject(value) &&
    typeof value.highlighterReady === "boolean" &&
    typeof value.playerMounted === "boolean" &&
    isCount(value.framesAdvanced) &&
    (value.error === null || isString(value.error))
  );
}
function isSpeechProbe(value: unknown): value is SpeechProbeResult {
  return (
    isObject(value) &&
    typeof value.available === "boolean" &&
    isCount(value.voiceCount) &&
    isCount(value.localVoiceCount) &&
    isStringArray(value.localVoiceNames)
  );
}
const ANSWER_IDS: readonly unknown[] = [1, 2, 3, 4, 5];
const ANSWER_VALUES: readonly unknown[] = ["yes", "no", "not verified"];
function isSpikeAnswer(value: unknown): value is SpikeAnswer {
  return (
    isObject(value) &&
    ANSWER_IDS.includes(value.id) &&
    isString(value.question) &&
    ANSWER_VALUES.includes(value.answer) &&
    isString(value.detail) &&
    isString(value.howChecked)
  );
}
/** True when `value` is a message the webview may send to the host. */
export function isWebviewMessage(value: unknown): value is WebviewMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "ready":
      return true;
    case "episodeAck":
      return isString(value.id) && isTime(value.webviewReceivedAt);
    case "probeResults":
      return isReelProbe(value.reel) && isSpeechProbe(value.speech) && isStringArray(value.cspViolations);
    default:
      return false;
  }
}
/** True when `value` is a message the host may send to the webview. */
export function isHostMessage(value: unknown): value is HostMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "episode":
      return (
        toEpisode(value.episode) !== null &&
        isTime(value.hostReceivedAt) &&
        (value.via === "vscode-watcher" || value.via === "fs-watch")
      );
    case "runProbes":
      return true;
    case "spikeResults":
      return Array.isArray(value.answers) && value.answers.every(isSpikeAnswer);
    default:
      return false;
  }
}
