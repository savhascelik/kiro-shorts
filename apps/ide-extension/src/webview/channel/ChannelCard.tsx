// One short in the channel grid: a still of its story composition, the
// title and badges (watched or new, AI or template, language, duration, and
// the folder name under All windows). A click plays it.
import { useMemo } from "react";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, Thumbnail } from "@kiro-shorts/reel-player";
import type { ChannelEntry } from "../../shared/channel";
import { Codicon } from "../Codicon";
import { StoryComposition, type StoryInputProps } from "../reel/StoryComposition";
import { buildStoryTimeline } from "../reel/story-timeline";
import { mutedStyle } from "../styles";
import { badgeRowStyle, badgeStyle, cardStyle, cardTitleStyle, thumbnailStyle } from "./channel-styles";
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
  onPlay: () => void;
}
export function ChannelCard({ entry, showFolder, onPlay }: ChannelCardProps) {
  const { card, storyboard, script, hasScene } = entry;
  const timeline = useMemo(() => buildStoryTimeline(storyboard, hasScene), [storyboard, hasScene]);
  const inputProps = useMemo<StoryInputProps>(
    () => ({ timeline, storyboard, card, script, scene: null, code: null }),
    [timeline, storyboard, card, script],
  );
  const ai = storyboard.source === "ai";
  return (
    <button type="button" style={cardStyle} onClick={onPlay} aria-label={`Play ${card.title}`} data-testid="channel-card">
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
      <span style={badgeRowStyle} data-testid="badges">
        <Badge icon={entry.watched ? "eye" : "circle-filled"} text={entry.watched ? "Watched" : "New"} />
        <Badge icon={ai ? "sparkle" : "note"} text={ai ? "AI" : "Template"} />
        <Badge icon="globe" text={storyboard.language.toUpperCase()} />
        <Badge icon="clock" text={formatDuration(timeline.durationInFrames)} />
        {showFolder && entry.folder !== "" ? <Badge icon="folder" text={entry.folder} /> : null}
      </span>
    </button>
  );
}
