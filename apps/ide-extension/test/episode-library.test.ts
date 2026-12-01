import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadRecentEpisodes } from "../src/host/episode-library";
import { buildEpisode, type Episode } from "../src/shared/episode";

let root: string;
const dir = (): string => join(root, ".kiro", "episodes");
function write(at: number, sessionId: string): Episode {
  const episode = buildEpisode([], { at, scope: "workspace", sessionId }, at + 5, [], null);
  writeFileSync(join(dir(), `${episode.id}.episode.json`), JSON.stringify(episode), "utf8");
  return episode;
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-lib-"));
  mkdirSync(join(dir(), "open"), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("loadRecentEpisodes", () => {
  it("returns the newest valid episodes by file name, at most max", () => {
    write(1000, "s1");
    write(3000, "s2");
    write(2000, "s3");
    writeFileSync(join(dir(), "9999-broken.episode.json"), "{ nope", "utf8");
    writeFileSync(join(dir(), ".gitignore"), "*\n", "utf8");
    expect(loadRecentEpisodes(root).map((e) => e.id)).toEqual(["3000-s2", "2000-s3", "1000-s1"]);
    expect(loadRecentEpisodes(root, 2).map((e) => e.id)).toEqual(["3000-s2", "2000-s3"]);
  });

  it("returns [] without an episodes folder", () => {
    expect(loadRecentEpisodes(join(root, "missing"))).toEqual([]);
  });
});
