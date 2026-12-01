import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  CAMERA_MOVES,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  POSITIONS,
  PROP_KINDS,
  SET_IDS,
  STAT_PROPS,
  STATS,
  isSceneScript,
  isSceneText,
  shotIssues,
  validateShot,
  validateShots,
  type BeatKind,
  type Shot,
} from "../src/index";
const safe = (): boolean => true;
const SHOT: Shot = {
  set: "lab",
  camera: { move: "push-in", from: 0, durationInFrames: 90 },
  cast: [{ who: "mad-scientist", at: "center", enter: "pop", action: "talk", expression: "happy", from: 0 }],
  props: [{ kind: "stat-counter", at: "right", from: 10, stat: "files", label: "Files" }],
  effects: [{ kind: "sparks", from: 5, durationInFrames: 60 }],
  headline: "It lives!",
};
const CODE_SHOT: Shot = { ...SHOT, props: [{ kind: "code-window", at: "center", from: 0, stat: null, label: null }] };
const BEATS: BeatKind[] = ["hook", "work", "code", "result"];
const withProp = (prop: object): unknown => ({ ...SHOT, props: [prop] });
describe("validateShot", () => {
  it("accepts a valid shot and returns a copy", () => {
    const shot = validateShot(SHOT, "hook", safe);
    expect(shot).toEqual(SHOT);
    expect(shot).not.toBe(SHOT);
    expect(validateShot(CODE_SHOT, "code", safe)).toEqual(CODE_SHOT);
  });
  it("accepts every vocabulary value", () => {
    for (const set of SET_IDS) expect(validateShot({ ...SHOT, set }, "work", safe)).not.toBeNull();
    for (const move of CAMERA_MOVES) expect(validateShot({ ...SHOT, camera: { ...SHOT.camera, move } }, "work", safe)).not.toBeNull();
    const cue = SHOT.cast[0]!;
    for (const who of CAST_IDS) expect(validateShot({ ...SHOT, cast: [{ ...cue, who }] }, "work", safe)).not.toBeNull();
    for (const at of POSITIONS) expect(validateShot({ ...SHOT, cast: [{ ...cue, at }] }, "work", safe)).not.toBeNull();
    for (const enter of ENTRANCES) expect(validateShot({ ...SHOT, cast: [{ ...cue, enter }] }, "work", safe)).not.toBeNull();
    for (const action of ACTIONS) expect(validateShot({ ...SHOT, cast: [{ ...cue, action }] }, "work", safe)).not.toBeNull();
    for (const expression of EXPRESSIONS) expect(validateShot({ ...SHOT, cast: [{ ...cue, expression }] }, "work", safe)).not.toBeNull();
    for (const kind of PROP_KINDS) {
      const stat = STAT_PROPS.includes(kind) ? "files" : null;
      expect(validateShot(withProp({ kind, at: "left", from: 0, stat, label: null }), "code", safe)).not.toBeNull();
    }
    for (const stat of STATS) expect(validateShot(withProp({ kind: "file-stack", at: "left", from: 0, stat, label: null }), "work", safe)).not.toBeNull();
    for (const kind of EFFECT_KINDS) expect(validateShot({ ...SHOT, effects: [{ kind, from: 0, durationInFrames: 1 }] }, "work", safe)).not.toBeNull();
  });
  it("accepts frame and duration bounds, an empty shot and a null headline", () => {
    expect(validateShot({ ...SHOT, camera: { move: "static", from: 300, durationInFrames: 300 } }, "work", safe)).not.toBeNull();
    expect(validateShot({ ...SHOT, cast: [], props: [], effects: [], headline: null }, "work", safe)).not.toBeNull();
  });
  it("rejects each broken rule", () => {
    const cue = SHOT.cast[0]!;
    const bad: unknown[] = [
      { ...SHOT, extra: 1 },
      { ...SHOT, camera: { ...SHOT.camera, speed: 2 } },
      { ...SHOT, set: "beach" },
      { ...SHOT, camera: { ...SHOT.camera, move: "zoom" } },
      { ...SHOT, cast: [{ ...cue, action: "moonwalk" }] },
      { ...SHOT, camera: { ...SHOT.camera, from: 301 } },
      { ...SHOT, camera: { ...SHOT.camera, from: 1.5 } },
      { ...SHOT, camera: { ...SHOT.camera, durationInFrames: 0 } },
      { ...SHOT, effects: [{ kind: "fog", from: 0, durationInFrames: 301 }] },
      { ...SHOT, cast: [cue, { ...cue, at: "left" }] },
      { ...SHOT, cast: [cue, { ...cue, who: "ghost" }] },
      { ...SHOT, cast: [cue, { ...cue, who: "ghost", at: "left" }, { ...cue, who: "crypt-keeper", at: "right" }, cue] },
      withProp({ kind: "stat-counter", at: "left", from: 0, stat: null, label: null }),
      withProp({ kind: "test-tube", at: "left", from: 0, stat: "lines", label: null }),
      withProp({ kind: "bug", at: "left", from: 0, stat: "files", label: null }),
      withProp({ kind: "scroll", at: "left", from: 0, stat: null, label: "src/index" }),
      withProp({ kind: "scroll", at: "left", from: 0, stat: null, label: "visit http site" }),
      withProp({ kind: "scroll", at: "left", from: 0, stat: null, label: "a label that is far too long" }),
      { ...SHOT, headline: "<b>hi</b>" },
      { ...SHOT, headline: "" },
      { ...SHOT, props: [1, 2, 3, 4, 5].map(() => SHOT.props[0]) },
      null,
      [],
      "shot",
    ];
    expect(bad.map((value, index) => [index, validateShot(value, "code", safe)]).filter(([, shot]) => shot !== null)).toEqual([]);
  });
  it("allows one code window, only in the code beat's shot", () => {
    expect(validateShot(CODE_SHOT, "hook", safe)).toBeNull();
    expect(validateShot(CODE_SHOT, "result", safe)).toBeNull();
    const two = { ...CODE_SHOT, props: [CODE_SHOT.props[0], { ...CODE_SHOT.props[0], at: "left" }] };
    expect(validateShot(two, "code", safe)).toBeNull();
  });
  it("applies the injected text check to labels and headlines", () => {
    expect(validateShot(SHOT, "hook", (text) => text !== "It lives!")).toBeNull();
    expect(validateShot(SHOT, "hook", (text) => text !== "Files")).toBeNull();
  });
});
describe("isSceneText", () => {
  it("allows Turkish and Spanish letters and plain punctuation only", () => {
    expect(isSceneText("Testler geçti, şahane!", 40)).toBe(true);
    expect(isSceneText("¿Qué pasó?", 40)).toBe(false);
    expect(isSceneText("Qué pasó, año nuevo", 40)).toBe(true);
    expect(isSceneText("a/b", 40)).toBe(false);
    expect(isSceneText("   ", 40)).toBe(false);
    expect(isSceneText(" padded", 40)).toBe(false);
    expect(isSceneText("abc", 2)).toBe(false);
  });
});
describe("validateShots and isSceneScript", () => {
  const shots = [SHOT, SHOT, CODE_SHOT, SHOT];
  it("keeps valid shots and nulls invalid ones", () => {
    expect(validateShots(shots, { beats: BEATS, isSafeText: safe })).toEqual(shots);
    expect(validateShots([SHOT, CODE_SHOT, CODE_SHOT, SHOT], { beats: BEATS, isSafeText: safe })).toEqual([SHOT, null, CODE_SHOT, SHOT]);
  });
  it("is null for the wrong shot count or a non-array", () => {
    expect(validateShots([SHOT, SHOT], { beats: BEATS, isSafeText: safe })).toBeNull();
    expect(validateShots({ 0: SHOT }, { beats: BEATS, isSafeText: safe })).toBeNull();
    expect(validateShots([], { beats: [], isSafeText: safe })).toBeNull();
  });
  it("checks the script envelope", () => {
    expect(isSceneScript({ v: 1, seed: "s1", shots }, BEATS)).toBe(true);
    expect(isSceneScript({ v: 2, seed: "s1", shots }, BEATS)).toBe(false);
    expect(isSceneScript({ v: 1, seed: "", shots }, BEATS)).toBe(false);
    expect(isSceneScript({ v: 1, seed: "x".repeat(121), shots }, BEATS)).toBe(false);
    expect(isSceneScript({ v: 1, seed: "s1", shots, extra: true }, BEATS)).toBe(false);
    expect(isSceneScript({ v: 1, seed: "s1", shots: [SHOT, SHOT, SHOT, SHOT] }, BEATS)).toBe(true);
    expect(isSceneScript({ v: 1, seed: "s1", shots: [CODE_SHOT, SHOT, SHOT, SHOT] }, BEATS)).toBe(false);
    expect(isSceneScript({ v: 1, seed: "s1", shots: shots.slice(1) }, BEATS)).toBe(false);
  });
});
describe("requireCode", () => {
  const noCode = [SHOT, SHOT, SHOT, SHOT];
  it("rejects a code beat's shot without a code window only when required", () => {
    expect(validateShots(noCode, { beats: BEATS, isSafeText: safe, requireCode: true })).toEqual([SHOT, SHOT, null, SHOT]);
    expect(validateShots(noCode, { beats: BEATS, isSafeText: safe })).toEqual(noCode);
    expect(validateShots([SHOT, SHOT, CODE_SHOT, SHOT], { beats: BEATS, isSafeText: safe, requireCode: true })).toEqual([SHOT, SHOT, CODE_SHOT, SHOT]);
  });
  it("keeps isSceneScript lenient so v0.3 stored scripts still load", () => {
    expect(isSceneScript({ v: 1, seed: "s1", shots: noCode }, BEATS)).toBe(true);
  });
});
describe("shotIssues", () => {
  const ctx = { beats: BEATS, isSafeText: safe };
  const cue = SHOT.cast[0]!;
  it("is empty for valid shots", () => {
    expect(shotIssues([SHOT, SHOT, CODE_SHOT, SHOT], ctx)).toEqual([]);
  });
  it("names the path of each broken rule", () => {
    const broken = { ...SHOT, props: [{ kind: "x", at: "left", from: 0, stat: null, label: null }] };
    expect(shotIssues([SHOT, broken, CODE_SHOT, SHOT], ctx)).toEqual(['shots[1].props[0].kind: "x" is not in the vocabulary']);
    const many = { ...SHOT, set: "beach", camera: { ...SHOT.camera, from: 400 }, cast: [{ ...cue, action: "moonwalk" }] };
    expect(shotIssues([many, SHOT, CODE_SHOT, SHOT], ctx)).toEqual([
      'shots[0].set: "beach" is not in the vocabulary',
      "shots[0].camera.from: must be an integer from 0 to 300",
      'shots[0].cast[0].action: "moonwalk" is not in the vocabulary',
    ]);
  });
  it("echoes only short vocabulary-like words", () => {
    const issues = shotIssues([{ ...SHOT, set: "Visit my site at evil dot com" }, SHOT, CODE_SHOT, SHOT], ctx);
    expect(issues).toEqual(["shots[0].set: an invalid value is not in the vocabulary"]);
    const label = shotIssues([withProp({ kind: "scroll", at: "left", from: 0, stat: null, label: "src/index" }), SHOT, CODE_SHOT, SHOT], ctx);
    expect(label).toHaveLength(1);
    expect(label[0]).toMatch(/^shots\[0\]\.props\[0\]\.label: must be null/);
    expect(label[0]).not.toContain("src/index");
  });
  it("reports stat, key, uniqueness and code window rules", () => {
    const issues = shotIssues(
      [
        withProp({ kind: "tombstone", at: "left", from: 0, stat: null, label: null }),
        { ...SHOT, cast: [cue, { ...cue, at: "left" }] },
        { ...SHOT, cast: [cue, { ...cue, who: "ghost", at: "left" }] },
        CODE_SHOT,
      ],
      { ...ctx, requireCode: true },
    );
    expect(issues).toEqual([
      'shots[0].props[0].stat: is required for "tombstone"',
      "shots[1].cast: each who and each at may appear only once",
      'shots[2].props: the shot of the "code" beat needs exactly one "code-window"',
      'shots[3].props: "code-window" belongs only in the shot of the "code" beat',
    ]);
  });
  it("reports objects with other keys", () => {
    expect(shotIssues([{ ...SHOT, extra: 1 }, SHOT, CODE_SHOT, SHOT], ctx)).toEqual([
      "shots[0]: must be an object with exactly the keys set, camera, cast, props, effects, headline",
    ]);
  });
  it("reports a wrong count or a non-array", () => {
    expect(shotIssues([SHOT], ctx)).toEqual(["shots: must have 4 shots, one per beat, not 1"]);
    expect(shotIssues({ 0: SHOT }, ctx)).toEqual(["shots: must be an array of 4 shots, one per beat"]);
    expect(shotIssues([], { beats: [], isSafeText: safe })).toEqual(["shots: the storyboard must have 1 to 6 beats"]);
  });
  it("keeps at most 12 issues of at most 160 characters", () => {
    const bad = { set: 1, camera: 1, cast: [1, 2, 3], props: [1, 2, 3, 4], effects: [1, 2, 3], headline: 1 };
    const issues = shotIssues([bad, bad, bad, bad], ctx);
    expect(issues).toHaveLength(12);
    for (const issue of issues) expect(issue.length).toBeLessThanOrEqual(160);
  });
});
