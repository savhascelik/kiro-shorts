// Stop-to-webview latency samples, kept in workspaceState. Pure.
import type { EpisodeVia } from "../shared/messages";
/** workspaceState key of the stored samples. */
export const LATENCY_KEY = "kiroShorts.latency";
export const MAX_SAMPLES = 50;
export interface LatencySample {
  episodeId: string;
  synthetic: boolean;
  via: EpisodeVia;
  /** Episode `stoppedAt`: when the Stop recorder process started. */
  stoppedAt: number;
  hostReceivedAt: number;
  webviewReceivedAt: number;
  /** `webviewReceivedAt - stoppedAt`. */
  stopToWebviewMs: number;
}
/** A new array with `sample` appended, keeping only the newest `max` samples. */
export function addSample(
  samples: readonly LatencySample[],
  sample: LatencySample,
  max = MAX_SAMPLES,
): LatencySample[] {
  const next = [...samples, sample];
  return next.slice(Math.max(0, next.length - max));
}
function isSample(value: unknown): value is LatencySample {
  if (typeof value !== "object" || value === null) return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.episodeId === "string" &&
    typeof o.synthetic === "boolean" &&
    (o.via === "vscode-watcher" || o.via === "fs-watch") &&
    typeof o.stoppedAt === "number" &&
    typeof o.hostReceivedAt === "number" &&
    typeof o.webviewReceivedAt === "number" &&
    typeof o.stopToWebviewMs === "number"
  );
}
/** The valid samples of a stored value (anything else counts as none). */
export function readSamples(stored: unknown): LatencySample[] {
  return Array.isArray(stored) ? stored.filter(isSample) : [];
}
