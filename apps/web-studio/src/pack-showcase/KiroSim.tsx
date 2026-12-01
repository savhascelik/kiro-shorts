// The left side of the showcase: a small stand-in for Kiro IDE. It shows the
// chosen story's prompt with "Run in Kiro"; running streams the hook events
// of sim-script.ts for a few seconds, then reports done so the short starts
// in the side panel. "Skip" starts the short at once.
import { useEffect, useRef, useState } from "react";
import type { LoadedShort } from "./pack-types";
import { buildSimulation, SIM_TOTAL_MS, type SimEvent } from "./sim-script";
import { promptOf } from "./sim-prompts";

export type SimPhase = "idle" | "running" | "done";

export interface KiroSimProps {
  short: LoadedShort;
  phase: SimPhase;
  onRun: () => void;
  onDone: () => void;
}

const TICK_MS = 100;

/** The events visible `elapsed` ms into a run. */
export function visibleEvents(events: readonly SimEvent[], elapsed: number): SimEvent[] {
  return events.filter((event) => event.atMs <= elapsed);
}

export function KiroSim({ short, phase, onRun, onDone }: KiroSimProps) {
  const events = buildSimulation(short);
  const [elapsed, setElapsed] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (phase !== "running") {
      setElapsed(phase === "done" ? SIM_TOTAL_MS : 0);
      return;
    }
    const startedAt = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      const now = Date.now() - startedAt;
      setElapsed(now);
      if (now >= SIM_TOTAL_MS) {
        window.clearInterval(timer);
        done.current();
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [phase, short.storyId]);
  const shown = phase === "idle" ? [] : visibleEvents(events, elapsed);
  return (
    <section className="sim" aria-label="Kiro IDE simulation" data-testid="kiro-sim" data-phase={phase}>
      <div className="sim-bar">Kiro IDE · chat</div>
      <p className="sim-prompt-label">Your prompt (paraphrased from the real session)</p>
      <p className="sim-prompt" data-testid="sim-prompt">
        {promptOf(short.storyId, short.record.storyboard.title)}
      </p>
      <div className="sim-actions">
        <button type="button" className="sim-run" data-testid="sim-run" onClick={onRun} disabled={phase === "running"}>
          {phase === "running" ? "Kiro is working…" : "Run in Kiro"}
        </button>
        {phase === "running" ? (
          <button type="button" className="sim-skip" data-testid="sim-skip" onClick={onDone}>
            Skip to the short
          </button>
        ) : null}
      </div>
      <ol className="sim-log" data-testid="sim-log" aria-live="polite">
        {shown.map((event) => (
          <li key={`${event.atMs}-${event.label}`} data-kind={event.kind}>
            <span className="sim-log-label">{event.label}</span>
            <span className="sim-log-text">{event.text}</span>
          </li>
        ))}
      </ol>
      <p className="sim-note">
        A replay of what the extension records: the hook events, the tools, the git tree diff, then the story and its short. Simulated from the
        story's real data, sped up.
      </p>
    </section>
  );
}
