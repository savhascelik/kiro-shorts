// Prepares the one code scene of a story short for playback: one memoized
// highlighter (created without grammars), the scene's grammar loaded on
// demand, then `prepareReelCode`. Any failure gives plain code. Runs outside
// the per-frame render path.
import { useEffect, useState } from "react";
import type { Reel, Scene } from "@kiro-shorts/core-parser";
import {
  createReelHighlighter,
  ensureGrammars,
  prepareReelCode,
  type HighlighterCore,
  type PreparedCodeScene,
} from "@kiro-shorts/reel-player";
let highlighter: Promise<HighlighterCore> | undefined;
function storyHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createReelHighlighter([]);
  return highlighter;
}
function pseudoReel(scene: Scene): Reel {
  return { id: "story", kind: "commit-magic-move", title: "", durationInFrames: scene.durationInFrames, scenes: [scene] };
}
/** Highlighted code of `scene`, or plain code when highlighting fails. */
export async function prepareStoryCode(scene: Scene): Promise<PreparedCodeScene | null> {
  const reel = pseudoReel(scene);
  try {
    const ready = await storyHighlighter();
    await ensureGrammars(ready, [scene.language]);
    return prepareReelCode(reel, ready)[0] ?? null;
  } catch {
    return prepareReelCode(reel, null)[0] ?? null;
  }
}
/** Prepared code for `scene`; null while it is prepared or when there is no scene. */
export function useStoryCode(scene: Scene | null): PreparedCodeScene | null {
  const [prepared, setPrepared] = useState<{ scene: Scene; code: PreparedCodeScene | null } | null>(null);
  useEffect(() => {
    if (scene === null) return;
    let active = true;
    void prepareStoryCode(scene).then((code) => {
      if (active) setPrepared({ scene, code });
    });
    return () => {
      active = false;
    };
  }, [scene]);
  return prepared !== null && prepared.scene === scene ? prepared.code : null;
}
