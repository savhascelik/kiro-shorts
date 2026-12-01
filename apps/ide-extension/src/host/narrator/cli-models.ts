// The models Kiro CLI offers. `chat --list-models` starts a browser login
// when signed out, so callers run it only for a `ready` CliStatus.
import { tmpdir } from "node:os";
import { MODEL_ID } from "../../shared/settings";
import type { CliRunner } from "./cli-run";
import { extractJson } from "./storyboard-parse";
export const LIST_MODELS_TIMEOUT_MS = 15000;
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function idOf(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (!isObject(entry)) return null;
  for (const key of ["model_id", "modelId", "id"]) {
    const value = entry[key];
    if (typeof value === "string") return value;
  }
  return null;
}
/** Model ids in `chat --list-models --format json` output, default first; [] when unreadable. */
export function parseModelList(stdout: string): string[] {
  const value = extractJson(stdout);
  const entries: unknown[] = Array.isArray(value) ? value : isObject(value) && Array.isArray(value.models) ? value.models : [];
  const preferred = isObject(value) ? (value.default_model ?? value.defaultModel) : undefined;
  const ids = [preferred, ...entries].map(idOf);
  const models: string[] = [];
  for (const id of ids) {
    if (id !== null && MODEL_ID.test(id) && !models.includes(id)) models.push(id);
  }
  return models;
}
/** Model ids offered by the CLI behind `runner`; [] on any failure. */
export async function listModels(runner: CliRunner): Promise<string[]> {
  const result = await runner(["chat", "--list-models", "--format", "json"], {
    timeoutMs: LIST_MODELS_TIMEOUT_MS,
    cwd: tmpdir(),
  });
  if (result.failed || result.timedOut || result.code !== 0) return [];
  return parseModelList(result.stdout);
}
