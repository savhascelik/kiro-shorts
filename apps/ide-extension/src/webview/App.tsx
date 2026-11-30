// Root of the Kiro Shorts panel. Posts `ready` once mounted; answers
// `runProbes` with the reel-stack, speech and CSP probe results; shows the
// episode list and, when the host sends them, the spike results.
import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { ReelProbeResult, SpeechProbeResult, SpikeAnswer } from "../shared/messages";
import { cspViolations } from "./csp-probe";
import { EpisodeList } from "./EpisodeList";
import { ReelStackProbe } from "./ReelStackProbe";
import { SpikeResultsTable } from "./SpikeResultsTable";
import { runSpeechProbe, speakTestSentence } from "./speech-probe";
import { onHostMessage, postToHost } from "./vscode-api";
interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}
function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const ROOT_STYLE: CSSProperties = {
  fontFamily: "var(--vscode-font-family, sans-serif)",
  color: "var(--vscode-foreground, #ccc)",
  padding: 12,
};
const MUTED_STYLE: CSSProperties = { opacity: 0.75, fontSize: 12 };
function reelStatus(result: ReelProbeResult | null): string {
  if (result === null) return "Reel stack: probing…";
  if (result.error !== null) return `Reel stack: error (${result.error})`;
  return `Reel stack: highlighter ${result.highlighterReady ? "ready" : "not ready"}, player ${
    result.playerMounted ? "mounted" : "not mounted"
  }, ${result.framesAdvanced} frames advanced`;
}
function speechStatus(result: SpeechProbeResult | null): string {
  if (result === null) return "Local voices: not probed yet";
  if (!result.available) return "Local voices: speechSynthesis is not available";
  const names = result.localVoiceNames.length > 0 ? ` (${result.localVoiceNames.join(", ")})` : "";
  return `Local voices: ${result.localVoiceCount} of ${result.voiceCount}${names}`;
}
export function App() {
  const [reel] = useState(() => deferred<ReelProbeResult>());
  const [reelResult, setReelResult] = useState<ReelProbeResult | null>(null);
  const [speech, setSpeech] = useState<SpeechProbeResult | null>(null);
  const [answers, setAnswers] = useState<SpikeAnswer[] | null>(null);
  const [spoke, setSpoke] = useState<string | null>(null);
  const onReelResult = useCallback(
    (result: ReelProbeResult) => {
      setReelResult(result);
      reel.resolve(result);
    },
    [reel],
  );
  useEffect(() => {
    const unsubscribe = onHostMessage((message) => {
      if (message.type === "spikeResults") setAnswers(message.answers);
      if (message.type !== "runProbes") return;
      void Promise.all([reel.promise, runSpeechProbe()]).then(([reelProbe, speechProbe]) => {
        setSpeech(speechProbe);
        postToHost({ type: "probeResults", reel: reelProbe, speech: speechProbe, cspViolations: cspViolations() });
      });
    });
    postToHost({ type: "ready" });
    return unsubscribe;
  }, [reel]);
  const speak = (): void => {
    setSpoke(speakTestSentence() ? "Speaking with the first local voice." : "No local voice found.");
  };
  return (
    <main style={ROOT_STYLE}>
      <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Kiro Shorts</h1>
      <ReelStackProbe onResult={onReelResult} />
      <p style={MUTED_STYLE}>{reelStatus(reelResult)}</p>
      <p style={MUTED_STYLE}>{speechStatus(speech)}</p>
      <button type="button" onClick={speak}>
        Speak a test sentence
      </button>
      {spoke === null ? null : <span style={{ ...MUTED_STYLE, marginLeft: 8 }}>{spoke}</span>}
      <EpisodeList />
      {answers === null ? null : <SpikeResultsTable answers={answers} />}
    </main>
  );
}
