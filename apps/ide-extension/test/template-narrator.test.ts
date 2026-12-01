import { describe, expect, it } from "vitest";
import { buildDigest } from "../src/host/narrator/story-digest";
import { isSpeakable } from "../src/host/narrator/storyboard-parse";
import { personaLinesFor } from "../src/host/narrator/template-i18n";
import { TEMPLATE_LINES } from "../src/host/narrator/template-lines";
import { templateStoryboard } from "../src/host/narrator/template-narrator";
import type { StoryChanges } from "../src/host/story/story-changes";
import { isStoryboard, type Storyboard } from "../src/shared/storyboard";
import { CHANGES, STATS, codeScene, runStory, sessionStory } from "./fixtures/narrator-story";
const ctx = (storyId: string) => ({ storyId, memberIds: [storyId], language: "en" as const });
function expectSpeakable(board: Storyboard): void {
  expect(isStoryboard(board)).toBe(true);
  expect(board.beats.filter((beat) => !isSpeakable(beat.narration))).toEqual([]);
  expect(board.title.length).toBeGreaterThan(0);
  expect(board.title.length).toBeLessThanOrEqual(60);
  expect(board.title).not.toMatch(/[\r\n]/);
  expect(board.beats[0]?.kind).toBe("hook");
  expect(board.beats[board.beats.length - 1]?.kind).toBe("result");
}
const DOCS: StoryChanges = {
  files: [{ status: "M", path: ".kiro/steering/product.md", line: 3, added: 6, removed: 2 }],
  scenes: [],
};
describe("templateStoryboard", () => {
  it("narrates a run with failed tests as the Crypt Keeper", () => {
    const story = runStory();
    const board = templateStoryboard(story, buildDigest(story, CHANGES, STATS), ctx(story.id), "signed-out");
    expectSpeakable(board);
    expect(board).toMatchObject({ source: "template", model: null, persona: "crypt-keeper", mood: "triumphant", codeMoment: 0, fallbackReason: "signed-out" });
    expect(board.beats.map((beat) => beat.kind)).toEqual(["hook", "work", "code", "result"]);
    expect(board.beats[1]?.narration).toBe("6 workflow steps changed 2 files.");
    expect(board.beats[2]?.narration).toBe("The key moment is in the event record file.");
    expect(board.beats[3]?.narration.startsWith("270 lines in, 4 out. 1 test run failed.")).toBe(true);
  });
  it("narrates a docs-only session as the ghost", () => {
    const story = sessionStory("Rewrite product.md for the story feed.");
    const board = templateStoryboard(story, buildDigest(story, DOCS, { files: 1, added: 6, removed: 2 }), ctx(story.id), "no-ai");
    expectSpeakable(board);
    expect(board).toMatchObject({ persona: "ghost", mood: "calm", codeMoment: null, title: "Rewrite product.md for the story feed" });
    expect(board.beats.map((beat) => beat.kind)).toEqual(["hook", "work", "result"]);
    expect(board.beats[1]?.narration).toBe("1 prompt changed 1 file.");
  });
  it("narrates a code session with passing tests as the Mad Scientist", () => {
    const story = sessionStory("Add the `story` engine to e:\\repo\\src\\x.ts => {fast} https://x.dev", { passed: 2, failed: 0 });
    const board = templateStoryboard(story, buildDigest(story, CHANGES, STATS), ctx(story.id), "timeout");
    expectSpeakable(board);
    expect(board).toMatchObject({ persona: "mad-scientist", mood: "triumphant" });
    expect(board.beats[board.beats.length - 1]?.narration).toContain("The tests passed.");
  });
  it("marks a run with more failures than passes as eerie and a plain run as playful", () => {
    const failing = sessionStory("Fix the flaky test.", { passed: 1, failed: 3 });
    expect(templateStoryboard(failing, buildDigest(failing, CHANGES, STATS), ctx(failing.id), "failed").mood).toBe("eerie");
    const run = runStory();
    const quiet = { ...run, members: run.members.map((member) => ({ ...member, episode: { ...member.episode, testRuns: { passed: 0, failed: 0 } } })) };
    expect(templateStoryboard(quiet, buildDigest(quiet, CHANGES, STATS), ctx(run.id), "failed").mood).toBe("playful");
  });
  it("cuts a long title so every line fits", () => {
    const story = sessionStory("x".repeat(300));
    const changes: StoryChanges = { files: CHANGES.files, scenes: [codeScene("src/storyGroup.ts", ["a"], ["b"])] };
    const board = templateStoryboard(story, buildDigest(story, changes, STATS), ctx(story.id), "invalid-output");
    expectSpeakable(board);
    expect(board.beats[2]?.narration).toBe("The key moment is in the story group file.");
  });
  it("shows the prompt title on screen but never speaks the prompt", () => {
    const prompt = "sayfa tasarımı listeli çıktılar tıklanınca açılan short video şeklinde";
    for (const story of [sessionStory(prompt), runStory()]) {
      const board = templateStoryboard(story, buildDigest(story, CHANGES, STATS), ctx(story.id), "signed-out");
      expectSpeakable(board);
      const spoken = board.beats.map((beat) => beat.narration).join(" ");
      expect(spoken).not.toContain(board.title.replace(/…$/, ""));
      expect(spoken).not.toMatch(/[^\x20-\x7E]/);
    }
    const session = sessionStory(prompt);
    const board = templateStoryboard(session, buildDigest(session, CHANGES, STATS), ctx(session.id), "no-ai");
    expect(board.title.startsWith("sayfa tasarımı")).toBe(true);
    expect(board.beats[0]?.narration.endsWith("Here is what Kiro built with you.")).toBe(true);
  });
  it("narrates in Turkish when the narration language is tr", () => {
    const story = runStory();
    const board = templateStoryboard(story, buildDigest(story, CHANGES, STATS), { ...ctx(story.id), language: "tr" }, "signed-out");
    expectSpeakable(board);
    expect(board.language).toBe("tr");
    expect(board.beats[0]?.narration.endsWith("İşte bir Kiro workflow'unun kurdukları.")).toBe(true);
    expect(board.beats[1]?.narration).toBe("6 workflow adımı, 2 dosyayı değiştirdi.");
    expect(board.beats[2]?.narration).toBe("Asıl an, event record dosyasında.");
    expect(board.beats[3]?.narration.startsWith("270 satır eklendi, 4 satır silindi. 1 test çalıştırması başarısız oldu.")).toBe(true);
  });
  it("narrates in Spanish when the narration language is es", () => {
    const story = sessionStory("Add the story engine.", { passed: 2, failed: 0 });
    const board = templateStoryboard(story, buildDigest(story, CHANGES, STATS), { ...ctx(story.id), language: "es" }, "no-ai");
    expectSpeakable(board);
    expect(board.language).toBe("es");
    expect(board.beats[0]?.narration.endsWith("Esto es lo que Kiro construyó contigo.")).toBe(true);
    expect(board.beats[1]?.narration).toBe("1 prompt cambió 2 archivos.");
    expect(board.beats.at(-1)?.narration).toContain("270 líneas añadidas, 4 eliminadas. Las pruebas pasaron.");
  });
  it("has speakable Turkish and Spanish persona lines for every persona", () => {
    for (const language of ["tr", "es"] as const) {
      for (const persona of ["crypt-keeper", "mad-scientist", "ghost"] as const) {
        const lines = personaLinesFor(language, persona);
        expect(lines.openers.length).toBeGreaterThan(1);
        for (const line of [...lines.openers, ...lines.closers]) expect(isSpeakable(line)).toBe(true);
      }
    }
  });
  it("is deterministic and uses persona lines without repeating one in every short", () => {
    const story = sessionStory("Add the story engine.");
    const digest = buildDigest(story, CHANGES, STATS);
    expect(JSON.stringify(templateStoryboard(story, digest, ctx("a"), "no-ai"))).toBe(JSON.stringify(templateStoryboard(story, digest, ctx("a"), "no-ai")));
    const closers = new Set(
      Array.from({ length: 12 }, (_, i) => templateStoryboard(story, digest, ctx(`story-${i}`), "no-ai").beats.at(-1)?.narration),
    );
    expect(closers.size).toBeGreaterThan(1);
    for (const lines of Object.values(TEMPLATE_LINES)) {
      for (const line of [...lines.openers, ...lines.closers]) expect(isSpeakable(line)).toBe(true);
    }
  });
});
