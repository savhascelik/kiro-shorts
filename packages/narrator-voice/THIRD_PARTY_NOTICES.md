# Third-party notices: @kiro-shorts/narrator-voice

This package is a private, unpublished development tool. It turns narration text into WAV files on the developer's machine. It is never bundled into `@kiro-shorts/web-studio` or shipped to browsers; only the WAV files it generates are committed.

The package's own source code is licensed under MIT, like the rest of kiro-shorts. At run time it loads the third-party components below, which keep their own licenses.

| Component | Used through | License |
| --- | --- | --- |
| kokoro-js | direct dependency | Apache-2.0 |
| Kokoro-82M model weights (`onnx-community/Kokoro-82M-v1.0-ONNX`), downloaded on first use | kokoro-js | Apache-2.0 |
| phonemizer (phonemizer.js) | kokoro-js | Apache-2.0 (package metadata) |
| eSpeak NG, compiled to WebAssembly inside phonemizer.js | phonemizer | GPL-3.0-or-later |
| @huggingface/transformers | kokoro-js | Apache-2.0 |
| onnxruntime-node, onnxruntime-web | @huggingface/transformers | MIT |
| sharp | @huggingface/transformers | Apache-2.0 |

## eSpeak NG (GPL-3.0)

eSpeak NG converts English text to phonemes before Kokoro synthesizes speech. Because eSpeak NG is licensed under the GNU General Public License version 3, this package is kept private and is not distributed. Anyone who publishes or redistributes a build that includes eSpeak NG must comply with the GPL-3.0, including providing its source code.

- eSpeak NG source: https://github.com/espeak-ng/espeak-ng
- phonemizer.js source: https://github.com/xenova/phonemizer.js
- License text: https://www.gnu.org/licenses/gpl-3.0.html

Generated audio files are output of the tool, not copies of these components.
