// Lists the IDE's language models (`vscode.lm`) for the setup screen. Run
// only by the setup screen's check in a trusted window, never on activation.
// Listing models sends nothing to them; choosing one and pressing Save is
// the consent to narrate with it.
import * as vscode from "vscode";
import { LM_MODEL_PREFIX, MODEL_ID } from "../../shared/settings";
import { MAX_LM_LABEL_CHARS, MAX_LM_MODELS, type LmModel } from "../../shared/view-state";
/** A model list that takes longer counts as none. */
export const LM_CHECK_TIMEOUT_MS = 5000;
export interface LmModelInfo {
  id: string;
  vendor: string;
  name: string;
}
/** The part of `vscode.lm` the check uses; older IDEs have no `selectChatModels`. */
export interface LmListApi {
  selectChatModels?: (selector?: Record<string, never>) => Thenable<readonly LmModelInfo[]>;
}
export interface LmCheck {
  state: "unsupported" | "none" | "available";
  models: LmModel[];
}
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
function labelOf(model: LmModelInfo): string {
  return `${String(model.vendor)} ${String(model.name)}`.replace(CONTROL, "").trim().slice(0, MAX_LM_LABEL_CHARS);
}
function withTimeout<T>(work: Thenable<T>, ms: number): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([Promise.resolve(work), timeout]).finally(() => clearTimeout(handle));
}
/** The IDE models whose `lm:<id>` is a valid model value, at most MAX_LM_MODELS. */
export async function checkLanguageModels(
  lm: LmListApi | null | undefined = vscode.lm as LmListApi | undefined,
  timeoutMs = LM_CHECK_TIMEOUT_MS,
): Promise<LmCheck> {
  if (typeof lm?.selectChatModels !== "function") return { state: "unsupported", models: [] };
  let found: readonly LmModelInfo[];
  try {
    found = await withTimeout(lm.selectChatModels(), timeoutMs);
  } catch {
    return { state: "none", models: [] };
  }
  const models: LmModel[] = [];
  for (const model of Array.isArray(found) ? found : []) {
    if (models.length >= MAX_LM_MODELS) break;
    if (typeof model?.id !== "string" || !MODEL_ID.test(`${LM_MODEL_PREFIX}${model.id}`)) continue;
    if (models.some((known) => known.id === model.id)) continue;
    models.push({ id: model.id, label: labelOf(model) });
  }
  return models.length === 0 ? { state: "none", models } : { state: "available", models };
}
