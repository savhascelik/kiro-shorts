// The scene vocabulary as prompt lines for the narrator, generated from
// vocabulary.ts so the prompt never drifts from what the validator accepts.
import {
  ACTIONS,
  CAMERA_MOVES,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  MAX_CAST,
  MAX_CUE_DURATION,
  MAX_CUE_FRAME,
  MAX_EFFECTS,
  MAX_HEADLINE_CHARS,
  MAX_LABEL_CHARS,
  MAX_PROPS,
  MAX_SHOTS,
  POSITIONS,
  PROP_KINDS,
  SET_IDS,
  STAT_PROPS,
  STATS,
  TRANSITION_EFFECTS,
} from "./vocabulary";
const list = (values: readonly string[]): string => values.map((value) => `"${value}"`).join(", ");
/** One line per vocabulary list and limit of the scene language. */
export function sceneVocabularyLines(): string[] {
  return [
    `- A shot is { "set", "camera", "cast", "props", "effects", "headline" }; at most ${MAX_SHOTS} shots.`,
    `- set: ${list(SET_IDS)}.`,
    `- camera: { "move", "from", "durationInFrames" }; move: ${list(CAMERA_MOVES)}.`,
    `- cast: 0 to ${MAX_CAST} of { "who", "at", "enter", "action", "expression", "from" }, each who and each at at most once per shot.`,
    `- who: ${list(CAST_IDS)}. at: ${list(POSITIONS)}. enter: ${list(ENTRANCES)}.`,
    `- action: ${list(ACTIONS)}.`,
    `- expression: ${list(EXPRESSIONS)}.`,
    `- props: 0 to ${MAX_PROPS} of { "kind", "at", "from", "stat", "label" }; kind: ${list(PROP_KINDS)}.`,
    `- stat: ${list(STATS)}; required for ${list(STAT_PROPS)}, null for every other prop.`,
    `- effects: 0 to ${MAX_EFFECTS} of { "kind", "from", "durationInFrames" }; kind: ${list(EFFECT_KINDS)}.`,
    `- ${list(TRANSITION_EFFECTS)} are transitions into the shot: place them at "from" 0.`,
    `- from: an integer frame from 0 to ${MAX_CUE_FRAME} after the beat starts (30 frames per second); durationInFrames: an integer from 1 to ${MAX_CUE_DURATION}.`,
    `- label: null or 1 to ${MAX_LABEL_CHARS} characters; headline: null or 1 to ${MAX_HEADLINE_CHARS} characters. Only letters, digits, spaces and . , ! ? ' - in both.`,
  ];
}
