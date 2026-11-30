/**
 * Studio_Shell header (Requirements 2.1, 2.6, 10.10, 11.2, 11.3): the product
 * name, the Feed_Source label with `manifest.source`, the reel count, a
 * `Narrated` badge for narrated feeds, and the Exclusion_Summary. The
 * Exclusion_Summary shows the count only, never an excluded path or reason.
 */
import { exclusionSummaryMessage } from "../feed/messages";
import type { CurrentFeed, FeedSource } from "../feed/types";

/** Display labels of the Feed_Sources. */
export const FEED_SOURCE_LABELS: Readonly<Record<FeedSource, string>> = Object.freeze({
  showcase: "Showcase",
  self: "This repository",
  demo: "Demo",
  github: "GitHub",
  "git-log-file": "git log file",
  "storyboard-file": "Storyboard file",
});

export interface StudioHeaderProps {
  feed: CurrentFeed;
}

export function StudioHeader({ feed }: StudioHeaderProps) {
  const { manifest, source, exclusions } = feed;
  return (
    <header className="studio-header">
      <h1 className="studio-title">kiro-shorts studio</h1>
      <p className="studio-meta">
        <span>{FEED_SOURCE_LABELS[source]}</span>
        {manifest.mode === "narrated" ? <span className="badge">Narrated</span> : null}
        <span>{manifest.source}</span>
        <span>{`${manifest.reels.length} reels`}</span>
      </p>
      {exclusions.length > 0 ? (
        <p className="exclusions">{exclusionSummaryMessage(exclusions.length)}</p>
      ) : null}
    </header>
  );
}
