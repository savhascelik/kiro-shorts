// The director's guide: compact advice that helps the narrator direct
// varied, readable shots with the scene vocabulary. It only advises; the
// validator stays the rule. Every quoted word is a vocabulary value or a
// cue key, so the guide never suggests something the validator rejects.
import { MOODS, SET_IDS, TRANSITION_EFFECTS, type Mood, type SetId } from "./vocabulary";
/** The moods each set suits. */
export const SET_MOODS: Readonly<Record<SetId, readonly Mood[]>> = {
  lab: ["triumphant", "playful"],
  crypt: ["eerie", "calm"],
  graveyard: ["eerie"],
  library: ["calm", "eerie"],
  "server-room": ["triumphant", "calm"],
  "pumpkin-patch": ["playful", "triumphant"],
  "haunted-hall": ["eerie", "playful"],
  "bell-tower": ["triumphant", "eerie"],
};
const list = (values: readonly string[], last = "or"): string => {
  const quoted = values.map((value) => `"${value}"`);
  return quoted.length < 2 ? quoted.join("") : `${quoted.slice(0, -1).join(", ")} ${last} ${quoted[quoted.length - 1] ?? ""}`;
};
/** The sets that suit `mood`, in vocabulary order. */
export function setsForMood(mood: Mood): SetId[] {
  return SET_IDS.filter((set) => SET_MOODS[set].includes(mood));
}
/** The director's guide as prompt lines (at most 14). */
export function directorGuideLines(): string[] {
  const moods = MOODS.map((mood) => `${mood}: ${list(setsForMood(mood))}`).join("; ");
  return [
    `- Sets by mood: ${moods}.`,
    `- Camera rhythm: hook ${list(["push-in", "zoom-punch", "drift"])}; work ${list(["pan-left", "pan-right", "whip-pan", "tilt-up"])}; code ${list(["static", "drift"])}; result ${list(["pull-out", "push-in"])}, or "shake" when tests failed.`,
    "- Never use the same camera move in two shots in a row.",
    '- The narrator leads every shot: it talks, works or reacts. At most one cameo by another persona per short.',
    '- Cast at "left" and "right" face the middle of the stage. The "code" shot has at most two cast members, at the sides, so the code stays clear.',
    `- Opening: the narrator enters with ${list(["pop", "walk-in", "drop", "rise", "fade"])}, a ${list(TRANSITION_EFFECTS)} at "from" 0, and a short teasing headline.`,
    '- Ending when tests passed: "cheer" or "dance" with "confetti" or "sparks".',
    '- Ending when tests failed: "shrug" or "facepalm" with a "tombstone" (stat "tests-failed") and "lightning".',
    '- Otherwise end with a "wave" goodbye and a "checkmark".',
    "- Never use the same set in two shots in a row.",
    '- Stagger the "from" of cues between 0 and 40 so things appear one after another.',
    '- Give stat props a short "label" of one or two plain words, or null: the video shows the number with its unit.',
    '- Eerie moments: "bats", "fog" or "lightning". The lab: "bubbles". Around the code window: "glow".',
  ];
}
