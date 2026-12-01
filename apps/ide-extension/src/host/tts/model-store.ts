// Where the neural voice model lives and whether it is complete. The model
// folder is `<global storage>/tts/model`; turning the voice off deletes the
// whole `<global storage>/tts` folder. A model counts as installed only when
// `ready.json` exists and every file has its pinned size.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { downloadModel, type DownloadOptions } from "./model-download";
import { MODEL_DIR_NAME, MODEL_FILES, type ModelFile } from "./model-spec";
export class ModelStore {
  private readonly root: string;
  constructor(globalStorage: string, private readonly files: readonly ModelFile[] = MODEL_FILES) {
    this.root = join(globalStorage, MODEL_DIR_NAME);
  }
  /** The folder the runner reads (onnx/, tokenizer.json, voices/). */
  dir(): string {
    return join(this.root, "model");
  }
  installed(): boolean {
    try {
      const marker: unknown = JSON.parse(readFileSync(join(this.dir(), "ready.json"), "utf8"));
      if (typeof marker !== "object" || marker === null) return false;
      return this.files.every((file) => statSync(join(this.dir(), file.path)).size === file.bytes);
    } catch {
      return false;
    }
  }
  /** Downloads the model unless it is installed already. */
  async install(options: DownloadOptions = {}): Promise<void> {
    if (this.installed()) return;
    rmSync(this.dir(), { recursive: true, force: true });
    mkdirSync(this.dir(), { recursive: true });
    await downloadModel(this.dir(), { files: this.files, ...options });
  }
  /** Deletes the model folder; true when something was there. */
  remove(): boolean {
    const had = existsSync(this.root);
    rmSync(this.root, { recursive: true, force: true });
    return had;
  }
}
