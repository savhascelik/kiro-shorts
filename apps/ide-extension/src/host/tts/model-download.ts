// The single network exception of the extension: downloads the neural voice
// model once, after the user enabled "Neural English voice" and pressed Save.
// Files come from the pinned revision (`MODEL_URL_PREFIX`), are written as
// `.part`, checked against their SHA-256 and renamed, so an interrupted
// download is never mistaken for a model. Afterwards the voice runs offline.
// A failed or cancelled download removes its partial files.
import { createHash } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { MODEL_FILES, MODEL_URL_PREFIX, type ModelFile } from "./model-spec";
export interface DownloadOptions {
  /** Called with the bytes received so far of `MODEL_BYTES`. */
  onProgress?: (receivedBytes: number, totalBytes: number) => void;
  signal?: AbortSignal;
  /** The HTTP client; the global `fetch` by default (tests pass a fake). */
  fetch?: typeof fetch;
  /** The files to download; the pinned model files by default (tests pass small ones). */
  files?: readonly ModelFile[];
}
async function downloadFile(
  dir: string,
  file: ModelFile,
  options: DownloadOptions,
  received: { bytes: number },
  total: number,
): Promise<void> {
  const target = join(dir, file.path);
  mkdirSync(dirname(target), { recursive: true });
  const part = `${target}.part`;
  const response = await (options.fetch ?? fetch)(`${MODEL_URL_PREFIX}${file.path}`, { signal: options.signal });
  if (!response.ok || response.body === null) throw new Error(`Download of ${file.path} failed (HTTP ${response.status}).`);
  const hash = createHash("sha256");
  const out = createWriteStream(part);
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      if (!out.write(value)) await new Promise<void>((resolve) => out.once("drain", resolve));
      received.bytes += value.byteLength;
      options.onProgress?.(received.bytes, total);
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())));
  } catch (error) {
    out.destroy();
    throw error;
  }
  if (hash.digest("hex") !== file.sha256) throw new Error(`SHA-256 mismatch for ${file.path}; the file was discarded.`);
  renameSync(part, target);
}
/**
 * Downloads every model file into `dir`, then writes `ready.json`, the marker
 * that the model is complete. Rejects (leaving no partial model) on any error.
 */
export async function downloadModel(dir: string, options: DownloadOptions = {}): Promise<void> {
  const received = { bytes: 0 };
  const files = options.files ?? MODEL_FILES;
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  try {
    for (const file of files) await downloadFile(dir, file, options, received, total);
    writeFileSync(join(dir, "ready.json"), JSON.stringify({ v: 1, files: files.map((file) => file.path) }), "utf8");
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}
