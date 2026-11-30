// Narration audio tracks of a Reel for `<Player audioTracks>`: one track per
// Scene with `audioSrc`, in that Scene's frame slot. Pure.
import type { Reel } from "@kiro-shorts/core-parser";
import type { AudioTrack } from "../player/audio-tracks";
import { sceneSlots } from "./scene-timing";

/**
 * The audio tracks of `reel`, with each `src` resolved against `audioBase`
 * (a folder URL ending in `/`). Without `audioBase` there are no tracks.
 */
export function reelAudioTracks(reel: Reel, audioBase: string | undefined): AudioTrack[] {
  if (audioBase === undefined) return [];
  const slots = sceneSlots(reel.scenes);
  const tracks: AudioTrack[] = [];
  reel.scenes.forEach((scene, i) => {
    const slot = slots[i];
    if (slot === undefined || scene.audioSrc === undefined) return;
    tracks.push({ src: `${audioBase}${scene.audioSrc}`, from: slot.from, durationInFrames: slot.durationInFrames });
  });
  return tracks;
}
