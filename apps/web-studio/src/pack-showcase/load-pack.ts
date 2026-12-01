// Loads the demo pack from the files the showcase is hosted with. This is the
// one module of the studio that calls `fetch`: it reads only relative URLs
// under the pack's own folder (a test asserts it), never another origin.
import { asLoaded, isPackShort, isPackWords, readManifest } from "./pack-guard";
import type { BeatAudio, LoadedShort } from "./pack-types";
import { wavDurationMs } from "./wav";

export type Fetcher = (url: string) => Promise<Response>;

/** Folder of the pack next to the page; relative, so the showcase works from any hosting path. */
export const PACK_BASE = "./demo-pack/";

async function json(fetcher: Fetcher, url: string): Promise<unknown> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

/** The shorts of the pack that pass the guards, in manifest order. Throws when the manifest is missing or invalid. */
export async function loadPack(fetcher: Fetcher = (url) => fetch(url), base = PACK_BASE): Promise<LoadedShort[]> {
  const manifest = readManifest(await json(fetcher, `${base}manifest.json`));
  if (manifest === null) throw new Error("demo pack manifest is not valid");
  const loaded = await Promise.all(
    manifest.shorts.map(async (entry): Promise<LoadedShort | null> => {
      try {
        const record = await json(fetcher, `${base}${entry.file}`);
        return isPackShort(record) && record.storyboard.storyId === entry.storyId ? asLoaded(entry, record) : null;
      } catch {
        return null;
      }
    }),
  );
  return loaded.filter((short): short is LoadedShort => short !== null);
}

/**
 * The audio of every beat of `short`: the WAV (played from a blob URL when the
 * browser has them) with its length, and the word times. Rejects when a beat's
 * files are missing or invalid, so the caller can play the short silently.
 */
export async function loadShortAudio(short: LoadedShort, fetcher: Fetcher = (url) => fetch(url), base = PACK_BASE): Promise<BeatAudio[]> {
  const folder = `${base}audio/${short.storyId}/`;
  return Promise.all(
    short.record.storyboard.beats.map(async (_beat, index): Promise<BeatAudio> => {
      const [response, words] = await Promise.all([fetcher(`${folder}${index}.wav`), json(fetcher, `${folder}${index}.words.json`)]);
      if (!response.ok || !isPackWords(words)) throw new Error(`audio of beat ${index} is missing`);
      const bytes = await response.arrayBuffer();
      const durationMs = wavDurationMs(bytes);
      if (durationMs === null) throw new Error(`audio of beat ${index} is not a mono 16-bit WAV`);
      const src = typeof URL.createObjectURL === "function" ? URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })) : `${folder}${index}.wav`;
      return { src, durationMs, words: words.words };
    }),
  );
}
