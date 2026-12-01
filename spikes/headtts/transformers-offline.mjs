// Loaded by HeadTTS's worker as its `transformersModule`. It re-exports
// transformers.js after switching it to offline mode: models load only from
// the local folder in HEADTTS_MODEL_ROOT, and remote downloads are refused.
// An extension would do the same, with the folder under globalStorageUri.
import { env } from "@huggingface/transformers";

const root = process.env.HEADTTS_MODEL_ROOT;
if (!root) throw new Error("HEADTTS_MODEL_ROOT is not set");
env.localModelPath = root.endsWith("/") || root.endsWith("\\") ? root : `${root}/`;
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useFSCache = false;

export * from "@huggingface/transformers";
