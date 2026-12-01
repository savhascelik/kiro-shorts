// One episode as a vertical reel: back button, prompt heading, the 9:16
// player sized to the side bar, the panel controls, and the changed files.
// Gutter line numbers and file rows ask the host to open that file and line.
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { CodeLineClickContext, Player, REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type PlayerRef } from "@kiro-shorts/reel-player";
import type { Episode } from "../shared/episode";
import type { EpisodeReel } from "../shared/episode-reel";
import { ChangedFiles, type ChangedFile } from "./ChangedFiles";
import { Codicon } from "./Codicon";
import { EpisodeComposition } from "./reel/EpisodeComposition";
import { buildEpisodeTimeline } from "./reel/episode-timeline";
import { useEpisodeCode } from "./reel/use-episode-code";
import { ReelControls } from "./ReelControls";
import { detailHeadingStyle, iconButtonStyle, linkButtonStyle, mutedStyle } from "./styles";
import { useEnglishVoice, useNarration, useVoicePreference } from "./use-narration";
import { stopSpeaking } from "./voice";
import { postToHost } from "./vscode-api";
/** Space kept for the heading, controls and the first file rows, in px. */
const CHROME_HEIGHT = 160;
const NO_SCENES: EpisodeReel["scenes"] = [];
export interface EpisodeDetailProps {
  episode: Episode;
  /** undefined while the host builds it; null when no diff could be read. */
  reel: EpisodeReel | null | undefined;
  folder: string | null;
  onBack: () => void;
}
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
/** Player width: the container width, capped so a 9:16 reel fits the viewport height. */
export function playerWidth(containerWidth: number, viewportHeight: number): number {
  return Math.max(0, Math.floor(Math.min(containerWidth, ((viewportHeight - CHROME_HEIGHT) * 9) / 16)));
}
function useContainerWidth(ref: RefObject<HTMLDivElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect !== undefined) setWidth(rect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const update = (): void => setHeight(window.innerHeight);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}
function changedFiles(episode: Episode, reel: EpisodeReel | null | undefined): ChangedFile[] {
  if (reel !== null && reel !== undefined && reel.files.length > 0) return reel.files;
  return episode.changes;
}
export function EpisodeDetail({ episode, reel, folder, onBack }: EpisodeDetailProps) {
  const player = useRef<PlayerRef>(null);
  const container = useRef<HTMLDivElement>(null);
  const width = playerWidth(useContainerWidth(container), useViewportHeight());
  const timeline = useMemo(() => buildEpisodeTimeline(episode, reel ?? null, folder), [episode, reel, folder]);
  const code = useEpisodeCode(reel?.scenes ?? NO_SCENES);
  const voice = useEnglishVoice();
  const [voiceOn, toggleVoice] = useVoicePreference();
  useNarration(player, timeline.entries, voice, voiceOn);
  const [autoPlay] = useState(() => !prefersReducedMotion());
  const openLine = useMemo(
    () => (path: string, line: number) => postToHost({ type: "openFile", episodeId: episode.id, path, line }),
    [episode.id],
  );
  const seek = (frame: number): void => {
    stopSpeaking();
    player.current?.seekTo(frame);
  };
  return (
    <section aria-label="Episode reel">
      <button type="button" style={{ ...iconButtonStyle, ...linkButtonStyle }} onClick={onBack}>
        <Codicon name="arrow-left" />
        Back
      </button>
      <h2 style={detailHeadingStyle} title={episode.prompt ?? undefined}>
        {episode.prompt ?? <em>(no prompt)</em>}
      </h2>
      <div ref={container} style={{ display: "flex", justifyContent: "center" }}>
        <CodeLineClickContext.Provider value={openLine}>
          <Player
            ref={player}
            component={EpisodeComposition}
            inputProps={{ timeline, code }}
            compositionWidth={REEL_WIDTH}
            compositionHeight={REEL_HEIGHT}
            fps={REEL_FPS}
            durationInFrames={timeline.durationInFrames}
            controls={false}
            clickToPlay={false}
            autoPlay={autoPlay}
            errorFallback={() => <p style={mutedStyle}>This reel could not be drawn.</p>}
            style={{ width, height: Math.round((width * 16) / 9) }}
          />
        </CodeLineClickContext.Provider>
      </div>
      <ReelControls
        player={player}
        fps={REEL_FPS}
        durationInFrames={timeline.durationInFrames}
        voiceAvailable={voice !== null}
        voiceOn={voiceOn}
        onVoiceToggle={toggleVoice}
        onSeek={seek}
      />
      {reel === undefined ? <p style={mutedStyle}>Reading the changes…</p> : null}
      {reel === null ? <p style={mutedStyle}>The code changes of this episode could not be read.</p> : null}
      <ChangedFiles episodeId={episode.id} files={changedFiles(episode, reel)} />
    </section>
  );
}
