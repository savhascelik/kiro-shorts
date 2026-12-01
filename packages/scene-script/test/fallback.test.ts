import { describe, expect, it } from "vitest";
import { CAST_IDS, fallbackSceneScript, fallbackShot, isSceneScript, mergeShots, type FallbackContext, type Shot } from "../src/index";
const CTX: FallbackContext = {
  seed: "100-s1",
  narrator: "mad-scientist",
  mood: "triumphant",
  beats: ["hook", "work", "code", "result"],
  workflow: true,
  testsPassed: 3,
  testsFailed: 0,
};
const SEEDS = Array.from({ length: 20 }, (_, i) => `story-${i}`);
const scripts = (ctx: Partial<FallbackContext> = {}) => SEEDS.map((seed) => fallbackSceneScript({ ...CTX, ...ctx, seed }));
const values = <T>(pick: (shots: Shot[]) => T | undefined, ctx: Partial<FallbackContext> = {}): Set<T> =>
  new Set(scripts(ctx).map((script) => pick(script.shots)).filter((value): value is T => value !== undefined));
describe("fallbackSceneScript", () => {
  it("is deterministic and valid", () => {
    const script = fallbackSceneScript(CTX);
    expect(fallbackSceneScript({ ...CTX, beats: [...CTX.beats] })).toEqual(script);
    expect(script.seed).toBe("100-s1");
    expect(isSceneScript(script, CTX.beats)).toBe(true);
  });
  it("varies across stories: 20 seeds give at least 10 distinct scripts", () => {
    const distinct = new Set(scripts().map((script) => JSON.stringify(script.shots)));
    expect(distinct.size).toBeGreaterThanOrEqual(10);
  });
  it("never puts neighbouring shots on the same set, and every script is valid", () => {
    const beats: FallbackContext["beats"] = ["hook", "work", "work", "code", "code", "result"];
    for (const narrator of CAST_IDS) {
      for (const script of scripts({ narrator, beats })) {
        expect(isSceneScript(script, beats)).toBe(true);
        script.shots.slice(1).forEach((shot, i) => expect(shot.set).not.toBe(script.shots[i]?.set));
      }
    }
  });
  it("shows the code window in the code beat's shot", () => {
    const shots = fallbackSceneScript(CTX).shots;
    expect(shots[2]?.props.some((prop) => prop.kind === "code-window")).toBe(true);
    expect(shots.filter((shot) => shot.props.some((prop) => prop.kind === "code-window"))).toHaveLength(1);
    expect(values((all) => all[2]?.camera.move)).toEqual(new Set(["static", "drift"]));
  });
  it("opens with the narrator entering at the centre, sometimes through a transition", () => {
    const hook = fallbackSceneScript(CTX).shots[0];
    expect(hook?.cast[0]).toMatchObject({ who: "mad-scientist", at: "center", action: "talk", expression: "happy" });
    expect(values((all) => all[0]?.camera.move)).toEqual(new Set(["push-in", "zoom-punch", "drift"]));
    expect(values((all) => all[0]?.cast[0]?.enter)).toEqual(new Set(["pop", "walk-in", "drop"]));
    expect(values((all) => all[0]?.cast[0]?.enter, { narrator: "ghost" })).toEqual(new Set(["rise", "fade"]));
    expect(values((all) => all[0]?.effects[0]?.kind ?? "none")).toEqual(new Set(["none", "flash", "iris"]));
    for (const script of scripts()) for (const cue of script.shots[0]?.effects ?? []) expect(cue.from).toBe(0);
  });
  it("works with a camera move and an action that suit the narrator", () => {
    expect(values((all) => all[1]?.camera.move)).toEqual(new Set(["pan-left", "pan-right", "whip-pan", "tilt-up"]));
    expect(values((all) => all[1]?.cast[0]?.action)).toEqual(new Set(["type", "mix"]));
    expect(values((all) => all[1]?.cast[0]?.action, { narrator: "crypt-keeper" })).toEqual(new Set(["dig", "read"]));
    expect(values((all) => all[1]?.cast[0]?.action, { narrator: "ghost" })).toEqual(new Set(["read", "float"]));
  });
  it("counts steps for a workflow run and turns for a session", () => {
    const stats = (workflow: boolean) => fallbackSceneScript({ ...CTX, workflow }).shots[1]?.props.map((prop) => prop.stat);
    expect(stats(true)).toEqual(["files", "steps"]);
    expect(stats(false)).toEqual(["files", "turns"]);
  });
  it("buries failed tests under a tombstone and celebrates passed tests", () => {
    const failed = fallbackSceneScript({ ...CTX, testsFailed: 1 }).shots[3];
    expect(failed?.props.map((prop) => prop.kind)).toEqual(["tombstone", "bug"]);
    expect(failed?.props[0]?.stat).toBe("tests-failed");
    expect(failed?.cast[0]?.expression).toBe("worried");
    expect(failed?.effects[0]?.kind).toBe("lightning");
    expect(values((all) => all[3]?.cast[0]?.action, { testsFailed: 1 })).toEqual(new Set(["shrug", "facepalm"]));
    const passed = fallbackSceneScript(CTX).shots[3];
    expect(passed?.props.map((prop) => prop.kind)).toEqual(["test-tube", "checkmark"]);
    expect(passed?.effects[0]?.kind).toBe("confetti");
    expect(values((all) => all[3]?.cast[0]?.action)).toEqual(new Set(["cheer", "dance"]));
    const none = fallbackSceneScript({ ...CTX, testsPassed: 0 }).shots[3];
    expect(none?.props.map((prop) => prop.stat)).toEqual(["added", "removed", null]);
    expect(none?.camera.move).toBe("pull-out");
  });
  it("adds bats to the ending of an eerie story", () => {
    expect(fallbackSceneScript({ ...CTX, mood: "eerie" }).shots[3]?.effects.map((cue) => cue.kind)).toEqual(["confetti", "bats"]);
    expect(fallbackSceneScript(CTX).shots[3]?.effects.map((cue) => cue.kind)).toEqual(["confetti"]);
  });
  it("picks the set from the narrator's pool", () => {
    const sets = (narrator: FallbackContext["narrator"]) => [...new Set(scripts({ narrator }).flatMap((script) => script.shots.map((shot) => shot.set)))].sort();
    expect(sets("ghost")).toEqual(["bell-tower", "haunted-hall", "library"]);
    expect(sets("crypt-keeper")).toEqual(["bell-tower", "crypt", "graveyard", "haunted-hall"]);
    expect(sets("mad-scientist")).toEqual(["lab", "pumpkin-patch", "server-room"]);
  });
  it("keeps the seed within its limit", () => {
    expect(isSceneScript(fallbackSceneScript({ ...CTX, seed: "x".repeat(300) }), CTX.beats)).toBe(true);
    expect(fallbackSceneScript({ ...CTX, seed: "" }).seed).toBe("kiro-shorts");
  });
});
describe("fallbackShot", () => {
  it("matches the script's own shot and avoids a given previous set", () => {
    const script = fallbackSceneScript(CTX);
    CTX.beats.forEach((beat, index) => expect(fallbackShot(beat, CTX, index)).toEqual(script.shots[index]));
    for (const seed of SEEDS) {
      const ctx = { ...CTX, seed };
      expect(fallbackShot("work", ctx, 1, "lab").set).not.toBe("lab");
    }
  });
});
describe("mergeShots", () => {
  it("replaces null shots with the beat's fallback shot", () => {
    const fallback = fallbackSceneScript(CTX);
    const own = { ...fallback.shots[1]!, headline: "Own shot" };
    const merged = mergeShots([null, own, null, null], CTX);
    expect(merged.shots).toEqual([fallback.shots[0], own, fallback.shots[2], fallback.shots[3]]);
    expect(isSceneScript(merged, CTX.beats)).toBe(true);
  });
  it("never puts a fallback shot on the set of the narrator's shot before it", () => {
    const fallback = fallbackSceneScript(CTX);
    for (const set of ["lab", "server-room", "pumpkin-patch"] as const) {
      const own = { ...fallback.shots[0]!, set };
      for (const seed of SEEDS) expect(mergeShots([own, null, null, null], { ...CTX, seed }).shots[1]?.set).not.toBe(set);
    }
  });
});
