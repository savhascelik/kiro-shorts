import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findRunEpisode, loadRecentEpisodes } from "../src/host/episode-library";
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

describe("findRunEpisode", () => {
  it("prefers the exact episode id", () => {
    const exact = write(5000, "s1");
    write(5001, "s1");
    expect(findRunEpisode(root, "s1", 5001, exact.id)?.id).toBe(exact.id);
  });

  it("falls back to the session's episode closest to the stop time within 10 s", () => {
    write(10_000, "s:1");
    write(18_000, "s:1");
    write(17_000, "other");
    expect(findRunEpisode(root, "s:1", 17_000)?.id).toBe("18000-s_1");
    expect(findRunEpisode(root, "s:1", 12_000, "missing-id")?.id).toBe("10000-s_1");
    expect(findRunEpisode(root, "s:1", 40_000)).toBeNull();
  });

  it("ignores unsafe episode ids and other sessions' exact files", () => {
    const other = write(7000, "other");
    expect(findRunEpisode(root, "s1", 7000, other.id)).toBeNull();
    expect(findRunEpisode(root, "s1", 7000, "../../etc/passwd")).toBeNull();
  });
});
