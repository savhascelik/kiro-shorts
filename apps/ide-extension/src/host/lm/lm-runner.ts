// One narrator request to a language model of the IDE (`vscode.lm`), made
// only for an `lm:` model the user picked and saved in setup. The prompt is
// the redacted narrator prompt; the reply text is collected up to 1 MiB and
// the request is cancelled at the timeout. Never throws.
import * as vscode from "vscode";
import type { LmResult } from "../narrator/narrator-service";
/** Most reply characters collected; a longer reply fails. */
export const MAX_LM_REPLY_CHARS = 1_048_576;
export const LM_JUSTIFICATION = "Kiro Shorts narrates a finished story from a redacted digest.";
export type { LmResult };
export interface LmChat {
  sendRequest(
    messages: vscode.LanguageModelChatMessage[],
    options: { justification: string },
    token: vscode.CancellationToken,
  ): Thenable<{ text: AsyncIterable<string> }>;
}
/** The part of `vscode.lm` the runner uses. */
export interface LmRunApi {
  selectChatModels?: (selector: { id: string }) => Thenable<readonly LmChat[]>;
}
const result = (patch: Partial<LmResult>): LmResult => ({ stdout: "", failed: false, timedOut: false, missing: false, ...patch });
async function request(lm: LmRunApi, modelId: string, prompt: string, source: vscode.CancellationTokenSource): Promise<LmResult> {
  if (typeof lm.selectChatModels !== "function") return result({ missing: true });
  const [model] = await lm.selectChatModels({ id: modelId });
  if (model === undefined) return result({ missing: true });
  const message = vscode.LanguageModelChatMessage.User(prompt);
  const response = await model.sendRequest([message], { justification: LM_JUSTIFICATION }, source.token);
  let stdout = "";
  for await (const chunk of response.text) {
    if (source.token.isCancellationRequested) break;
    stdout += chunk;
    if (stdout.length > MAX_LM_REPLY_CHARS) {
      source.cancel();
      return result({ failed: true });
    }
  }
  return result({ stdout });
}
/** Sends `prompt` to IDE model `modelId` (the id without `lm:`) and collects the reply. */
export async function runLm(
  modelId: string,
  prompt: string,
  timeoutMs: number,
  lm: LmRunApi | null | undefined = vscode.lm as LmRunApi | undefined,
): Promise<LmResult> {
  if (lm === null || lm === undefined) return result({ missing: true });
  const source = new vscode.CancellationTokenSource();
  let handle: ReturnType<typeof setTimeout> | undefined;
  // A provider that ignores the cancellation still cannot hold the narrator queue.
  const timeout = new Promise<LmResult>((resolve) => {
    handle = setTimeout(() => {
      source.cancel();
      resolve(result({ timedOut: true }));
    }, timeoutMs);
  });
  const work = request(lm, modelId, prompt, source).catch(() => result({ failed: true }));
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(handle);
    source.dispose();
  }
}
