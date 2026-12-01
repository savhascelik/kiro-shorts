// Prepares the code scenes of an episode reel for playback, once per scene
// list: one memoized highlighter (created without grammars), the grammars of
// the scenes' languages loaded on demand, then `prepareReelCode`. Any failure
// gives plain code. Runs outside the per-frame render path.
import { useEffect, useState } from "react";
import type { Reel, Scene } from "@kiro-shorts/core-parser";
import {
  createReelHighlighter,
  ensureGrammars,
  prepareReelCode,
  type HighlighterCore,
  type PreparedCode,
} from "@kiro-shorts/reel-player";
let highlighter: Promise<HighlighterCore> | undefined;
function episodeHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createReelHighlighter([]);
  return highlighter;
}
function pseudoReel(scenes: readonly Scene[]): Reel {
  const durationInFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
  return { id: "episode", kind: "commit-magic-move", title: "", durationInFrames, scenes: [...scenes] };
}
/** Highlighted code by scene index, or plain code when highlighting fails. */
export async function prepareEpisodeCode(scenes: readonly Scene[]): Promise<PreparedCode> {
  const reel = pseudoReel(scenes);
  try {
    const ready = await episodeHighlighter();
    await ensureGrammars(
      ready,
      scenes.map((scene) => scene.language),
    );
    return prepareReelCode(reel, ready);
  } catch {
    return prepareReelCode(reel, null);
  }
}
/** Prepared code for `scenes`; null while it is being prepared. */
export function useEpisodeCode(scenes: readonly Scene[]): PreparedCode | null {
  const [prepared, setPrepared] = useState<{ scenes: readonly Scene[]; code: PreparedCode } | null>(null);
  useEffect(() => {
    let active = true;
    void prepareEpisodeCode(scenes).then((code) => {
      if (active) setPrepared({ scenes, code });
    });
    return () => {
      active = false;
    };
  }, [scenes]);
  return prepared !== null && prepared.scenes === scenes ? prepared.code : null;
}
