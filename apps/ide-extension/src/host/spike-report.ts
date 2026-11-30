// Turns the spike evidence into yes / no / "not verified" answers for the five
// risks in docs/ide-extension-plan.md, and formats them as Markdown. Pure:
// every time and platform value comes in through the arguments.
import type { HookScope } from "../shared/episode";
import type { ReelProbeResult, SpeechProbeResult, SpikeAnswer } from "../shared/messages";
import type { LatencySample } from "./latency-log";
import type { EpisodeEvidence, ScopeEvidence } from "./spike-evidence";
export interface InstallRecord {
  installedAt: number;
  activationId: string;
}
export interface ProbeReport {
  reel: ReelProbeResult;
  speech: SpeechProbeResult;
  cspViolations: string[];
}
export interface SpikeEvidence {
  /** Id of the running activation (extension.ts `activationId`). */
  activationId: string;
  platform: string;
  /** Present only when our hook file exists and its install state was recorded. */
  installs: Record<HookScope, InstallRecord | null>;
  episodes: EpisodeEvidence;
  /** null when the webview sent no probe report in time. */
  probe: ProbeReport | null;
  latency: readonly LatencySample[];
  /** What happened to the synthetic Stop run by the spike check. */
  syntheticStop: string;
}
export interface SpikeMeta {
  appName: string;
  version: string;
  platform: string;
  timestamp: string;
}
export const LATENCY_THRESHOLD_MS = 1000;
export const SPIKE_QUESTIONS: Record<SpikeAnswer["id"], string> = {
  1: "The extension writes .kiro/hooks/*.json and a recorder script into the workspace, and Kiro picks the hook up without a restart.",
  2: "Kiro IDE loads global hooks from ~/.kiro/hooks/.",
  3: "A webview panel renders the reel stack (React 19, @remotion/player, Shiki magic-move) under the webview CSP.",
  4: "speechSynthesis inside the webview has local voices on Windows.",
  5: "A file watcher on .kiro/episodes/ reaches the webview within a second of Stop.",
};
const iso = (ms: number): string => new Date(ms).toISOString();
function answer(id: SpikeAnswer["id"], value: SpikeAnswer["answer"], detail: string, howChecked: string): SpikeAnswer {
  return { id, question: SPIKE_QUESTIONS[id], answer: value, detail, howChecked };
}
function after(scope: ScopeEvidence, at: number): boolean {
  return scope.lastAt !== null && scope.lastAt > at;
}
function describeScope(name: string, scope: ScopeEvidence): string {
  if (scope.count === 0) return `no real ${name} hook events`;
  const triggers = scope.triggers.join(", ");
  return `${scope.count} real ${name} records (${triggers}), last at ${iso(scope.lastAt ?? 0)}`;
}
function q1(e: SpikeEvidence): SpikeAnswer {
  const how =
    "Workspace install state (time, activation id) compared with real workspace-scope episodes and events in .kiro/episodes/.";
  const install = e.installs.workspace;
  if (install === null) {
    return answer(1, "not verified", "Workspace recording is not set up. Run 'Kiro Shorts: Set Up Episode Recording' and pick Workspace.", how);
  }
  if (!after(e.episodes.workspace, install.installedAt)) {
    const seen = describeScope("workspace", e.episodes.workspace);
    return answer(1, "not verified", `Installed at ${iso(install.installedAt)}; no real workspace hook event after that (${seen}). Send Kiro one prompt, then re-run the checks.`, how);
  }
  const restart =
    install.activationId === e.activationId
      ? "Kiro ran the new hook without a restart (same extension activation as the install)."
      : "A window reload happened since install; re-run on a fresh install to prove 'without a restart'.";
  return answer(1, "yes", `Installed at ${iso(install.installedAt)}; ${describeScope("workspace", e.episodes.workspace)}. ${restart}`, how);
}
function q2(e: SpikeEvidence): SpikeAnswer {
  const how = "Global install state compared with global-scope (--scope global) and workspace-scope records after it.";
  const install = e.installs.global;
  if (install === null) {
    return answer(2, "not verified", "Global recording is not set up. Run 'Kiro Shorts: Set Up Episode Recording' and pick Global.", how);
  }
  const since = `Global hooks installed at ${iso(install.installedAt)}`;
  if (after(e.episodes.global, install.installedAt)) {
    return answer(2, "yes", `${since}; ${describeScope("global", e.episodes.global)}.`, how);
  }
  if (after(e.episodes.workspace, install.installedAt)) {
    return answer(2, "no", `${since}; workspace hooks fired after that (${describeScope("workspace", e.episodes.workspace)}) but no global hook event arrived.`, how);
  }
  return answer(2, "not verified", `${since}; no hook event of either scope after that. Send Kiro one prompt, then re-run the checks.`, how);
}
function q3(e: SpikeEvidence): SpikeAnswer {
  const how = "Webview probe: Shiki core highlighter with the JavaScript regex engine, <Player> frame updates, securitypolicyviolation events.";
  if (e.probe === null) return answer(3, "not verified", "The webview sent no probe report within 15 s.", how);
  const { reel, cspViolations } = e.probe;
  const state = `highlighterReady ${reel.highlighterReady}, playerMounted ${reel.playerMounted}, framesAdvanced ${reel.framesAdvanced}`;
  const violations = cspViolations.length > 0 ? `; CSP violations: ${cspViolations.join("; ")}` : "; no CSP violations";
  if (reel.error !== null) return answer(3, "no", `Error: ${reel.error}; ${state}${violations}.`, how);
  if (cspViolations.length > 0) return answer(3, "no", `${state}${violations}.`, how);
  if (reel.highlighterReady && reel.playerMounted && reel.framesAdvanced > 0) {
    return answer(3, "yes", `${state}${violations}.`, how);
  }
  return answer(3, "no", `The probe ran but the reel stack did not render: ${state}${violations}.`, how);
}
function q4(e: SpikeEvidence): SpikeAnswer {
  const how = "Webview speechSynthesis.getVoices() (waiting up to 3 s for voiceschanged), counting localService voices.";
  const speech = e.probe?.speech;
  const numbers =
    speech === undefined
      ? "no probe report"
      : `available ${speech.available}, ${speech.localVoiceCount} local of ${speech.voiceCount} voices` +
        (speech.localVoiceNames.length > 0 ? ` (${speech.localVoiceNames.join(", ")})` : "");
  if (e.platform !== "win32") return answer(4, "not verified", `Not verified (ran on ${e.platform}): ${numbers}.`, how);
  if (speech === undefined) return answer(4, "not verified", "The webview sent no probe report within 15 s.", how);
  if (!speech.available) return answer(4, "no", "speechSynthesis is missing in the webview.", how);
  return answer(4, speech.localVoiceCount > 0 ? "yes" : "no", `On win32: ${numbers}.`, how);
}
function listSamples(samples: readonly LatencySample[]): string {
  return samples.map((s) => `${s.stopToWebviewMs} ms via ${s.via}`).join(", ");
}
function q5(e: SpikeEvidence): SpikeAnswer {
  const how = `Latency samples (webview ack time minus the Stop recorder's start time), threshold ${LATENCY_THRESHOLD_MS} ms.`;
  const real = e.latency.filter((sample) => !sample.synthetic);
  const synthetic = e.latency.filter((sample) => sample.synthetic);
  if (real.length > 0) {
    const worst = Math.max(...real.map((sample) => sample.stopToWebviewMs));
    const value = worst <= LATENCY_THRESHOLD_MS ? "yes" : "no";
    return answer(5, value, `Worst of ${real.length} real samples: ${worst} ms (${listSamples(real)}).`, how);
  }
  if (synthetic.length > 0) {
    return answer(5, "not verified", `Not verified, pending a real Kiro Stop. Synthetic samples: ${listSamples(synthetic)}. Synthetic Stop: ${e.syntheticStop}.`, how);
  }
  return answer(5, "not verified", `No latency sample yet. Synthetic Stop: ${e.syntheticStop}.`, how);
}
/** The five answers, in question order. */
export function evaluateSpike(evidence: SpikeEvidence): SpikeAnswer[] {
  return [q1(evidence), q2(evidence), q3(evidence), q4(evidence), q5(evidence)];
}
function cell(text: string): string {
  return text.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}
/** A Markdown summary table plus one section per answer. */
export function formatSpikeMarkdown(answers: readonly SpikeAnswer[], meta: SpikeMeta): string {
  const lines = [
    "# Kiro Shorts spike results",
    "",
    `- Host: ${meta.appName} (VS Code API ${meta.version})`,
    `- Platform: ${meta.platform}`,
    `- Run at: ${meta.timestamp}`,
    "",
    "| # | Question | Answer |",
    "| --- | --- | --- |",
    ...answers.map((a) => `| ${a.id} | ${cell(a.question)} | ${a.answer} |`),
  ];
  for (const a of answers) {
    lines.push("", `## ${a.id}. ${a.question}`, "", `Answer: **${a.answer}**`, "", a.detail, "", `How checked: ${a.howChecked}`);
  }
  return `${lines.join("\n")}\n`;
}
