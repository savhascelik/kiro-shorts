/**
 * Showcase_Feed: this repository's own history, narrated by the
 * `reel-director` agent and voiced by `@kiro-shorts/narrator-voice`
 * (narrator-voice Requirement 8).
 *
 * `src/showcase/narrated-feed.json` is bundled as text through
 * `import.meta.glob`, so a checkout without it still builds; the glob is then
 * empty and the Studio falls back to the Self_Feed, then the Demo_Feed. The
 * text is validated with `parseReelFeedJson` like any Storyboard_JSON. Its
 * voice clips are static files served from the same origin. Zero network
 * requests at load.
 */
import { parseReelFeedJson } from "@kiro-shorts/core-parser";
import type { Reel } from "@kiro-shorts/core-parser";
import type { CurrentFeed } from "./types";

/** Same-origin folder URL of the showcase voice clips (`public/showcase/audio/`). */
export const SHOWCASE_AUDIO_BASE = `${import.meta.env.BASE_URL}showcase/audio/`;

const SHOWCASE_TEXT: Readonly<Record<string, string>> = import.meta.glob<string>(
  "../showcase/narrated-feed.json",
  { query: "?raw", import: "default", eager: true },
);

/** The Showcase_Feed for `text`, or `undefined` when it is absent or unusable. */
export function buildShowcaseFeed(text: string | undefined): CurrentFeed | undefined {
  if (text === undefined) {
    return undefined;
  }
  const parsed = parseReelFeedJson(text);
  if (!parsed.ok || parsed.manifest.reels.length === 0) {
    return undefined;
  }
  return {
    manifest: parsed.manifest,
    source: "showcase",
    exclusions: [],
    issueCount: 0,
    skippedCount: 0,
  };
}

/** True when the Reel has at least one Scene with a voice clip. */
export function reelHasAudio(reel: Reel): boolean {
  return reel.scenes.some((scene) => scene.audioSrc !== undefined);
}

/** The bundled Showcase_Feed, built once at module load. */
export const SHOWCASE_FEED: CurrentFeed | undefined = buildShowcaseFeed(
  Object.values(SHOWCASE_TEXT)[0],
);
