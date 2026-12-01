// One story of the feed: a top bar (history, title, the top file chip, the
// writing chip, Open channel and Settings) and a notice, the short in a player
// sized to the stage, the scrubber and the action rail. Without a short it
// shows a poster with "Make short" (for a story of this window). Only titles,
// counts and workspace-relative paths appear.
import { useMemo, useRef, useState, type RefObject } from "react";
import type { Persona } from "@kiro-shorts/core-parser";
import { PERSONA_STYLES, type PlayerRef } from "@kiro-shorts/reel-player";
import { AUTO_MODEL, TEMPLATE_MODEL, type Settings } from "../shared/settings";
import type { StoryCard } from "../shared/story";
import { PERSONA_IDS, type Short } from "../shared/storyboard";
import { ActionRail } from "./ActionRail";
import { Codicon } from "./Codicon";
import { ProgressBar } from "./ProgressBar";
import { useNeuralStory } from "./audio/neural-store";
import { buildStoryTimeline } from "./reel/story-timeline";
import { ShortPlayer } from "./ShortPlayer";
import {
  chipStyle,
  feedItemStyle,
  iconButtonStyle,
  monoStyle,
  mutedStyle,
  noticeStyle,
  posterStyle,
  primaryButtonStyle,
  COMPACT_PLAYER_HEIGHT,
  stageStyle,
  titleStyle,
  topBarStyle,
  topIconButtonStyle,
} from "./styles";
import { usePlayerSize } from "./use-player-size";
import { postToHost } from "./vscode-api";
/** The host's latest answer for a story's short. */
export interface ShortEntry {
  short: Short | null;
  writing: boolean;
}
export interface FeedItemProps {
  card: StoryCard;
  /** Undefined until the host answered `openStory`. */
  entry: ShortEntry | undefined;
  settings: Settings;
  /** Restricted Mode disables Narrate in Kiro chat. */
  restricted: boolean;
  /** The story is one of this window's (false for a channel short of another window); default true. */
  local?: boolean;
  /** The short is starred; default false. The rail's star posts `star`. */
  starred?: boolean;
  player: RefObject<PlayerRef | null>;
  muted: boolean;
  onMute: () => void;
  /** Toggles the history drawer; null hides the History button. */
  onHistory: (() => void) | null;
  /** The top bar's Open channel button; null hides it (inside the channel page). */
  onChannel: (() => void) | null;
  onSettings: () => void;
  /** The short played to its end. */
  onEnded: () => void;
}
/** The last two segments of a workspace-relative path. */
export function shortPath(path: string): string {
  return path.split("/").slice(-2).join("/");
}
function modelName(model: string): string {
  if (model === AUTO_MODEL) return "Kiro";
  return model === TEMPLATE_MODEL ? "the template narrator" : model;
}
function nextPersona(current: Persona): Persona {
  const index = PERSONA_IDS.indexOf(current);
  return PERSONA_IDS[(index + 1) % PERSONA_IDS.length] ?? current;
}
interface TopBarProps {
  card: StoryCard;
  writing: boolean;
  settings: Settings;
  onHistory: (() => void) | null;
  onChannel: (() => void) | null;
  onSettings: () => void;
}
function TopBar({ card, writing, settings, onHistory, onChannel, onSettings }: TopBarProps) {
  const top = card.files[0];
  const more = (card.totals?.files ?? card.files.length) - 1;
  return (
    <header style={topBarStyle}>
      {onHistory === null ? null : (
        <button type="button" style={iconButtonStyle} aria-label="History" title="History" onClick={onHistory}>
          <Codicon name="history" />
        </button>
      )}
      <span style={titleStyle} title={card.title} data-testid="story-title">
        {card.title}
      </span>
      {top === undefined ? null : (
        <span style={{ ...chipStyle, ...monoStyle }} title={top.path} data-testid="file-chip">
          {shortPath(top.path)} +{top.added} -{top.removed}
        </span>
      )}
      {more > 0 ? <span style={chipStyle}>+{more} files</span> : null}
      {writing ? (
        <span style={chipStyle} role="status">
          <Codicon name="sync" />
          Writing the short with {modelName(settings.model)}
        </span>
      ) : null}
      {onChannel === null ? null : (
        <button type="button" style={topIconButtonStyle} aria-label="Open channel" title="Open channel" onClick={onChannel}>
          <Codicon name="play-circle" />
        </button>
      )}
      <button type="button" style={topIconButtonStyle} aria-label="Settings" title="Settings" onClick={onSettings}>
        <Codicon name="gear" />
      </button>
    </header>
  );
}
export function FeedItem(props: FeedItemProps) {
  const { card, entry, settings, player, muted, onMute, onHistory } = props;
  const local = props.local ?? true;
  const starred = props.starred ?? false;
  const stage = useRef<HTMLDivElement>(null);
  const size = usePlayerSize(stage);
  const [persona, setPersona] = useState<Persona | null>(null);
  const short = entry?.short ?? null;
  const storyboard = useMemo(
    () => (short === null ? null : persona === null ? short.storyboard : { ...short.storyboard, persona }),
    [short, persona],
  );
  const neural = useNeuralStory(card.id, storyboard?.language ?? "en", storyboard?.persona ?? "crypt-keeper", storyboard !== null && settings.voice);
  const timeline = useMemo(
    () => (storyboard === null || short === null ? null : buildStoryTimeline(storyboard, short.scene !== null, neural?.beats ?? null)),
    [storyboard, short, neural],
  );
  const writing = card.short === "writing" || entry?.writing === true;
  const file = short?.file ?? null;
  const make = (): void => postToHost({ type: "makeShort", id: card.id });
  const makeLabel = card.narrator === "ai" ? "Rewrite short" : "Make short";
  return (
    <article style={feedItemStyle} aria-label={card.title}>
      <TopBar
        card={card}
        writing={writing}
        settings={settings}
        onHistory={onHistory}
        onChannel={props.onChannel}
        onSettings={props.onSettings}
      />
      {card.notice === null ? null : <div style={noticeStyle}>{card.notice}</div>}
      <div ref={stage} style={stageStyle}>
        {short !== null && storyboard !== null && timeline !== null ? (
          <ShortPlayer
            player={player}
            card={card}
            short={short}
            storyboard={storyboard}
            timeline={timeline}
            neural={neural}
            settings={settings}
            muted={muted}
            size={size}
            onEnded={props.onEnded}
          />
        ) : (
          <div style={posterStyle} data-testid="poster">
            <strong>{card.title}</strong>
            {entry === undefined ? (
              <span style={mutedStyle}>Loading the short…</span>
            ) : local ? (
              <button type="button" style={primaryButtonStyle} disabled={writing} onClick={make}>
                {writing ? "Writing the short…" : "Make short"}
              </button>
            ) : null}
          </div>
        )}
        <ActionRail
          player={player}
          playerKey={timeline}
          hasShort={timeline !== null}
          compact={size.height < COMPACT_PLAYER_HEIGHT}
          local={local}
          muted={muted}
          onMute={onMute}
          personaLabel={storyboard === null ? null : PERSONA_STYLES[storyboard.persona].label}
          onPersona={() => storyboard !== null && setPersona(nextPersona(storyboard.persona))}
          starred={starred}
          onStar={() => postToHost({ type: "star", id: card.id, on: !starred })}
          fileLabel={file === null ? null : shortPath(file.path)}
          onOpenFile={() => file !== null && postToHost({ type: "openFile", storyId: card.id, path: file.path, line: file.line })}
          makeLabel={makeLabel}
          writing={writing}
          onMake={make}
          restricted={props.restricted}
          onNarrateInChat={() => postToHost({ type: "narrateInChat", id: card.id })}
        />
      </div>
      {timeline === null ? null : <ProgressBar player={player} durationInFrames={timeline.durationInFrames} />}
    </article>
  );
}
