// Narration of a playing reel. While the voice is on, each timeline entry's
// narration is read when playback enters the entry (and when playback
// starts); pause, seek and unmount cancel speech. The voice preference is
// off by default and kept in the webview state.
import { useCallback, useEffect, useState, type RefObject } from "react";
import type { PlayerEvent, PlayerRef } from "@kiro-shorts/reel-player";
import { entryIndexAt, type TimelineEntry } from "./reel/episode-timeline";
import { listVoices, pickVoice, speak, speechEngine, stopSpeaking } from "./voice";
import { getState, setState } from "./vscode-api";
/** A frame step larger than this between two updates counts as a seek. */
const SEEK_JUMP_FRAMES = 30;
/** The local English voice, updated when the engine's voice list changes. */
export function useEnglishVoice(): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(() => pickVoice(listVoices()));
  useEffect(() => {
    const engine = speechEngine();
    if (engine === null || typeof engine.addEventListener !== "function") return;
    const update = (): void => setVoice(pickVoice(listVoices()));
    engine.addEventListener("voiceschanged", update);
    update();
    return () => engine.removeEventListener("voiceschanged", update);
  }, []);
  return voice;
}
function savedState(): Record<string, unknown> {
  const state = getState();
  return typeof state === "object" && state !== null && !Array.isArray(state) ? (state as Record<string, unknown>) : {};
}
/** Whether the voice is on, and a toggle that remembers the choice. */
export function useVoicePreference(): [boolean, () => void] {
  const [on, setOn] = useState(() => savedState().voiceOn === true);
  const toggle = useCallback(() => {
    const next = !on;
    setOn(next);
    setState({ ...savedState(), voiceOn: next });
    if (!next) stopSpeaking();
  }, [on]);
  return [on, toggle];
}
/** Speaks the timeline's narration in step with the player behind `player`. */
export function useNarration(
  player: RefObject<PlayerRef | null>,
  entries: readonly TimelineEntry[],
  voice: SpeechSynthesisVoice | null,
  enabled: boolean,
): void {
  useEffect(() => {
    const ref = player.current;
    if (ref === null || entries.length === 0) return;
    const say = (index: number): void => {
      const entry = entries[index];
      if (enabled && voice !== null && entry !== undefined) speak(entry.narration, voice);
    };
    let last = ref.getCurrentFrame();
    let current = entryIndexAt(entries, last);
    if (ref.isPlaying()) say(current);
    const onFrame = ({ frame }: PlayerEvent): void => {
      const jumped = frame < last || frame > last + SEEK_JUMP_FRAMES;
      last = frame;
      const index = entryIndexAt(entries, frame);
      if (jumped) {
        stopSpeaking();
        current = index;
        return;
      }
      if (index === current) return;
      current = index;
      if (ref.isPlaying()) say(index);
    };
    const onPlay = (): void => {
      last = ref.getCurrentFrame();
      current = entryIndexAt(entries, last);
      say(current);
    };
    const onPause = (): void => stopSpeaking();
    ref.addEventListener("frameupdate", onFrame);
    ref.addEventListener("play", onPlay);
    ref.addEventListener("pause", onPause);
    return () => {
      ref.removeEventListener("frameupdate", onFrame);
      ref.removeEventListener("play", onPlay);
      ref.removeEventListener("pause", onPause);
      stopSpeaking();
    };
  }, [player, entries, voice, enabled]);
}
