import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectEpisodeEvidence } from "../src/host/spike-evidence";
import { buildEpisode, SPIKE_CHECK_SESSION, type EpisodeEvent, type HookScope } from "../src/shared/episode";
function event(trigger: string, at: number, scope: HookScope, sessionId: string): EpisodeEvent {
  return { v: 1, at, trigger, scope, sessionId };
}
describe("collectEpisodeEvidence", () => {
  let folder: string;
  let dir: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "ks-evidence-"));
    dir = join(folder, ".kiro", "episodes");
    mkdirSync(join(dir, "open"), { recursive: true });
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const writeEpisode = (events: EpisodeEvent[], at: number, scope: HookScope, sessionId: string): void => {
    const episode = buildEpisode(events, { at, scope, sessionId }, at + 5, [], null);
    writeFileSync(join(dir, `${episode.id}.episode.json`), JSON.stringify(episode));
  };
  it("returns empty evidence when nothing was recorded", () => {
    rmSync(dir, { recursive: true, force: true });
    const empty = { count: 0, firstAt: null, lastAt: null, triggers: [] };
    expect(collectEpisodeEvidence(folder)).toEqual({ workspace: empty, global: empty });
  });
  it("sums episodes and open events per scope and leaves synthetic ones out", () => {
    writeEpisode([event("UserPromptSubmit", 100, "workspace", "s1"), { ...event("PostToolUse", 100, "workspace", "s1"), toolName: "fs_write" }], 200, "workspace", "s1");
    writeEpisode([], 900, "workspace", SPIKE_CHECK_SESSION);
    writeEpisode([], 400, "global", "s2");
    const open = [event("UserPromptSubmit", 500, "global", "s3"), event("PostFileSave", 550, "global", "s3")];
    writeFileSync(join(dir, "open", "global-s3.jsonl"), `${open.map((e) => JSON.stringify(e)).join("\n")}\n`);
    writeFileSync(join(dir, "open", "workspace-x.jsonl"), `${JSON.stringify(event("Stop", 999, "workspace", SPIKE_CHECK_SESSION))}\nnot json\n`);
    writeFileSync(join(dir, "broken.episode.json"), "{");
    writeFileSync(join(dir, "spike-results.json"), "{}");
    const evidence = collectEpisodeEvidence(folder);
    expect(evidence.workspace).toEqual({ count: 1, firstAt: 100, lastAt: 200, triggers: ["PostToolUse", "Stop", "UserPromptSubmit"] });
    expect(evidence.global).toEqual({ count: 3, firstAt: 400, lastAt: 550, triggers: ["PostFileSave", "Stop", "UserPromptSubmit"] });
  });
});
