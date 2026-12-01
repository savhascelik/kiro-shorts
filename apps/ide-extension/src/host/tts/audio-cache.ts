// The neural audio of stories on disk, next to the short cache:
//   <root>/<story id>/<beat>.wav          mono 16-bit PCM WAV, 24 kHz
//   <root>/<story id>/<beat>.words.json   { v: 1, words: [{ word, startMs, endMs }] }
//   <root>/<story id>/meta.json           { v: 1, key } (the cache's own; the demo pack has none)
// The demo pack uses the same wav and words.json files. `key` identifies the
// narration text, persona voice and pronunciation table the audio was made
// from, so an edited or rewritten short never plays stale audio.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Persona } from "@kiro-shorts/core-parser";
import { safeSessionId } from "../../shared/episode";
import { isWordsFile, type BeatAudio, type StoryAudio, type WordTiming } from "../../shared/neural-audio";
import type { Storyboard } from "../../shared/storyboard";
import { PRONUNCIATIONS } from "./speech-input";
import { PERSONA_VOICES } from "./model-spec";
/** Identifies the audio of `board`: its narration, persona voice and the pronunciation table. */
export function audioKey(board: Storyboard): string {
  const { voice, speed } = PERSONA_VOICES[board.persona];
  const text = JSON.stringify([board.beats.map((beat) => beat.narration), voice, speed, PRONUNCIATIONS]);
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
/** The beat's audio from `<dir>/<beat>.wav` and `.words.json`, or null when either is missing or invalid. */
function readBeat(dir: string, beat: number): BeatAudio | null {
  const words = readJson(join(dir, `${beat}.words.json`));
  if (!isWordsFile(words)) return null;
  try {
    const wav = readFileSync(join(dir, `${beat}.wav`));
    return wav.length > 44 ? { wav: wav.toString("base64"), words: words.words } : null;
  } catch {
    return null;
  }
}
/** The audio of `beats` beats in `dir` (the demo pack reads it this way), or null when no beat has audio. */
export function readStoryAudio(dir: string, beats: number, persona: Persona): StoryAudio | null {
  const list = Array.from({ length: beats }, (_, beat) => readBeat(dir, beat));
  return list.some((beat) => beat !== null) ? { persona, beats: list } : null;
}
export class AudioCache {
  constructor(private readonly root: string) {}
  dir(storyId: string): string {
    return join(this.root, safeSessionId(storyId));
  }
  wavPath(storyId: string, beat: number): string {
    return join(this.dir(storyId), `${beat}.wav`);
  }
  /** Starts a fresh folder for `key`; audio of an older key is removed. */
  begin(storyId: string, key: string): void {
    rmSync(this.dir(storyId), { recursive: true, force: true });
    mkdirSync(this.dir(storyId), { recursive: true });
    this.writeAtomic(join(this.dir(storyId), "meta.json"), JSON.stringify({ v: 1, key }));
  }
  /** Stores the timings of a beat whose WAV the runner wrote. */
  writeWords(storyId: string, beat: number, words: readonly WordTiming[]): void {
    this.writeAtomic(join(this.dir(storyId), `${beat}.words.json`), JSON.stringify({ v: 1, words }));
  }
  /** True when every beat of `board` has audio made for the board's current key. */
  complete(board: Storyboard): boolean {
    const dir = this.dir(board.storyId);
    const meta = readJson(join(dir, "meta.json"));
    if (typeof meta !== "object" || meta === null || (meta as { key?: unknown }).key !== audioKey(board)) return false;
    return board.beats.every((_, beat) => readBeat(dir, beat) !== null);
  }
  /** The stored audio of `board` when it was made for the board's current key. */
  read(board: Storyboard): StoryAudio | null {
    const dir = this.dir(board.storyId);
    const meta = readJson(join(dir, "meta.json"));
    if (typeof meta !== "object" || meta === null || (meta as { key?: unknown }).key !== audioKey(board)) return null;
    return readStoryAudio(dir, board.beats.length, board.persona);
  }
  remove(storyId: string): void {
    rmSync(this.dir(storyId), { recursive: true, force: true });
  }
  private writeAtomic(path: string, text: string): void {
    writeFileSync(`${path}.tmp`, text, "utf8");
    renameSync(`${path}.tmp`, path);
  }
}
