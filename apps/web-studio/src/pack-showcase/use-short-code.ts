// Prepares the one code scene of a short for playback: one shared highlighter
// (no grammars at first), the scene's grammar loaded on demand, then
// `prepareReelCode`. Any failure gives plain code. Runs outside the per-frame
// render path. Same as the extension's use-story-code.ts (apps do not import
// apps).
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

function sharedHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createReelHighlighter([]);
  return highlighter;
}

function pseudoReel(scene: Scene): Reel {
  return { id: "story", kind: "commit-magic-move", title: "", durationInFrames: scene.durationInFrames, scenes: [scene] };
}

/** Highlighted code of `scene`, or plain code when highlighting fails. */
export async function prepareShortCode(scene: Scene): Promise<PreparedCodeScene | null> {
  const reel = pseudoReel(scene);
  try {
    const ready = await sharedHighlighter();
    await ensureGrammars(ready, [scene.language]);
    return prepareReelCode(reel, ready)[0] ?? null;
  } catch {
    return prepareReelCode(reel, null)[0] ?? null;
  }
}

/** Prepared code for `scene`; null while it is prepared or when there is no scene. */
export function useShortCode(scene: Scene | null): PreparedCodeScene | null {
  const [prepared, setPrepared] = useState<{ scene: Scene; code: PreparedCodeScene | null } | null>(null);
  useEffect(() => {
    if (scene === null) return;
    let active = true;
    void prepareShortCode(scene).then((code) => {
      if (active) setPrepared({ scene, code });
    });
    return () => {
      active = false;
    };
  }, [scene]);
  return prepared !== null && prepared.scene === scene ? prepared.code : null;
}
