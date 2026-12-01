// One short in the channel grid: a still of its story composition, the
// title and badges (watched or new, AI or template, language, duration, and
// the folder name under All windows). Its play button plays it; Star and
// Delete sit next to the badges (no nested buttons).
import { useMemo } from "react";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, Thumbnail } from "@kiro-shorts/reel-player";
import type { ChannelEntry } from "../../shared/channel";
import { Codicon } from "../Codicon";
import { StoryComposition, type StoryInputProps } from "../reel/StoryComposition";
import { buildStoryTimeline } from "../reel/story-timeline";
import { iconButtonStyle, mutedStyle } from "../styles";
import { badgeRowStyle, badgeStyle, cardActionsStyle, cardPlayStyle, cardStyle, cardTitleStyle, thumbnailStyle } from "./channel-styles";
/** The frame a thumbnail shows: the animated hook shot, after its title and narrator are in. */
export const THUMBNAIL_FRAME = 45;
/** `frames` at REEL_FPS as m:ss. */
export function formatDuration(frames: number): string {
  const seconds = Math.max(0, Math.round(frames / REEL_FPS));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
function Badge({ icon, text }: { icon: string; text: string }) {
  return (
    <span style={badgeStyle}>
      <Codicon name={icon} size={12} />
      {text}
    </span>
  );
}
export interface ChannelCardProps {
  entry: ChannelEntry;
  /** Show the folder name (All windows). */
  showFolder: boolean;
  starred: boolean;
  onPlay: () => void;
  onStar: () => void;
  onDelete: () => void;
}
function CardAction({ icon, label, pressed, onClick }: { icon: string; label: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button type="button" style={iconButtonStyle} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Codicon name={icon} />
    </button>
  );
}
export function ChannelCard({ entry, showFolder, starred, onPlay, onStar, onDelete }: ChannelCardProps) {
  const { card, storyboard, script, hasScene } = entry;
  const timeline = useMemo(() => buildStoryTimeline(storyboard, hasScene), [storyboard, hasScene]);
  const inputProps = useMemo<StoryInputProps>(
    () => ({ timeline, storyboard, card, script, scene: null, code: null }),
    [timeline, storyboard, card, script],
  );
  const ai = storyboard.source === "ai";
  return (
    <div style={cardStyle} data-testid="channel-card">
      <button type="button" style={cardPlayStyle} onClick={onPlay} aria-label={`Play ${card.title}`}>
        <Thumbnail
          component={StoryComposition}
          inputProps={inputProps}
          compositionWidth={REEL_WIDTH}
          compositionHeight={REEL_HEIGHT}
          fps={REEL_FPS}
          durationInFrames={Math.max(1, timeline.durationInFrames)}
          frameToDisplay={THUMBNAIL_FRAME}
          errorFallback={() => <span style={mutedStyle}>No preview</span>}
          style={thumbnailStyle}
        />
        <span style={cardTitleStyle} title={card.title} data-testid="channel-title">
          {card.title}
        </span>
      </button>
      <span style={badgeRowStyle} data-testid="badges">
        <Badge icon={entry.watched ? "eye" : "circle-filled"} text={entry.watched ? "Watched" : "New"} />
        <Badge icon={ai ? "sparkle" : "note"} text={ai ? "AI" : "Template"} />
        <Badge icon="globe" text={storyboard.language.toUpperCase()} />
        <Badge icon="clock" text={formatDuration(timeline.durationInFrames)} />
        {showFolder && entry.folder !== "" ? <Badge icon="folder" text={entry.folder} /> : null}
      </span>
      <span style={cardActionsStyle}>
        <CardAction
          icon={starred ? "star-full" : "star-empty"}
          label={starred ? `Unstar ${card.title}` : `Star ${card.title}`}
          pressed={starred}
          onClick={onStar}
        />
        <CardAction icon="trash" label={`Delete ${card.title}`} onClick={onDelete} />
      </span>
    </div>
  );
}
