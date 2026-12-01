import { describe, expect, it } from "vitest";
import { CAST_IDS, fallbackSceneScript, isSceneScript, mergeShots, type FallbackContext } from "../src/index";
const CTX: FallbackContext = {
  seed: "100-s1",
  narrator: "mad-scientist",
  mood: "triumphant",
  beats: ["hook", "work", "code", "result"],
  workflow: true,
  testsPassed: 3,
  testsFailed: 0,
};
describe("fallbackSceneScript", () => {
  it("is deterministic and valid", () => {
    const script = fallbackSceneScript(CTX);
    expect(fallbackSceneScript({ ...CTX, beats: [...CTX.beats] })).toEqual(script);
    expect(script.seed).toBe("100-s1");
    expect(isSceneScript(script, CTX.beats)).toBe(true);
  });
  it("shows the code window in the code beat's shot", () => {
    const shots = fallbackSceneScript(CTX).shots;
    expect(shots[2]?.props.some((prop) => prop.kind === "code-window")).toBe(true);
    expect(shots.filter((shot) => shot.props.some((prop) => prop.kind === "code-window"))).toHaveLength(1);
  });
  it("opens with the narrator entering under a push-in", () => {
    const hook = fallbackSceneScript(CTX).shots[0];
    expect(hook?.camera.move).toBe("push-in");
    expect(hook?.cast[0]).toMatchObject({ who: "mad-scientist", at: "center", enter: "pop", action: "talk", expression: "happy" });
    expect(fallbackSceneScript({ ...CTX, narrator: "ghost" }).shots[0]?.cast[0]?.enter).toBe("rise");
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
    const passed = fallbackSceneScript(CTX).shots[3];
    expect(passed?.props.map((prop) => prop.kind)).toEqual(["test-tube", "checkmark"]);
    expect(passed?.effects[0]?.kind).toBe("confetti");
    const none = fallbackSceneScript({ ...CTX, testsPassed: 0 }).shots[3];
    expect(none?.props.map((prop) => prop.stat)).toEqual(["added", "removed", null]);
    expect(none?.camera.move).toBe("pull-out");
  });
  it("picks the set by narrator", () => {
    const sets = (narrator: FallbackContext["narrator"]) =>
      new Set(Array.from({ length: 20 }, (_, i) => fallbackSceneScript({ ...CTX, narrator, seed: `s${i}` }).shots.map((shot) => shot.set)).flat());
    expect([...sets("ghost")]).toEqual(["library"]);
    expect([...sets("crypt-keeper")].sort()).toEqual(["crypt", "graveyard"]);
    expect([...sets("mad-scientist")].sort()).toEqual(["lab", "server-room"]);
    expect(CAST_IDS).toHaveLength(3);
  });
  it("keeps the seed within its limit", () => {
    expect(isSceneScript(fallbackSceneScript({ ...CTX, seed: "x".repeat(300) }), CTX.beats)).toBe(true);
    expect(fallbackSceneScript({ ...CTX, seed: "" }).seed).toBe("kiro-shorts");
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
});
