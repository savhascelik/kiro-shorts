// A small unified diff between two story trees: one edit and one new file.
export const STORY_DIFF = [
  "diff --git a/src/a.ts b/src/a.ts",
  "index 1111111..2222222 100644",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -1,2 +1,3 @@",
  " const a = 1;",
  "-const b = 2;",
  "+const b = 3;",
  "+const c = 4;",
  "diff --git a/src/b.ts b/src/b.ts",
  "new file mode 100644",
  "index 0000000..3333333",
  "--- /dev/null",
  "+++ b/src/b.ts",
  "@@ -0,0 +1,2 @@",
  "+export const x = 1;",
  "+export const y = 2;",
  "",
].join("\n");
/** A narrator reply that passes validateAiStoryboard (no code beat). */
export const AI_REPLY = JSON.stringify({
  title: "The feed learns to tell stories",
  language: "en",
  persona: "ghost",
  mood: "calm",
  beats: [
    { kind: "hook", narration: "A quiet change drifted through the feed tonight." },
    { kind: "work", narration: "Two files changed and a new one appeared." },
    { kind: "result", narration: "Four lines in, one out, and the feed now speaks." },
  ],
  codeMoment: null,
});
