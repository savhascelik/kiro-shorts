// Sound of a playing story short, in step with the player. On play the mood's
// music bed starts; as playback enters a beat a whoosh plays (plus a chime
// for code and a sting for the result) and the narrator speaks the beat with
// the persona's voice, ducking the bed while speaking. Pause, seek and
// unmount stop speech and the bed. Each layer honours its setting and `muted`.
import { useEffect, useState, type RefObject } from "react";
import { REEL_FPS, type PlayerEvent, type PlayerRef } from "@kiro-shorts/reel-player";
import type { Persona } from "@kiro-shorts/core-parser";
import type { Storyboard } from "../../shared/storyboard";
import { entryIndexAt, NEURAL_LEAD_FRAMES, type StoryTimeline } from "../reel/story-timeline";
import type { AudioEngine } from "./audio-engine";
import { MusicBed } from "./music-bed";
import type { NeuralStory } from "./neural-store";
import { PERSONA_PROSODY, pickPersonaVoice } from "./persona-voice";
import { chime, sting, whoosh } from "./sound-effects";
import { listVoices, speakLine, speechEngine, stopSpeech } from "./speech";
/** A frame step larger than this between two updates counts as a seek. */
export const SEEK_JUMP_FRAMES = 30;
export interface StoryAudioOptions {
  voice: boolean;
  music: boolean;
  effects: boolean;
  muted: boolean;
}
/** The persona's local voice for `lang`, updated when the engine's voice list changes. */
export function usePersonaVoice(persona: Persona, lang: string): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(() => pickPersonaVoice(listVoices(), persona, lang));
  useEffect(() => {
    const update = (): void => setVoice(pickPersonaVoice(listVoices(), persona, lang));
    update();
    const engine = speechEngine();
    if (engine === null || typeof engine.addEventListener !== "function") return;
    engine.addEventListener("voiceschanged", update);
    return () => engine.removeEventListener("voiceschanged", update);
  }, [persona, lang]);
  return voice;
}
/** Plays the bed, the effects and the narration of `timeline` with the player behind `player`. */
export function useStoryAudio(
  player: RefObject<PlayerRef | null>,
  timeline: StoryTimeline,
  storyboard: Storyboard,
  options: StoryAudioOptions,
  engine: AudioEngine,
  neural: NeuralStory | null = null,
): void {
  const voice = usePersonaVoice(storyboard.persona, storyboard.language);
  const { muted } = options;
  const speakOn = options.voice && !muted;
  const musicOn = options.music && !muted;
  const effectsOn = options.effects && !muted;
  useEffect(() => {
    const ref = player.current;
    const entries = timeline.entries;
    if (ref === null || entries.length === 0) return;
    const bed = new MusicBed(engine);
    const prosody = PERSONA_PROSODY[storyboard.persona];
    // Only the newest line may duck or restore the bed.
    let line = 0;
    // The neural line that is playing, if any.
    let neuralLine: { stop(): void } | null = null;
    const enter = (index: number): void => {
      const entry = entries[index];
      if (entry === undefined) return;
      if (musicOn && !bed.playing) bed.start(storyboard.mood);
      if (effectsOn) {
        whoosh(engine);
        if (entry.kind === "code") chime(engine);
        if (entry.kind === "result") sting(engine);
      }
      if (!speakOn) return;
      line += 1;
      const id = line;
      neuralLine?.stop();
      neuralLine = null;
      const beat = neural?.persona === storyboard.persona ? (neural.beats[entry.beat] ?? null) : null;
      if (beat !== null && engine.running()) {
        bed.duck(true);
        neuralLine = engine.playBuffer(beat.buffer, NEURAL_LEAD_FRAMES / REEL_FPS, () => {
          if (id === line) bed.duck(false);
        });
        if (neuralLine !== null) return;
        bed.duck(false);
      }
      if (voice === null) return;
      speakLine(entry.narration, voice, prosody, {
        onStart: () => {
          if (id === line) bed.duck(true);
        },
        onEnd: () => {
          if (id === line) bed.duck(false);
        },
      });
    };
    const stopAll = (): void => {
      line += 1;
      neuralLine?.stop();
      neuralLine = null;
      if (speakOn) stopSpeech();
      bed.stop();
    };
    let last = ref.getCurrentFrame();
    let current = entryIndexAt(entries, last);
    if (ref.isPlaying()) enter(current);
    const onFrame = ({ frame }: PlayerEvent): void => {
      const jumped = frame < last || frame > last + SEEK_JUMP_FRAMES;
      last = frame;
      const index = entryIndexAt(entries, frame);
      if (jumped) {
        stopAll();
        current = index;
        return;
      }
      if (index === current) return;
      current = index;
      if (ref.isPlaying()) enter(index);
    };
    const onPlay = (): void => {
      last = ref.getCurrentFrame();
      current = entryIndexAt(entries, last);
      enter(current);
    };
    const onPause = (): void => stopAll();
    ref.addEventListener("frameupdate", onFrame);
    ref.addEventListener("play", onPlay);
    ref.addEventListener("pause", onPause);
    return () => {
      ref.removeEventListener("frameupdate", onFrame);
      ref.removeEventListener("play", onPlay);
      ref.removeEventListener("pause", onPause);
      stopAll();
    };
  }, [player, timeline, storyboard, engine, voice, speakOn, musicOn, effectsOn, neural]);
}
