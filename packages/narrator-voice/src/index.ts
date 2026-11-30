/**
 * Public API of @kiro-shorts/narrator-voice. Kokoro is deliberately not
 * exported here: only `cli.ts` loads it, through `voice.ts`.
 */
export { EXCLUDED_PATHSPECS, MAX_REPO_COMMITS, readGitLog, readKiroFiles, repoRoot } from "./repo-input.js";
export { REPO_FEED_SOURCE, buildRepoFeed } from "./repo-feed.js";
export type { RepoFeed } from "./repo-feed.js";
export { PERSONA_VOICES } from "./personas.js";
export type { PersonaVoice } from "./personas.js";
export { REEL_FPS, TAIL_FRAMES, clipFrames } from "./frames.js";
export { encodeWav16 } from "./wav.js";
export {
  MAX_NARRATED_SCENES_PER_REEL,
  MAX_SCENE_NARRATION,
  checkStoryboard,
  compareManifests,
  formatProblem,
} from "./structure-check.js";
export type { CheckProblem, CheckProblemCode } from "./structure-check.js";
export { clipFileName, referencedClips, voiceStoryboard } from "./voice-feed.js";
export type { SynthesizedClip, Synthesizer } from "./voice-feed.js";
