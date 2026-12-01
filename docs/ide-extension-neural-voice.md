# IDE extension 0.5.0: neural English voice and Demo mode

Version 0.5.0 adds an opt-in neural English voice and a Demo mode. The default
is unchanged: shorts are read by the system voices through the webview's
`speechSynthesis`. The approach comes from the spike in
[`tts-spike-headtts.md`](tts-spike-headtts.md).

## Design

- **Where it runs.** HeadTTS 1.4.0 (English G2P with the CMU dictionary, word
  timestamps) drives Kokoro-82M q8 on onnxruntime-web 1.31.1 WebAssembly in a
  Node child process of the extension host. The webview cannot run it (its CSP
  forbids `wasm-unsafe-eval`, and every webview would load its own 700 MB copy).
  No native binary, so one universal `.vsix` works on every platform (about
  4.5 MB zipped more). The runner is the workspace package
  `packages/tts-runner` (`runner.mjs`, `ort-web-shim.mjs`); the host side is
  `apps/ide-extension/src/host/tts/`.
- **Process.** `TtsClient` starts the host's own executable as Node
  (`ELECTRON_RUN_AS_NODE=1`) with an IPC channel, on the first job, one job at a
  time, and stops it after 60 s without work. Measured on the spike machine:
  about 1.3 s to load, about 5 s per 160-character line, about 730 MB RAM.
- **When audio is made.** After a short is stored (AI or template) and when a
  window asks for the audio of a short that has none (`audioRequest`), an
  English board gets one job per beat in the background. Hooks never run
  synthesis and the Kiro chat is never blocked. A story whose synthesis fails
  is not retried in the same session.
- **Playback.** The host posts `audio { storyId, audio }` only when every beat
  of the short has audio made for the short's current narration and persona.
  The webview decodes it once (`decodeAudioData`), sizes each beat to its audio
  (`buildStoryTimeline`, lead 6 frames, tail 18, at most 450 frames per beat)
  and syncs the karaoke captions to the real word times (the narration's own
  words are shown when the counts match, so digits stay digits). The buffer
  plays on a `voice` bus; the music bed ducks while it plays. While the audio is
  not ready, when the Web Audio context is still suspended before a user
  gesture, when the rail switched to another persona, and for Turkish and
  Spanish, the system voice plays as before.
- **Persona voices (chosen after listening).** crypt-keeper `bm_george` at 0.9,
  mad-scientist `am_puck` at 1.1, ghost `af_nicole` at 0.92.

## Consent and the network exception

The setup screen has "Neural English voice (~90 MB)", off by default. Its text
names the size, the host (huggingface.co), the model (Kokoro-82M, Apache-2.0),
that it runs offline afterwards and that turning it off deletes the model.
Nothing downloads until the user presses Save.

This is the single exception to "the extension makes no network calls of its
own" (`.kiro/steering/product.md`, `ide-extension.md`):

- Host and revision: `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/dd4401a9add81ac692d20e240d22ec9dda82cc29/`
  (`model-spec.ts`). The repository is public; no token.
- Files (about 90 MB): `onnx/model_quantized.onnx` (88 MiB), `tokenizer.json` and
  the voices `bm_george`, `am_puck`, `af_nicole`. Each has a pinned SHA-256.
- `model-download.ts` writes `.part` files, checks the hash, renames, then writes
  `ready.json`. Any error or a cancel from the progress notification removes the
  partial folder. The request carries no repository content.
- Target: `<globalStorage>/tts/model/`. Turning the option off (Save) stops the
  runner and deletes `<globalStorage>/tts/`. A failed download writes the option
  back to off and the setup screen shows the reason. Editing the setting by hand
  never downloads.
- `test/source-guard.test.ts` rejects network APIs everywhere in `src/` (now also
  `http(s).get/request`, `net.connect` and the `http`, `https`, `net`, `tls`
  imports), allows `fetch` only in `host/tts/model-download.ts` and checks that
  `huggingface.co` appears in code only in `model-spec.ts`.

## Cache format

`<globalStorage>/shorts-audio/<story id>/`:

| File | Content |
| --- | --- |
| `<beat>.wav` | mono, 16-bit PCM, 24 kHz (the model's native rate) |
| `<beat>.words.json` | `{ "v": 1, "words": [{ "word": string, "startMs": number, "endMs": number }] }` |
| `meta.json` | `{ "v": 1, "key": string }`, the cache's own (hash of the narration, voice, speed and pronunciation table) |

The demo pack uses the same wav and words.json files (`audio/<story id>/<beat>.*`)
and has no `meta.json`. Audio whose key does not match the short is ignored and
remade.

## Pronunciation fixes

- **Numbers.** HeadTTS reads 100 to 999 digit by digit and 1001 to 1999 like
  years, so `speech-input.ts` spells whole numbers out as `speech` items whose
  subtitle keeps the digits. Tens and ones are joined with a space ("ninety
  three"), not a hyphen: the dictionary has no "ninety-three" and read it as
  "nin-eh-tee".
- **Override table.** `PRONUNCIATIONS` maps a word to phonemes of the model; the
  word becomes a `phonetic` item with the original word as subtitle. It fixes
  "hummed" (`hˈʌmd`; the dictionary lacks it, and the letter rules read
  "hum-med") and the same pattern in "strummed", "trimmed", "skimmed", "dimmed".
  Add a word after listening to it. Changing the table changes the cache key.
- "Kiro" already sounds right and is left to the dictionary rules.

## Demo mode

Command "Kiro Shorts: Demo Mode (Bundled Shorts)", the setup screen's "Try demo
mode" button, and the banner's "Exit demo". No Kiro CLI, no credits, no download.

- The pack is `showcase/demo-pack/` in the repository and `demo-pack/` in the
  `.vsix`: `manifest.json` `{ "v": 1, "shorts": [{ "storyId", "file": "shorts/<storyId>.json" }] }`,
  the StoredShort records, and the audio above. The packaging step
  (`build/stage-extras.ts`) copies it when it exists.
- While the mode is on, the feed lists the demo cards and the channel lists the
  demo entries (folder "Demo", never local). Star, delete, watched and "Narrate
  in Kiro chat" are ignored for demo stories, and nothing is written to the
  user's short cache, mark files or audio cache.
- Without a pack the host shows a warning ("this install has no demo pack") and
  the mode stays off.

## Tests

- Unit tests with fakes: `speech-input`, `tts-client`, `audio-cache`,
  `neural-voice`, `model-download`, `neural-setup`, `demo-mode`, `stage-extras`,
  the message guards, the timeline and `useStoryAudio` with neural audio.
- `test/tts-e2e.test.ts` runs the real model. It is skipped unless
  `KIRO_SHORTS_TTS_DOWNLOAD=1` (downloads the model into a temp folder) or
  `KIRO_SHORTS_TTS_MODEL_DIR=<dir>` is set. Run it with
  `KIRO_SHORTS_TTS_DOWNLOAD=1 pnpm --filter @kiro-shorts/ide-extension exec vitest run test/tts-e2e.test.ts`.
  The test stages the runner exactly as the `.vsix` ships it (`tts/lib`, no
  `node_modules`) before it starts it.

## Manual checklist in Kiro IDE

1. Install the `.vsix`. With the option off, a short plays with the system voice
   exactly as in 0.4.0.
2. Open Settings (gear), tick "Neural English voice (~90 MB)", press Save. A
   progress notification downloads the model once.
3. Make a new English short. After a few seconds of background synthesis,
   replaying it plays the neural voice with captions that follow the spoken words.
4. Set the narration language to Turkish and make a short: it still uses the
   system voice.
5. Untick the option and Save: the model folder is deleted and shorts use the
   system voice again.
6. Run "Kiro Shorts: Demo Mode" (or "Try demo mode" on the setup screen): the
   feed and the channel show the demo shorts with the neural voice, no download
   happens, and "Exit demo" returns to your own shorts.
