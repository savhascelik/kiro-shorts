/**
 * Reel_Card (Requirements 6.1, 6.7, 6.8, 8.4, 8.6, 8.7, 12.3): one 9:16 card in
 * the Feed_View. Its accessible name is `<Kind_Label>: <title>`, and the
 * Active_Reel's card carries `aria-current="true"`.
 *
 * States:
 * - not active: the static `ReelPoster` (Requirement 6.1);
 * - active, highlighter `loading`: `Preparing code…` (Requirement 8.6);
 * - active otherwise: `ReelPlayer` inside a `ReelErrorBoundary` (Requirement 6.8).
 *   A `failed` highlighter passes `null` to `prepareReelCode`, which yields
 *   plain code (Requirement 8.7).
 *
 * The card never calls `useHighlighter`; App loads it once and passes the state
 * down (DD4). The Reel is already redacted by core-parser (Requirement 11.1).
 */
import { useMemo } from "react";
import type { Ref } from "react";
import type { Reel } from "@kiro-shorts/core-parser";
import type { HighlighterCore } from "shiki/core";
import { KIND_LABELS } from "../feed/kind-labels";
import { reelHasAudio } from "../feed/load-showcase";
import { PREPARING_CODE_MESSAGE } from "../feed/messages";
import { prepareReelCode } from "../reels/prepare-code";
import type { HighlighterState } from "../reels/use-highlighter";
import { MuteButton } from "./MuteButton";
import { ReelErrorBoundary } from "./ReelErrorBoundary";
import { ReelPlayer } from "./ReelPlayer";
import type { ReelPlayerHandle } from "./ReelPlayer";
import { ReelPoster } from "./ReelPoster";

export interface ReelCardProps {
  /** The Reel, redacted by core-parser. */
  reel: Reel;
  /** True for the Active_Reel's card. */
  active: boolean;
  /** Highlighter load state from App's single `useHighlighter()` call. */
  highlighter: HighlighterState;
  /** Position in the visible feed; exposed as `data-reel-index` for the Feed_View. */
  index?: number;
  /** Handle of the Active_Reel's Player, used by the Feed_View's `toggle` intent. */
  playerRef?: Ref<ReelPlayerHandle>;
  /** Overrides the system reduced-motion preference when set. */
  reducedMotion?: boolean;
  /** Narration sound state, shared by every card (defaults to muted). */
  muted?: boolean;
  /** Toggles `muted`; the Mute_Button shows only when this is set and the Reel has audio. */
  onToggleMute?: () => void;
}

/** Accessible name of a Reel_Card: `<Kind_Label>: <title>` (Requirement 12.3). */
export function reelCardLabel(reel: Reel): string {
  return `${KIND_LABELS[reel.kind]}: ${reel.title}`;
}

interface ActiveReelProps {
  reel: Reel;
  /** The ready Highlighter, or `null` when it failed (plain code). */
  highlighter: HighlighterCore | null;
  playerRef?: Ref<ReelPlayerHandle>;
  reducedMotion?: boolean;
  muted: boolean;
}

/**
 * Tokenizes the Reel once, then mounts the Player (Requirement 8.4). It sits
 * inside the error boundary, so a throw while preparing code also shows the
 * render error message instead of breaking the Feed_View.
 */
function ActiveReel({ reel, highlighter, playerRef, reducedMotion, muted }: ActiveReelProps) {
  // Keyed on the Reel (and so its id) and the Highlighter: runs once per Reel,
  // never per frame. Using the object, not only `reel.id`, avoids stale code if
  // a newly loaded feed reuses an id.
  const code = useMemo(() => prepareReelCode(reel, highlighter), [reel, highlighter]);
  const playerProps = reducedMotion === undefined ? {} : { reducedMotion };
  return <ReelPlayer reel={reel} code={code} ref={playerRef} muted={muted} {...playerProps} />;
}

export function ReelCard({
  reel,
  active,
  highlighter,
  index,
  playerRef,
  reducedMotion,
  muted = true,
  onToggleMute,
}: ReelCardProps) {
  let body;
  let showMute = false;
  if (!active) {
    body = <ReelPoster reel={reel} />;
  } else if (highlighter.status === "loading") {
    body = (
      <p className="reel-card__status" role="status">
        {PREPARING_CODE_MESSAGE}
      </p>
    );
  } else {
    const ready = highlighter.status === "ready" ? (highlighter.highlighter ?? null) : null;
    showMute = onToggleMute !== undefined && reelHasAudio(reel);
    body = (
      <ReelErrorBoundary>
        <ActiveReel
          reel={reel}
          highlighter={ready}
          muted={muted}
          {...(playerRef === undefined ? {} : { playerRef })}
          {...(reducedMotion === undefined ? {} : { reducedMotion })}
        />
      </ReelErrorBoundary>
    );
  }

  return (
    <article
      className="reel-card"
      aria-label={reelCardLabel(reel)}
      aria-current={active ? "true" : undefined}
      data-reel-index={index}
    >
      {body}
      {showMute && onToggleMute !== undefined ? (
        <MuteButton muted={muted} onToggle={onToggleMute} />
      ) : null}
    </article>
  );
}
