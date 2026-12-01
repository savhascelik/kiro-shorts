import { describe, expect, it } from "vitest";
import { displayPath, fileWords, stepLabel, storyTitle, stripPaths, stripTags } from "../src/host/story/story-text";
const BRIEF =
  '<workflow_prompt>\nTask: turn the kiro-shorts IDE extension (apps/ide-extension, v0.1.0) from "one boring reel per prompt" into a narrated story feed. More text.\n</workflow_prompt>';
describe("stripPaths", () => {
  it("replaces Windows and POSIX absolute paths with their last segment", () => {
    expect(stripPaths("e:\\hackathons\\x\\KiroShorts\\.worktrees\\v\\apps\\a.ts")).toBe("a.ts");
    expect(stripPaths('Read FIRST C:\\Users\\me\\plan.md, then "D:\\x\\y\\"')).toBe('Read FIRST plan.md, then "y"');
    expect(stripPaths("see /home/me/repo/src/app.ts and /tmp/")).toBe("see app.ts and tmp");
    expect(stripPaths("keep apps/ide-extension and ./src/a.ts and ~/x/y")).toBe("keep apps/ide-extension and ./src/a.ts and ~/x/y");
  });
});
describe("displayPath", () => {
  it("uses forward slashes and drops a leading worktree folder", () => {
    expect(displayPath(".worktrees/ide-extension-v0-1/apps/x.ts")).toBe("apps/x.ts");
    expect(displayPath(".worktrees\\v\\src\\a.ts")).toBe("src/a.ts");
    expect(displayPath("src/.worktrees/a/b.ts")).toBe("src/.worktrees/a/b.ts");
  });
});
describe("stripTags", () => {
  it("removes a leading workflow tag and its closing tag only", () => {
    expect(stripTags("<workflow_prompt>\nDo it\n</workflow_prompt>")).toBe("Do it");
    expect(stripTags("  <workflow_edit>Change it</workflow_edit>  ")).toBe("Change it");
    expect(stripTags("<other>keep</other>")).toBe("<other>keep</other>");
  });
});
describe("storyTitle and stepLabel", () => {
  it("cuts a workflow brief to a 60-char title at a word boundary", () => {
    const title = storyTitle(BRIEF);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.length).toBeGreaterThan(40);
    expect(title).toMatch(/^Task: turn the kiro-shorts IDE extension/);
    expect(title.endsWith("…")).toBe(true);
    expect(title).not.toMatch(/ …$/);
  });
  it("takes the first sentence or line and hides absolute paths", () => {
    expect(storyTitle("Fix the bug. Then test it.")).toBe("Fix the bug");
    expect(storyTitle("\n\n  Add   a   recorder\nsecond line")).toBe("Add a recorder");
    expect(storyTitle("Open e:\\work\\repo\\src\\a.ts and fix it")).toBe("Open a.ts and fix it");
    expect(storyTitle("Bump to v0.2.0 now")).toBe("Bump to v0.2.0 now");
    expect(storyTitle("")).toBe("");
  });
  it("labels steps with up to 80 chars", () => {
    const label = stepLabel(`Read FIRST e:\\x\\context.json and ${"then do the work ".repeat(8)}`);
    expect(label.length).toBeLessThanOrEqual(80);
    expect(label.startsWith("Read FIRST context.json and then")).toBe(true);
    expect(stepLabel("Short step")).toBe("Short step");
  });
});
describe("fileWords", () => {
  it("splits a base name into lower-case words", () => {
    expect(fileWords("src/recorder/recorder.ts")).toBe("recorder");
    expect(fileWords("src/host/story/story-group.ts")).toBe("story group");
    expect(fileWords("src\\storyGroup.test.ts")).toBe("story group test");
    expect(fileWords("README.md")).toBe("readme");
    expect(fileWords("snake_case_name.py")).toBe("snake case name");
    expect(fileWords(".env")).toBe("env");
  });
});
