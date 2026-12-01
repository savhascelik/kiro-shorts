// Synthetic data shared by the animated shot tests.
import type { Scene } from "@kiro-shorts/core-parser";
import type { CastCue, EffectCue, PropCue, SceneFacts, Shot } from "@kiro-shorts/scene-script";
/** Frames at which every library piece is drawn. */
export const FRAMES = [0, 15, 299] as const;
export const BEAT = 300;
export const SEED = "100-s1";
export const FACTS: SceneFacts = { files: 3, added: 40, removed: 6, steps: 5, turns: 2, testsPassed: 2, testsFailed: 1 };
export const SCENE: Scene = {
  kind: "code",
  durationInFrames: 90,
  path: "apps/ide-extension/src/recorder/event-record.ts",
  language: "typescript",
  narration: "Scene narration that the code window must not show.",
  before: { code: ["export const TEST = 1;"], startLine: 12 },
  after: { code: ["export const TEST_COMMAND = /vitest/;", "export const RUNS = 2;"], startLine: 12 },
};
export function castCue(overrides: Partial<CastCue> = {}): CastCue {
  return { who: "mad-scientist", at: "center", enter: "pop", action: "talk", expression: "happy", from: 0, ...overrides };
}
export function propCue(overrides: Partial<PropCue> = {}): PropCue {
  return { kind: "checkmark", at: "left", from: 0, stat: null, label: null, ...overrides };
}
export function effectCue(overrides: Partial<EffectCue> = {}): EffectCue {
  return { kind: "sparks", from: 0, durationInFrames: 300, ...overrides };
}
export function shotOf(overrides: Partial<Shot> = {}): Shot {
  return {
    set: "lab",
    camera: { move: "push-in", from: 0, durationInFrames: 300 },
    cast: [castCue()],
    props: [propCue(), propCue({ kind: "stat-counter", at: "right", from: 10, stat: "added" })],
    effects: [effectCue()],
    headline: null,
    ...overrides,
  };
}
