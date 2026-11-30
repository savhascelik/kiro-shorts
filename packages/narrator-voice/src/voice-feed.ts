/**
 * Voices a checked storyboard: one clip per narrated Scene, in the voice of
 * its Reel's Persona. Each narrated Scene is stretched to at least its clip
 * length (never shortened) and gets `audioSrc`; each Reel's duration becomes
 * the sum of its Scenes. The result must pass `validateReelFeed`.
 *
 * Synthesis and file writing are injected, so tests never load Kokoro.
 */
import { validateReelFeed } from "@kiro-shorts/core-parser";
import type { Persona, Reel, ReelFeedManifest, Scene } from "@kiro-shorts/core-parser";
import { clipFrames } from "./frames.js";
import { PERSONA_VOICES } from "./personas.js";
import { encodeWav16 } from "./wav.js";

/** Default Persona when a Reel has none (the check normally prevents this). */
const DEFAULT_PERSONA: Persona = "crypt-keeper";

export interface SynthesizedClip {
  samples: Float32Array;
  samplingRate: number;
}

export interface Synthesizer {
  synthesize(text: string, voice: string, speed: number): Promise<SynthesizedClip>;
}

/** File name of the clip of scene `s` in reel `r`: `rNN-sNN.wav`. */
export function clipFileName(r: number, s: number): string {
  const two = (n: number): string => String(n).padStart(2, "0");
  return `r${two(r)}-s${two(s)}.wav`;
}

/** The voiced manifest; `writeClip` receives every clip file it references. */
export async function voiceStoryboard(
  manifest: ReelFeedManifest,
  synth: Synthesizer,
  writeClip: (fileName: string, wav: Uint8Array) => void,
): Promise<ReelFeedManifest> {
  const reels: Reel[] = [];
  for (const [r, reel] of manifest.reels.entries()) {
    const { voice, speed } = PERSONA_VOICES[reel.persona ?? DEFAULT_PERSONA];
    const scenes: Scene[] = [];
    for (const [s, scene] of reel.scenes.entries()) {
      const { audioSrc: _stale, ...rest } = scene;
      if (scene.narration === undefined) {
        scenes.push(rest);
        continue;
      }
      const clip = await synth.synthesize(scene.narration, voice, speed);
      const fileName = clipFileName(r, s);
      writeClip(fileName, encodeWav16(clip.samples, clip.samplingRate));
      const frames = clipFrames(clip.samples.length, clip.samplingRate);
      scenes.push({ ...rest, durationInFrames: Math.max(scene.durationInFrames, frames), audioSrc: fileName });
    }
    const durationInFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
    reels.push({ ...reel, durationInFrames, scenes });
  }
  const result = validateReelFeed({ ...manifest, reels });
  if (!result.ok) {
    throw new Error(`voiced feed is invalid: ${result.errors.map((e) => `${e.code} ${e.path}`).join(", ")}`);
  }
  return result.manifest;
}

/** Every clip file name a manifest references. */
export function referencedClips(manifest: ReelFeedManifest): Set<string> {
  const names = new Set<string>();
  for (const reel of manifest.reels) {
    for (const scene of reel.scenes) if (scene.audioSrc !== undefined) names.add(scene.audioSrc);
  }
  return names;
}
