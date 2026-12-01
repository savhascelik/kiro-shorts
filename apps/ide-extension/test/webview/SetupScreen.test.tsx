// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ViewState } from "../../src/shared/view-state";
import { CREDITS_TEXT, LANGUAGE_TEXT, LM_CONSENT_TEXT, modelOptions, voiceLine } from "../../src/webview/SetupNarrator";
import { ANIMATED_LM_TEXT, ANIMATED_TEXT } from "../../src/webview/SetupAnimated";
import { CHANNEL_TEXT } from "../../src/webview/SetupChannel";
import { PER_FOLDER_EPISODES, RESTRICTED_TEXT } from "../../src/webview/SetupRecording";
import { SetupScreen } from "../../src/webview/SetupScreen";
import { STATE } from "./feed-fixtures";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
let container: HTMLDivElement;
let root: Root;
let saved: number;
let cancelled: number;
async function render(state: ViewState, reopened = false): Promise<void> {
  await act(async () =>
    root.render(
      <SetupScreen
        state={state}
        onSaved={() => void (saved += 1)}
        onCancel={reopened ? () => void (cancelled += 1) : null}
      />,
    ),
  );
}
const buttons = (): string[] => [...container.querySelectorAll("button")].map((element) => element.textContent ?? "");
function radio(label: string): HTMLInputElement {
  const found = [...container.querySelectorAll("label")].find((element) => element.textContent?.startsWith(label));
  const input = found?.querySelector("input");
  if (input === null || input === undefined) throw new Error(`no option ${label}`);
  return input;
}
async function choose(label: string): Promise<void> {
  await act(async () => radio(label).click());
}
async function select(name: string, value: string): Promise<void> {
  const element = container.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`);
  if (element === null) throw new Error(`no select ${name}`);
  await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const pathList = (): string[] =>
  [...container.querySelectorAll('[aria-label="Paths Save writes"] li')].map((item) => item.textContent ?? "");
beforeEach(() => {
  posted.length = 0;
  saved = 0;
  cancelled = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
describe("SetupScreen", () => {
  it("names every path the chosen scope writes and posts only the CLI check before Save", async () => {
    await render(STATE);
    expect(posted).toEqual([{ type: "checkNarrator" }]);
    expect(pathList()).toEqual([STATE.paths.globalRecorder, STATE.paths.streamDir, STATE.paths.globalHook]);
    expect(container.textContent).toContain(PER_FOLDER_EPISODES);
    await choose("This workspace only");
    expect(pathList()).toEqual([STATE.paths.workspaceRecorder, STATE.paths.workspaceHook, STATE.paths.workspaceEpisodes]);
    await choose("Not now");
    expect(pathList()).toEqual([]);
    expect(buttons()).toEqual(["Try demo mode", "Save"]);
    expect(posted).toEqual([{ type: "checkNarrator" }]);
    expect(container.textContent).toContain(CREDITS_TEXT);
    expect(container.textContent).toContain(LANGUAGE_TEXT);
  });
  it("posts saveSetup with the chosen scope and the edited settings", async () => {
    await render({ ...STATE, narrator: { ...STATE.narrator, cli: "ready", version: "2.27.0", models: ["auto", "claude-sonnet-4.5"] } });
    await choose("This workspace only");
    await choose("Manual");
    await select("Narrator model", "claude-sonnet-4.5");
    await select("Narration language", "tr");
    expect(container.querySelector('[data-testid="voice-line"]')?.textContent).toBe(voiceLine("tr", false));
    await act(async () => radio("Music").click());
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Save and start recording")?.click());
    expect(posted.at(-1)).toEqual({
      type: "saveSetup",
      settings: { ...STATE.settings, shorts: "manual", model: "claude-sonnet-4.5", language: "tr", music: false },
      scope: "workspace",
    });
    expect(saved).toBe(1);
  });
  it("picks where the channel page opens, as an editor tab by default", async () => {
    await render(STATE);
    const location = () => container.querySelector<HTMLSelectElement>('select[aria-label="Channel page opens"]');
    expect(location()?.value).toBe("editor");
    expect([...(location()?.options ?? [])].map((option) => option.textContent)).toEqual(["As an editor tab", "Beside the active editor"]);
    expect(container.textContent).toContain(CHANNEL_TEXT);
    await select("Channel page opens", "beside");
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Save"))?.click());
    expect(posted.at(-1)).toMatchObject({ type: "saveSetup", settings: { ...STATE.settings, channel: "beside" } });
  });
  it("offers animated shorts with the credits consent, off by default, hidden for the template narrator", async () => {
    const checkbox = () => container.querySelector<HTMLInputElement>('input[aria-label="Animated shorts"]');
    const consent = () => container.querySelector('[data-testid="animated-consent"]')?.textContent;
    await render(STATE);
    expect(checkbox()?.checked).toBe(false);
    expect(consent()).toBe(ANIMATED_TEXT);
    expect(ANIMATED_TEXT).toBe(
      "Directed scenes make each AI reply longer, so a short uses more Kiro credits. If the scenes come back unusable, Kiro Shorts asks once more for corrected scenes, so a story can take two calls. When off, shorts use built-in scenes.",
    );
    await act(async () => checkbox()?.click());
    expect(checkbox()?.checked).toBe(true);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Save"))?.click());
    expect(posted.at(-1)).toMatchObject({ type: "saveSetup", settings: { animated: true } });
    await select("Narrator model", "template");
    expect(checkbox()).toBeNull();
    expect(consent()).toBeUndefined();
    expect(container.querySelector('[data-testid="credits-consent"]')).toBeNull();
  });
  it("shows the Kiro CLI status and keeps a saved model that the CLI does not list", async () => {
    await render({ ...STATE, narrator: { ...STATE.narrator, cli: "ready", version: "2.27.0", models: ["claude-sonnet-4.5"] } });
    expect(container.querySelector('[data-testid="cli-line"]')?.textContent).toBe("Kiro CLI 2.27.0 is signed in.");
    await render({ ...STATE, narrator: { ...STATE.narrator, cli: "signed-out", version: null, models: [] } });
    expect(container.querySelector('[data-testid="cli-line"]')?.textContent).toContain("Run kiro-cli login in a terminal");
    await render({ ...STATE, narrator: { ...STATE.narrator, cli: "missing", version: null, models: [] } });
    expect(container.querySelector('[data-testid="cli-line"]')?.textContent).toBe(
      "Kiro CLI was not found; shorts use template narration.",
    );
    expect(modelOptions(["auto", "m1"], "m2").map((option) => option.label)).toEqual([
      "Auto (Kiro picks)",
      "m1",
      "m2",
      "No AI: template narration",
    ]);
  });
  it("hides the IDE model option when the IDE has no language models", async () => {
    const lmLine = () => container.querySelector('[data-testid="lm-line"]')?.textContent;
    const labels = () => [...container.querySelectorAll('select[aria-label="Narrator model"] option')].map((o) => o.textContent);
    await render({ ...STATE, narrator: { ...STATE.narrator, lm: { state: "none", models: [] } } });
    expect(lmLine()).toBe("No language models found in this IDE.");
    expect(labels()).toEqual(["Auto (Kiro picks)", "No AI: template narration"]);
    await render({ ...STATE, narrator: { ...STATE.narrator, lm: { state: "unsupported", models: [] } } });
    expect(lmLine()).toBe("This IDE has no language model API.");
    await render({ ...STATE, narrator: { ...STATE.narrator, lm: { state: "checking", models: [] } } });
    expect(lmLine()).toBe("Checking language models in this IDE…");
    await render({ ...STATE, restricted: true });
    expect(container.querySelector('[data-testid="lm-line"]')).toBeNull();
  });
  it("lists an IDE model and shows the consent line when it is chosen", async () => {
    const lm = { state: "available" as const, models: [{ id: "copilot-gpt-4o", label: "copilot GPT-4o" }] };
    await render({ ...STATE, narrator: { ...STATE.narrator, lm } });
    expect(container.querySelector('[data-testid="lm-line"]')?.textContent).toBe("1 language model in this IDE can narrate.");
    const options = [...container.querySelectorAll<HTMLOptionElement>('select[aria-label="Narrator model"] option')];
    expect(options.map((o) => [o.value, o.textContent])).toContainEqual(["lm:copilot-gpt-4o", "copilot GPT-4o (IDE model)"]);
    expect(container.querySelector('[data-testid="lm-consent"]')).toBeNull();
    expect(container.querySelector('[data-testid="credits-consent"]')?.textContent).toBe(CREDITS_TEXT);
    expect(container.querySelector('[data-testid="animated-consent"]')?.textContent).toBe(ANIMATED_TEXT);
    await select("Narrator model", "lm:copilot-gpt-4o");
    expect(container.querySelector('[data-testid="lm-consent"]')?.textContent).toBe(LM_CONSENT_TEXT);
    expect(container.textContent).not.toContain(CREDITS_TEXT);
    expect(container.textContent).not.toContain("Kiro credits");
    expect(container.querySelector('[data-testid="animated-consent"]')?.textContent).toBe(ANIMATED_LM_TEXT);
    expect(ANIMATED_LM_TEXT).toBe(
      "Directed scenes make each reply of the IDE model longer. If the scenes come back unusable, Kiro Shorts asks the model once more, so a story can take two requests. When off, shorts use built-in scenes.",
    );
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Save"))?.click());
    expect(posted.at(-1)).toMatchObject({ type: "saveSetup", settings: { model: "lm:copilot-gpt-4o" } });
    expect(modelOptions([], "lm:copilot-gpt-4o", lm.models).map((o) => o.value)).toEqual(["auto", "lm:copilot-gpt-4o", "template"]);
  });
  it("installs nothing new when the scope already records, and offers Cancel when reopened", async () => {
    await render({ ...STATE, recording: "global", setupDone: true }, true);
    expect(container.textContent).toContain("Recording: all Kiro windows.");
    expect(radio("Not now").checked).toBe(true);
    await choose("All Kiro windows");
    expect(buttons()).toEqual(["Try demo mode", "Save", "Cancel"]);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Cancel")?.click());
    expect(cancelled).toBe(1);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Save")?.click());
    expect(posted.at(-1)).toMatchObject({ type: "saveSetup", scope: null });
  });
  it("offers no recording and runs no CLI check in Restricted Mode", async () => {
    await render({ ...STATE, restricted: true, canRecordWorkspace: false });
    expect(container.textContent).toContain(RESTRICTED_TEXT);
    expect(container.querySelectorAll('input[name="recording-scope"]')).toHaveLength(0);
    expect(posted).toEqual([]);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Save")?.click());
    expect(posted).toEqual([{ type: "saveSetup", settings: STATE.settings, scope: null }]);
  });
  it("disables This workspace only without a folder and shows the setup error", async () => {
    await render({ ...STATE, canRecordWorkspace: false, setupError: "Kiro Shorts: nope" });
    expect(radio("This workspace only").disabled).toBe(true);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Kiro Shorts: nope");
  });
});
