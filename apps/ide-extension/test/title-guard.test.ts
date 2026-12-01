import { describe, expect, it } from "vitest";
import { areaTitle, isInstructionLike } from "../src/host/story/title-guard";
import type { StoryMember } from "../src/host/story/group-stories";
import type { Episode } from "../src/shared/episode";
// Openings of real machine prompts recorded in this repository.
const MACHINE = [
  "Task: turn the kiro-shorts IDE extension spike into a low-friction v0.1",
  "Task (workflow A): kiro-shorts IDE extension polish",
  "This is an edit of the remaining steps of a running workflow",
  "A workflow step sent you a notification",
  'A workflow you launched ("ide-extension-v0.1") completed.',
  "Review the whole branch diff git -C e:\\repo\\.worktrees\\x diff",
  "Land branch feat/ide-extension-v0-1 from the worktree",
  "Cross-FEAT integration and fix step for the kiro-shorts IDE extension",
  "<workflow_prompt>Build it</workflow_prompt>",
  "You are the reel director of Kiro Shorts",
  "FEAT-003: add the channel page",
  "## Plan",
];
const PEOPLE = [
  "sayfa tasarımı listeli çıktılar tıklanınca açılan short video şeklinde",
  "dillere türkçeyi de eklesene ve ispanyolcayı da",
  "Add the story engine",
  "Fix the flaky test in the recorder",
  "Rewrite product.md for the story feed",
];
function member(files: string[]): StoryMember {
  const episode = { files, changes: files.map((path) => ({ status: "M", path })) } as unknown as Episode;
  return { role: "turn", episode } as unknown as StoryMember;
}
describe("isInstructionLike", () => {
  it.each(MACHINE)("flags %s", (text) => expect(isInstructionLike(text)).toBe(true));
  it.each(PEOPLE)("keeps %s", (text) => expect(isInstructionLike(text)).toBe(false));
});
describe("areaTitle", () => {
  it("names the area most changed files sit in", () => {
    const members = [member(["apps/ide-extension/src/host/a.ts", "apps/ide-extension/src/webview/b.tsx"]), member(["packages/reel-player/src/c.ts"])];
    expect(areaTitle(members)).toBe("Work on ide extension");
  });
  it("uses the file name for root files and is empty without files", () => {
    expect(areaTitle([member(["README.md"])])).toBe("Work on readme");
    expect(areaTitle([member([])])).toBe("");
  });
});
