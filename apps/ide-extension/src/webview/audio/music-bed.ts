// The music bed under a story short: a looping chord pad, a bass root and a
// soft arpeggio per mood, generated with oscillators. `bedNotes` is pure, so
// a mood always plays the same notes; `MusicBed` schedules them on the engine
// clock a little ahead of time and ducks while the narrator speaks.
import type { Mood } from "../../shared/storyboard";
import type { AudioEngine } from "./audio-engine";
export interface MoodPattern {
  bpm: number;
  /** One chord per bar, as MIDI note numbers; the pattern loops. */
  chords: readonly (readonly number[])[];
  wave: OscillatorType;
}
export const MOOD_PATTERNS: Readonly<Record<Mood, MoodPattern>> = Object.freeze({
  triumphant: { bpm: 96, chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67, 72]], wave: "triangle" },
  eerie: { bpm: 68, chords: [[57, 60, 64], [56, 60, 63], [53, 57, 60], [52, 56, 59]], wave: "sine" },
  playful: { bpm: 120, chords: [[62, 66, 69], [64, 67, 71], [66, 69, 73], [57, 61, 64]], wave: "square" },
  calm: { bpm: 80, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]], wave: "sine" },
});
export const BEATS_PER_BAR = 4;
/** Bus gain while the narrator speaks (1 is the normal level). */
export const DUCK_GAIN = 0.3;
/** How far ahead notes are scheduled, in seconds. */
export const LOOKAHEAD_S = 0.5;
/** How often the scheduler wakes up, in milliseconds. */
export const SCHEDULE_TICK_MS = 200;
const PAD_GAIN = 0.035;
const BASS_GAIN = 0.05;
const ARP_GAIN = 0.025;
export interface BedNote {
  bar: number;
  midi: number;
  /** Seconds from the start of the bed. */
  start: number;
  duration: number;
  gain: number;
  wave: OscillatorType;
}
export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}
export function barSeconds(mood: Mood): number {
  return (BEATS_PER_BAR * 60) / MOOD_PATTERNS[mood].bpm;
}
function barNotes(mood: Mood, bar: number): BedNote[] {
  const pattern = MOOD_PATTERNS[mood];
  const chord = pattern.chords[bar % pattern.chords.length] ?? [];
  const length = barSeconds(mood);
  const beat = length / BEATS_PER_BAR;
  const start = bar * length;
  const pad = chord.map((midi) => ({ bar, midi, start, duration: length, gain: PAD_GAIN, wave: pattern.wave }));
  const root = chord[0];
  const bass = root === undefined ? [] : [{ bar, midi: root - 12, start, duration: length, gain: BASS_GAIN, wave: "sine" as const }];
  const arp = chord.length === 0 ? [] : Array.from({ length: BEATS_PER_BAR }, (_, i) => ({
    bar,
    midi: (chord[i % chord.length] ?? 0) + 12,
    start: start + i * beat,
    duration: beat * 0.6,
    gain: ARP_GAIN,
    wave: "triangle" as const,
  }));
  return [...pad, ...bass, ...arp];
}
/** Every note of the first `bars` bars of `mood`'s bed. Pure and deterministic. */
export function bedNotes(mood: Mood, bars: number): BedNote[] {
  return Array.from({ length: Math.max(0, Math.floor(bars)) }, (_, bar) => barNotes(mood, bar)).flat();
}
/** Plays a looping bed on the engine's music bus. */
export class MusicBed {
  private timer: ReturnType<typeof setInterval> | null = null;
  private mood: Mood | null = null;
  private origin = 0;
  private nextBar = 0;
  private readonly engine: AudioEngine;
  constructor(engine: AudioEngine) {
    this.engine = engine;
  }
  get playing(): boolean {
    return this.timer !== null;
  }
  /** Starts the bed for `mood` from its first bar, replacing any bed playing. */
  start(mood: Mood): void {
    this.stop();
    const now = this.engine.now();
    if (now === null) return;
    this.mood = mood;
    this.origin = now + 0.05;
    this.nextBar = 0;
    this.engine.setBusGain("music", 1, 0.05);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), SCHEDULE_TICK_MS);
  }
  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.mood = null;
    this.engine.stopBus("music");
  }
  /** Lowers the bed while the narrator speaks and restores it afterwards. */
  duck(on: boolean): void {
    if (!this.playing) return;
    this.engine.setBusGain("music", on ? DUCK_GAIN : 1, on ? 0.08 : 0.4);
  }
  private schedule(): void {
    const mood = this.mood;
    const now = this.engine.now();
    if (mood === null || now === null) return;
    const length = barSeconds(mood);
    // After a stall (hidden panel), skip the bars that are already over.
    const current = Math.floor((now - this.origin) / length);
    if (current > this.nextBar) this.nextBar = current;
    while (this.origin + this.nextBar * length < now + LOOKAHEAD_S) {
      for (const note of barNotes(mood, this.nextBar)) {
        this.engine.playTone({
          bus: "music",
          hz: midiToHz(note.midi),
          start: this.origin + note.start,
          duration: note.duration,
          wave: note.wave,
          gain: note.gain,
        });
      }
      this.nextBar += 1;
    }
  }
}
