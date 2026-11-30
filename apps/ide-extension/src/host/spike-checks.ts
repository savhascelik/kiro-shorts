// "Kiro Shorts: Run Spike Checks". Probes the webview, runs one synthetic Stop
// through the workspace recorder, collects the recorded evidence, evaluates the
// five questions and writes .kiro/episodes/spike-results.{json,md}.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";
import { SPIKE_CHECK_SESSION, type HookScope } from "../shared/episode";
import type { WebviewMessage } from "../shared/messages";
import { isInstalled } from "../hooks/install-recording";
import { globalTarget, workspaceTarget, type InstallTarget } from "../hooks/install-target";
import { ensureEpisodesDir } from "../recorder/episode-store";
import { LATENCY_KEY, readSamples } from "./latency-log";
import type { KiroShortsPanel } from "./panel";
import { INSTALL_STATE_KEYS } from "./recording-commands";
import { collectEpisodeEvidence, type EpisodeEvidence } from "./spike-evidence";
import { evaluateSpike, formatSpikeMarkdown, type InstallRecord, type ProbeReport, type SpikeEvidence } from "./spike-report";
export const READY_TIMEOUT_MS = 10_000;
export const PROBE_TIMEOUT_MS = 15_000;
export const SAMPLE_WAIT_MS = 3_000;
/** Upper bound for the synthetic Stop process (the hook timeout). */
const STOP_PROCESS_TIMEOUT_MS = 15_000;
export interface SpikeCheckContext {
  context: vscode.ExtensionContext;
  activationId: string;
  homeDir: string;
  showPanel(): KiroShortsPanel;
  output(): vscode.OutputChannel;
}
const EMPTY_EVIDENCE: EpisodeEvidence = {
  workspace: { count: 0, firstAt: null, lastAt: null, triggers: [] },
  global: { count: 0, firstAt: null, lastAt: null, triggers: [] },
};
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
function waitForProbe(panel: KiroShortsPanel, timeoutMs: number): Promise<ProbeReport | null> {
  return new Promise((resolve) => {
    const finish = (value: ProbeReport | null): void => {
      clearTimeout(timer);
      onMessage.dispose();
      onClose.dispose();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const onMessage = panel.onMessage((message: WebviewMessage) => {
      if (message.type !== "probeResults") return;
      finish({ reel: message.reel, speech: message.speech, cspViolations: message.cspViolations });
    });
    const onClose = panel.onDispose(() => finish(null));
  });
}
/** Runs the workspace recorder with a synthetic Stop; resolves with an outcome text. */
function runSyntheticStop(scriptPath: string, folder: string): Promise<string> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (text: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(text);
    };
    const child = spawn("node", [scriptPath, "Stop"], { cwd: folder, stdio: ["pipe", "ignore", "ignore"], windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      done(`timed out after ${STOP_PROCESS_TIMEOUT_MS} ms`);
    }, STOP_PROCESS_TIMEOUT_MS);
    child.on("error", (error) => done(`failed to start node: ${error.message}`));
    child.on("exit", (code) => done(`ran, exit code ${code ?? "none"}`));
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify({ session_id: SPIKE_CHECK_SESSION, hook_event_name: "Stop" }));
  });
}
async function waitForSyntheticSample(state: vscode.Memento, since: number): Promise<boolean> {
  const deadline = Date.now() + SAMPLE_WAIT_MS;
  for (;;) {
    const found = readSamples(state.get(LATENCY_KEY)).some((s) => s.synthetic && s.stoppedAt >= since);
    if (found || Date.now() >= deadline) return found;
    await delay(100);
  }
}
function installRecord(target: InstallTarget, state: vscode.Memento, scope: HookScope): InstallRecord | null {
  if (!isInstalled(target)) return null;
  const stored = state.get(INSTALL_STATE_KEYS[scope]) as Partial<InstallRecord> | undefined;
  if (typeof stored?.installedAt !== "number" || typeof stored.activationId !== "string") return null;
  return { installedAt: stored.installedAt, activationId: stored.activationId };
}
async function syntheticStop(sc: SpikeCheckContext, folder: string | undefined, panelReady: boolean): Promise<string> {
  if (folder === undefined) return "not run (no folder open)";
  const scriptPath = workspaceTarget(folder).scriptPath;
  if (!existsSync(scriptPath)) return "not run (workspace recorder not installed)";
  const since = Date.now();
  const outcome = await runSyntheticStop(scriptPath, folder);
  if (!panelReady) return `${outcome}; panel not ready, so no latency sample`;
  const sampled = await waitForSyntheticSample(sc.context.workspaceState, since);
  return `${outcome}; ${sampled ? "latency sample recorded" : `no latency sample within ${SAMPLE_WAIT_MS} ms`}`;
}
export async function runSpikeChecks(sc: SpikeCheckContext): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const panel = sc.showPanel();
  const ready = await panel.waitForReady(READY_TIMEOUT_MS);
  let probe: ProbeReport | null = null;
  if (ready) {
    const pending = waitForProbe(panel, PROBE_TIMEOUT_MS);
    await panel.post({ type: "runProbes" });
    probe = await pending;
  }
  const stopOutcome = await syntheticStop(sc, folder, ready);
  const { workspaceState, globalState } = sc.context;
  const evidence: SpikeEvidence = {
    activationId: sc.activationId,
    platform: process.platform,
    installs: {
      workspace: folder === undefined ? null : installRecord(workspaceTarget(folder), workspaceState, "workspace"),
      global: installRecord(globalTarget(sc.homeDir), globalState, "global"),
    },
    episodes: folder === undefined ? EMPTY_EVIDENCE : collectEpisodeEvidence(folder),
    probe,
    latency: readSamples(workspaceState.get(LATENCY_KEY)),
    syntheticStop: stopOutcome,
  };
  const answers = evaluateSpike(evidence);
  const meta = { appName: vscode.env.appName, version: vscode.version, platform: process.platform, timestamp: new Date().toISOString() };
  const markdown = formatSpikeMarkdown(answers, meta);
  let savedTo = "";
  if (folder !== undefined) {
    try {
      const dir = ensureEpisodesDir(folder);
      writeFileSync(join(dir, "spike-results.json"), `${JSON.stringify({ meta, answers, evidence }, null, 2)}\n`, "utf8");
      writeFileSync(join(dir, "spike-results.md"), markdown, "utf8");
      savedTo = ` Saved to ${join(dir, "spike-results.md")}.`;
    } catch (error) {
      savedTo = ` Could not save the results: ${error instanceof Error ? error.message : String(error)}.`;
    }
  }
  const output = sc.output();
  output.appendLine(markdown);
  output.show(true);
  await panel.post({ type: "spikeResults", answers });
  const summary = answers.map((a) => `Q${a.id} ${a.answer}`).join(", ");
  void vscode.window.showInformationMessage(`Kiro Shorts spike checks: ${summary}.${savedTo}`);
}
