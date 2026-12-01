// The prompt behind each demo short, as the user asked it in the real Kiro
// session this repository was built in. The originals were in Turkish; these
// are short English paraphrases, and the page says so.
const PROMPTS: Readonly<Record<string, string>> = {
  "cli-status-ghost": "The narrator keeps saying the same template lines. Can we check whether the AI narrator really runs?",
  "land-branch-crypt": "The review approved the branch. Land it on master and package the extension.",
  "channel-workflow-lab": "Add a channel page with filters, watched marks and play all, bigger rail buttons, and scenes the AI can direct.",
  "stashed-merge-ghost": "I did not make that edit. Stash it, finish the merge and clean up the worktree.",
  "headtts-spike-lab": "Start both workflows in parallel: polish the extension, and test a neural English voice.",
  "languages-crypt": "Add Turkish and Spanish to the narration languages.",
};

/** The paraphrased prompt of story `storyId`, or a plain ask built from the title. */
export function promptOf(storyId: string, title: string): string {
  return PROMPTS[storyId] ?? `Kiro, build this: ${title}.`;
}
