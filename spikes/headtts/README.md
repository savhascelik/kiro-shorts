# HeadTTS spike (private, not shipped)

Time-boxed spike for neural English narration with HeadTTS 1.4.0 (Kokoro-82M,
no eSpeak). The findings and the go/no-go are in
[`docs/tts-spike-headtts.md`](../../docs/tts-spike-headtts.md).

This folder is outside the pnpm workspace globs (`packages/*`, `apps/*`), so the
root `pnpm install`, `pnpm build` and `pnpm test` never see it. Nothing here is
imported by an app or a package.

## Run

From this folder, on Node 20.19 or later:

```text
pnpm install --ignore-workspace     # build scripts stay blocked (pnpm 10 default)
node download.mjs                   # model + tokenizer + 7 voices, about 400 MB, SHA-256 checked
node licenses.mjs                   # every installed package with licence and size
node g2p-check.mjs                  # how the en-us G2P reads numbers and names
node bench-all.mjs                  # load time, 160-character synthesis, peak memory
node payload-size.mjs               # what each option would add to a .vsix
node samples.mjs --out <dir>        # persona WAVs and word timestamps
```

The model goes to `node_modules/.headtts-model/`, so git ignores it and it is
deleted together with `node_modules`.

## Files

- `config.mjs`: model id, pinned Hugging Face revision, ONNX SHA-256 values, persona voices.
- `download.mjs`: the one-time download an integration would run after consent.
- `tts.mjs`: in-process client; runs HeadTTS's `worker-tts.mjs` in a `worker_thread`, no server or port.
- `transformers-offline.mjs`: transformers.js in offline mode (local files only), on onnxruntime-node.
- `ort-web-shim.mjs`: replaces transformers.js with onnxruntime-web WebAssembly, so no native binary is needed.
- `spell-numbers.mjs`: spells numbers before G2P (HeadTTS reads "186" as "one eight six").
- `samples.mjs`, `bench.mjs`, `bench-all.mjs`, `g2p-check.mjs`, `licenses.mjs`, `payload-size.mjs`: measurements.
- `runtime-info.mjs`: prints Node and Electron versions. To run any script under Kiro's own runtime, set
  `ELECTRON_RUN_AS_NODE=1` and start `Kiro.exe <script>`.
