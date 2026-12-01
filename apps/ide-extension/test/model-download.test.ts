import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { downloadModel } from "../src/host/tts/model-download";
import { ModelStore } from "../src/host/tts/model-store";
import { MODEL_BYTES, MODEL_FILES, MODEL_URL_PREFIX, PERSONA_VOICES, type ModelFile } from "../src/host/tts/model-spec";
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kiro-shorts-model-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
const BODIES: Record<string, Buffer> = { "a/one.bin": Buffer.from("first file"), "two.json": Buffer.from("{}") };
const sha = (data: Buffer): string => createHash("sha256").update(data).digest("hex");
const FILES: ModelFile[] = Object.entries(BODIES).map(([path, data]) => ({ path, bytes: data.length, sha256: sha(data) }));
/** A fake fetch serving BODIES (optionally corrupted) in two chunks. */
function fakeFetch(corrupt = false): { fetch: typeof fetch; urls: string[] } {
  const urls: string[] = [];
  const impl = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    const body = BODIES[url.slice(MODEL_URL_PREFIX.length)];
    if (body === undefined) return new Response("missing", { status: 404 });
    const data = corrupt ? Buffer.from("tampered!!") : body;
    const half = Math.ceil(data.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(data.subarray(0, half));
        controller.enqueue(data.subarray(half));
        controller.close();
      },
    });
    return new Response(stream, { status: 200 });
  }) as typeof fetch;
  return { fetch: impl, urls };
}
describe("model spec", () => {
  it("pins one revision, a SHA-256 for every file and the persona voices chosen by listening", () => {
    expect(MODEL_URL_PREFIX).toBe(
      "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/dd4401a9add81ac692d20e240d22ec9dda82cc29/",
    );
    expect(MODEL_FILES.every((file) => /^[0-9a-f]{64}$/.test(file.sha256))).toBe(true);
    expect(MODEL_BYTES / 1048576).toBeGreaterThan(85);
    expect(MODEL_BYTES / 1048576).toBeLessThan(95);
    expect(PERSONA_VOICES).toEqual({
      "crypt-keeper": { voice: "bm_george", speed: 0.9 },
      "mad-scientist": { voice: "am_puck", speed: 1.1 },
      ghost: { voice: "af_nicole", speed: 0.92 },
    });
    for (const { voice } of Object.values(PERSONA_VOICES)) expect(MODEL_FILES.map((file) => file.path)).toContain(`voices/${voice}.bin`);
  });
});
describe("downloadModel", () => {
  it("downloads from the pinned prefix, reports progress, checks the hash and writes the ready marker", async () => {
    const { fetch: fake, urls } = fakeFetch();
    const progress: number[] = [];
    await downloadModel(root, { fetch: fake, files: FILES, onProgress: (received, total) => progress.push(Math.round((received / total) * 100)) });
    expect(urls).toEqual(FILES.map((file) => `${MODEL_URL_PREFIX}${file.path}`));
    expect(readFileSync(join(root, "a", "one.bin"), "utf8")).toBe("first file");
    expect(progress.at(-1)).toBe(100);
    expect(existsSync(join(root, "ready.json"))).toBe(true);
    expect(existsSync(join(root, "two.json.part"))).toBe(false);
  });
  it("discards everything when a file fails its SHA-256 or the server answers an error", async () => {
    await expect(downloadModel(join(root, "m1"), { fetch: fakeFetch(true).fetch, files: FILES })).rejects.toThrow(/SHA-256 mismatch/);
    expect(existsSync(join(root, "m1"))).toBe(false);
    const missing: ModelFile[] = [{ path: "nope.bin", bytes: 1, sha256: sha(Buffer.from("x")) }];
    await expect(downloadModel(join(root, "m2"), { fetch: fakeFetch().fetch, files: missing })).rejects.toThrow(/HTTP 404/);
    expect(existsSync(join(root, "m2"))).toBe(false);
  });
  it("stops when the download is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const aborting = (async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
      return new Response("x");
    }) as typeof fetch;
    await expect(downloadModel(join(root, "m3"), { fetch: aborting, files: FILES, signal: controller.signal })).rejects.toThrow("aborted");
    expect(existsSync(join(root, "m3"))).toBe(false);
  });
});
describe("ModelStore", () => {
  it("installs once, reports installed only for a complete model and removes the whole folder", async () => {
    const store = new ModelStore(root, FILES);
    expect(store.installed()).toBe(false);
    const { fetch: fake, urls } = fakeFetch();
    await store.install({ fetch: fake });
    expect(store.installed()).toBe(true);
    await store.install({ fetch: fake });
    expect(urls).toHaveLength(FILES.length);
    expect(store.remove()).toBe(true);
    expect(store.installed()).toBe(false);
    expect(existsSync(join(root, "tts"))).toBe(false);
    expect(store.remove()).toBe(false);
  });
});
