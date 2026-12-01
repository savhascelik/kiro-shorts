// The static showcase page: plays the demo pack, short after short, with the
// neural audio and word-synced captions. It reads only its own files (the
// pack next to the page) and makes no other request. Recording mode (key R,
// or ?record) leaves only the short on black, for screen capture; a first
// key press or click starts playback, which also lets the browser play sound.
import { useCallback, useEffect, useRef, useState } from "react";
import { PERSONA_STYLES } from "@kiro-shorts/reel-player";
import { loadPack, type Fetcher } from "./load-pack";
import type { LoadedShort } from "./pack-types";
import { intentOf, KEY_HELP, loopRequested, recordingRequested, type ShowcaseIntent } from "./showcase-keys";
import { KiroSim, type SimPhase } from "./KiroSim";
import { ShortStage, type StageHandle } from "./ShortStage";
import "./showcase.css";

/** Where the extension is published. Links only; the page never fetches them. */
export const OPEN_VSX_URL = "https://open-vsx.org/extension/savhascelik/kiro-shorts";
export const SOURCE_URL = "https://github.com/savhascelik/kiro-shorts";
/** Pause between the end of a short and the start of the next one. */
export const ADVANCE_DELAY_MS = 1200;

export interface ShowcaseAppProps {
  fetcher?: Fetcher;
  /** Overrides `location` for the page options (tests). */
  location?: { search: string; hash: string };
}

type Loaded = { status: "loading" } | { status: "failed" } | { status: "ready"; shorts: LoadedShort[] };

export function ShowcaseApp({ fetcher, location: where = window.location }: ShowcaseAppProps) {
  const [pack, setPack] = useState<Loaded>({ status: "loading" });
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [recording, setRecording] = useState(() => recordingRequested(where.search, where.hash));
  const [phase, setPhase] = useState<SimPhase>("idle");
  const [badge, setBadge] = useState(false);
  const loop = loopRequested(where.search);
  const stage = useRef<StageHandle>(null);
  useEffect(() => {
    let active = true;
    loadPack(fetcher)
      .then((shorts) => active && setPack(shorts.length === 0 ? { status: "failed" } : { status: "ready", shorts }))
      .catch(() => active && setPack({ status: "failed" }));
    return () => {
      active = false;
    };
  }, [fetcher]);
  const shorts = pack.status === "ready" ? pack.shorts : [];
  const count = shorts.length;
  const go = useCallback(
    (to: number) => {
      if (count === 0) return;
      setIndex(((to % count) + count) % count);
      setStarted(true);
      setPhase("idle");
      setBadge(false);
    },
    [count],
  );
  /** Picks a story's prompt in the simulated IDE without playing it. */
  const select = useCallback((to: number) => {
    setIndex(to);
    setStarted(false);
    setPhase("idle");
    setBadge(false);
  }, []);
  const runInKiro = useCallback(() => {
    setStarted(false);
    setBadge(false);
    setPhase("running");
  }, []);
  const simDone = useCallback(() => {
    setPhase("done");
    setBadge(true);
    setStarted(true);
  }, []);
  const timer = useRef<number | null>(null);
  const handleEnded = useCallback(() => {
    timer.current = window.setTimeout(() => {
      if (index + 1 < count) go(index + 1);
      else if (loop) go(0);
    }, ADVANCE_DELAY_MS);
  }, [index, count, loop, go]);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [index],
  );
  const act = useCallback(
    (intent: ShowcaseIntent) => {
      if (intent === "toggle") {
        if (!started) setStarted(true);
        else stage.current?.toggle();
      } else if (intent === "next") go(index + 1);
      else if (intent === "previous") go(index - 1);
      else if (intent === "mute") {
        setMuted((value) => !value);
      } else if (intent === "record") setRecording((value) => !value);
      else if (intent === "fullscreen") {
        if (document.fullscreenElement === null) void document.documentElement.requestFullscreen?.();
        else void document.exitFullscreen?.();
      } else if (intent.jump < count) go(intent.jump);
    },
    [count, go, index, started],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const intent = intentOf(event.key);
      if (intent === null) return;
      event.preventDefault();
      act(intent);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);
  useEffect(() => {
    stage.current?.setMuted(muted);
  }, [muted]);
  const current = shorts[index];
  if (pack.status !== "ready" || current === undefined) {
    return (
      <main className="pack-page" data-testid="showcase-status">
        <p>{pack.status === "failed" ? "The demo pack could not be loaded. Serve this folder over HTTP, not from file://." : "Loading the demo pack"}</p>
      </main>
    );
  }
  const style = PERSONA_STYLES[current.record.storyboard.persona];
  return (
    <main className={recording ? "pack-page pack-recording" : "pack-page"} data-recording={recording}>
      {recording ? null : (
        <header className="pack-header">
          <div>
            <h1>Kiro Shorts</h1>
            <p>
              What did Kiro do while you were away? Pick a prompt and press Run in Kiro: the page replays what the extension records, then the short
              plays in the side panel. Or pick a short and just watch.
            </p>
          </div>
          <div className="pack-links">
            <a className="pack-install" href={OPEN_VSX_URL} target="_blank" rel="noopener noreferrer">
              Install from Open VSX
            </a>
            <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
          </div>
        </header>
      )}
      <section className="pack-main">
        {recording ? null : (
          <nav className="pack-list" aria-label="Shorts">
            {shorts.map((short, i) => {
              const persona = PERSONA_STYLES[short.record.storyboard.persona];
              return (
                <button key={short.storyId} type="button" aria-current={i === index} onClick={() => select(i)} style={{ borderLeftColor: persona.accent }}>
                  <span className="pack-list-title">{short.record.storyboard.title}</span>
                  <span className="pack-list-meta">
                    {persona.label}
                    {short.curated ? " · curated" : ""}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
        {recording ? null : <KiroSim short={current} phase={phase} onRun={runInKiro} onDone={simDone} />}
        <div className="pack-stage-frame">
          {recording ? null : (
            <div className="pack-panel-bar">
              <span>Kiro Shorts: Reels</span>
              {badge ? (
                <span className="pack-badge" data-testid="shorts-badge">
                  Shorts +1
                </span>
              ) : null}
            </div>
          )}
          <div className="pack-stage" data-testid="pack-stage" style={{ boxShadow: recording ? "none" : `0 0 60px ${style.glow}` }}>
            <ShortStage
              key={`${current.storyId}-${started}`}
              ref={stage}
              short={current}
              autoPlay={started}
              muted={muted}
              controls={!recording}
              onEnded={handleEnded}
              {...(fetcher === undefined ? {} : { fetcher })}
            />
            {started || phase === "running" ? null : (
              <button type="button" className="pack-start" data-testid="pack-start" onClick={() => setStarted(true)}>
                {recording ? "Press Space or click to play" : "Run the prompt in Kiro, or click to watch"}
                <span>sound on</span>
              </button>
            )}
          </div>
        </div>
      </section>
      {recording ? null : (
        <footer className="pack-footer">
          <ul>
            {KEY_HELP.map((help) => (
              <li key={help.keys}>
                <kbd>{help.keys}</kbd> {help.does}
              </li>
            ))}
          </ul>
          <p>
            {muted ? "Muted. " : ""}Everything on this page is a static file: no server, no tracking. Shorts marked curated were written from the real story
            data of this repository, not by the extension's own narrator. To make shorts of your own work,{" "}
            <a href={OPEN_VSX_URL} target="_blank" rel="noopener noreferrer">
              install Kiro Shorts from Open VSX
            </a>
            .
          </p>
        </footer>
      )}
    </main>
  );
}
