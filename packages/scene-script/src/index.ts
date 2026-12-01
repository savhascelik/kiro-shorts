// Public entry of @kiro-shorts/scene-script: the scene language (v1) of
// animated shorts. Zero dependencies, environment-neutral, never executes
// model output: a script is plain data checked against a fixed vocabulary.
export * from "./vocabulary";
export type { CameraCue, CastCue, EffectCue, PropCue, SceneFacts, SceneScript, Shot } from "./types";
export { isSceneText } from "./safe-text";
export {
  isSceneScript,
  MAX_ISSUE_CHARS,
  MAX_ISSUES,
  shotIssues,
  validateShot,
  validateShots,
  type SafeText,
  type ShotsContext,
} from "./validate";
export { fallbackSceneScript, fallbackShot, mergeShots, type FallbackContext } from "./fallback";
export { sceneVocabularyLines } from "./prompt-lines";
export { directorGuideLines, SET_MOODS, setsForMood } from "./director-guide";
