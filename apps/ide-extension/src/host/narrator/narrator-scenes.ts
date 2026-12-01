// The "Scenes" part of the narrator prompt (animated shorts): the narrator
// also directs one shot per beat with the scene language's vocabulary. The
// example shots are the deterministic script of the example storyboard, so
// the example always passes the validator. Pure.
import { fallbackSceneScript, sceneVocabularyLines, type Shot } from "@kiro-shorts/scene-script";
/** The rules and vocabulary lines of the Scenes section. */
export function sceneLines(): string[] {
  return [
    "Scenes:",
    '- Also direct the video: add "scenes", an array with exactly one shot per beat, in beat order.',
    "- Use only the vocabulary below. A shot with anything else is replaced by a built-in scene.",
    '- Code appears only through one "code-window" prop, and only in the shot of the "code" beat. The video shows the real code there.',
    '- Numbers appear only through a prop\'s "stat"; the video fills in the real number. Never write numbers, code, file names or paths in a label or headline.',
    "- Labels and the headline are a few short, plain words, or null.",
    ...sceneVocabularyLines(),
  ];
}
/** Example shots for the example storyboard's hook, work, code and result beats. */
export function exampleShots(): Shot[] {
  const shots = fallbackSceneScript({
    seed: "example",
    narrator: "mad-scientist",
    mood: "triumphant",
    beats: ["hook", "work", "code", "result"],
    workflow: true,
    testsPassed: 2,
    testsFailed: 0,
  }).shots;
  return shots.map((shot, index) => (index === shots.length - 1 ? { ...shot, headline: "It lives!" } : shot));
}
