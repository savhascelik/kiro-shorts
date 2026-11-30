export {
  COMPOSITION_DEFAULTS,
  GENERATOR_NAME,
  HOOK_ACTION_TYPES,
  AUDIO_SRC_PATTERN,
  MAX_NARRATION_LENGTH,
  PERSONAS,
  REEL_KINDS,
  REEL_MODES,
  SCENE_KINDS,
  SCHEMA_VERSION,
} from "./types.js";
export type {
  CodeStep,
  Composition,
  HookActionType,
  Persona,
  Reel,
  ReelFeedManifest,
  ReelKind,
  ReelMode,
  Scene,
  SceneKind,
} from "./types.js";
export {
  CODE_STEP_KEYS,
  COMPOSITION_KEYS,
  MANIFEST_KEYS,
  REEL_KEYS,
  SCENE_KEYS,
  SCENE_REQUIRED_KEYS,
} from "./keys.js";
export { DEFAULT_LANGUAGE, LANGUAGE_TABLE, languageForPath } from "./language-table.js";
export { serializeReelFeed } from "./serialize.js";
export { parseReelFeedJson, validateReelFeed } from "./validate.js";
export type { ValidateResult } from "./validate.js";
export { MAX_VALIDATION_ERRORS, escapePointerToken } from "./validate-core.js";
export type { ValidationError, ValidationErrorCode } from "./validate-core.js";
