// View states, story cards and shorts for the feed and setup tests. Synthetic only.
import { DEFAULT_SETTINGS } from "../../src/shared/settings";
import type { StoryCard } from "../../src/shared/story";
import type { Short } from "../../src/shared/storyboard";
import type { ViewState } from "../../src/shared/view-state";
import { CARD, SCENE, STORYBOARD, scriptFor } from "./story-fixtures";
export const STATE: ViewState = {
  recording: "off",
  paths: {
    globalHook: "/home/u/.kiro/hooks/kiro-shorts-episodes.json",
    globalRecorder: "/home/u/.kiro/kiro-shorts/recorder.mjs",
    streamDir: "/home/u/.kiro/kiro-shorts/stream",
    workspaceHook: "/work/.kiro/hooks/kiro-shorts-episodes.json",
    workspaceRecorder: "/work/.kiro/scripts/kiro-shorts-recorder.mjs",
    workspaceEpisodes: "/work/.kiro/episodes",
  },
  canRecordWorkspace: true,
  restricted: false,
  setupDone: false,
  settings: { ...DEFAULT_SETTINGS },
  narrator: { cli: "unchecked", version: null, models: [], lm: { state: "unchecked", models: [] } },
  setupError: null,
  demo: false,
};
export const READY_STATE: ViewState = { ...STATE, recording: "global", setupDone: true };
export const CARDS: StoryCard[] = [
  CARD,
  { ...CARD, id: "300-s3", title: "Setup screen in one page", endedAt: 800, short: "none", narrator: null },
  { ...CARD, id: "500-s5", title: "History drawer", endedAt: 700, short: "ready", narrator: "ai", steps: 0, turns: 1 },
];
export const SHORT: Short = { storyboard: STORYBOARD, scene: SCENE, file: CARD.files[0] ?? null, script: scriptFor(STORYBOARD) };
