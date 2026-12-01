// The words of the scene language (v1): every value a scene script may use,
// and the limits the validator enforces. The prompt vocabulary is generated
// from these arrays, so the narrator is told exactly what is accepted.
/** The narrator personas, same ids as core-parser's PERSONAS. */
export const CAST_IDS = ["crypt-keeper", "mad-scientist", "ghost"] as const;
export type CastId = (typeof CAST_IDS)[number];
export const SET_IDS = [
  "lab",
  "crypt",
  "graveyard",
  "library",
  "server-room",
  "pumpkin-patch",
  "haunted-hall",
  "bell-tower",
] as const;
export type SetId = (typeof SET_IDS)[number];
export const CAMERA_MOVES = [
  "static",
  "push-in",
  "pull-out",
  "pan-left",
  "pan-right",
  "tilt-up",
  "shake",
  "whip-pan",
  "zoom-punch",
  "drift",
] as const;
export type CameraMove = (typeof CAMERA_MOVES)[number];
export const POSITIONS = ["left", "center", "right"] as const;
export type Position = (typeof POSITIONS)[number];
export const ENTRANCES = ["none", "walk-in", "pop", "fade", "rise", "drop"] as const;
export type Entrance = (typeof ENTRANCES)[number];
export const ACTIONS = [
  "idle",
  "talk",
  "point",
  "cheer",
  "shrug",
  "type",
  "mix",
  "dig",
  "float",
  "read",
  "wave",
  "facepalm",
  "dance",
] as const;
export type Action = (typeof ACTIONS)[number];
export const EXPRESSIONS = ["neutral", "happy", "smug", "worried", "shocked", "spooky"] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export const PROP_KINDS = [
  "code-window",
  "test-tube",
  "tombstone",
  "file-stack",
  "terminal",
  "checkmark",
  "bug",
  "scroll",
  "stat-counter",
  "pumpkin",
  "cauldron",
  "crystal-ball",
] as const;
export type PropKind = (typeof PROP_KINDS)[number];
/** Props that show a story number, so their `stat` is required; every other prop has `stat: null`. */
export const STAT_PROPS: readonly PropKind[] = ["stat-counter", "file-stack", "test-tube", "tombstone", "cauldron"];
export const STATS = ["files", "added", "removed", "steps", "turns", "tests-passed", "tests-failed"] as const;
export type Stat = (typeof STATS)[number];
export const EFFECT_KINDS = ["glow", "sparks", "fog", "lightning", "bubbles", "confetti", "bats", "flash", "iris"] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];
/** Effects that work as a transition into the shot: placed at `from: 0`, drawn without the fade-in. */
export const TRANSITION_EFFECTS: readonly EffectKind[] = ["flash", "iris"];
/** Same kinds as the storyboard beats. */
export const BEAT_KINDS = ["hook", "work", "code", "result"] as const;
export type BeatKind = (typeof BEAT_KINDS)[number];
/** Same moods as the storyboard. */
export const MOODS = ["triumphant", "eerie", "playful", "calm"] as const;
export type Mood = (typeof MOODS)[number];
export const SCENE_SCRIPT_VERSION = 1;
export const MAX_SHOTS = 6;
export const MAX_CAST = 3;
export const MAX_PROPS = 4;
export const MAX_EFFECTS = 3;
/** Cue start frames are integers from 0 to this, counted from the start of the shot's beat. */
export const MAX_CUE_FRAME = 300;
/** Cue durations are integers from 1 to this. */
export const MAX_CUE_DURATION = 300;
export const MAX_LABEL_CHARS = 24;
export const MAX_HEADLINE_CHARS = 40;
export const MAX_SEED_CHARS = 120;
