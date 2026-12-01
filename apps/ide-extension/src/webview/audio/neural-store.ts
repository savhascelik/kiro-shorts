// The neural narration audio the host posted, decoded once per story and kept
// for the panel's lifetime (at most MAX_STORIES stories). A short asks for its
// audio when it is shown (`audioRequest`); the host answers, and posts again
// when background synthesis finishes. Audio is played only for the persona it
// was made for, so the rail's persona switch falls back to the system voice.
import { useEffect, useSyncExternalStore } from "react";
import type { Persona } from "@kiro-shorts/core-parser";
import type { StoryAudio, WordTiming } from "../../shared/neural-audio";
import type { NarrationLanguage } from "../../shared/settings";
import type { BeatTiming } from "../reel/story-timeline";
import { sharedAudioEngine, type AudioEngine } from "./audio-engine";
import { onHostMessage, postToHost } from "../vscode-api";
export interface NeuralBeat extends BeatTiming {
  buffer: AudioBuffer;
  words: readonly WordTiming[];
}
export interface NeuralStory {
  persona: Persona;
  beats: (NeuralBeat | null)[];
}
/** Most stories whose decoded audio is kept. */
export const MAX_STORIES = 12;
function bytesOf(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
/** Decodes the beats of `audio`; a beat that fails to decode is null. */
export async function decodeStory(audio: StoryAudio, engine: AudioEngine): Promise<NeuralStory> {
  const beats = await Promise.all(
    audio.beats.map(async (beat): Promise<NeuralBeat | null> => {
      if (beat === null) return null;
      const buffer = await engine.decode(bytesOf(beat.wav));
      return buffer === null ? null : { buffer, durationMs: Math.round(buffer.duration * 1000), words: beat.words };
    }),
  );
  return { persona: audio.persona, beats };
}
let stories = new Map<string, NeuralStory>();
const listeners = new Set<() => void>();
let listening = false;
function put(storyId: string, story: NeuralStory | null): void {
  const next = new Map(stories);
  next.delete(storyId);
  if (story !== null) next.set(storyId, story);
  while (next.size > MAX_STORIES) next.delete(next.keys().next().value as string);
  stories = next;
  for (const listener of [...listeners]) listener();
}
function listen(): void {
  if (listening) return;
  listening = true;
  onHostMessage((message) => {
    if (message.type !== "audio") return;
    const { storyId, audio } = message;
    if (audio === null) return put(storyId, null);
    void decodeStory(audio, sharedAudioEngine()).then((story) => put(storyId, story.beats.some((beat) => beat !== null) ? story : null));
  });
}
/** The decoded audio of `storyId` for `persona`, or null (the system voice plays). */
export function useNeuralStory(storyId: string, language: NarrationLanguage, persona: Persona, enabled: boolean): NeuralStory | null {
  listen();
  useEffect(() => {
    if (enabled && language === "en" && !stories.has(storyId)) postToHost({ type: "audioRequest", id: storyId });
  }, [storyId, language, enabled]);
  const story = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => stories.get(storyId) ?? null,
  );
  return enabled && language === "en" && story !== null && story.persona === persona ? story : null;
}
