// apps/web-studio/src/feed/load-storyboard.test.ts
// Narrator Storyboard_JSON loading and error formatting
// (Requirements 10.5, 10.6, 13.2).
import { describe, expect, it } from "vitest";
import { serializeReelFeed } from "@kiro-shorts/core-parser";
import { buildDemoFeed } from "./load-demo";
import { loadStoryboardText } from "./load-storyboard";
import { formatLoadError } from "./messages";
import type { LoadResult } from "./types";

type JsonObject = Record<string, unknown>;

/** A fresh, mutable JSON copy of the Demo_Feed manifest. */
function demoManifestJson(): JsonObject {
  return JSON.parse(serializeReelFeed(buildDemoFeed().manifest)) as JsonObject;
}

/** The Demo_Feed manifest switched to narrated mode, with one narrated scene. */
function narratedStoryboardText(): string {
  const manifest = demoManifestJson();
  manifest.mode = "narrated";
  const reels = manifest.reels as JsonObject[];
  const scenes = reels[0]?.scenes as JsonObject[];
  const firstScene = scenes[0];
  if (firstScene === undefined) throw new Error("demo feed has no scenes");
  firstScene.narration = "Here is where the story starts.";
  return JSON.stringify(manifest);
}

/** The `invalid-storyboard` errors of a failed load, or a test failure. */
function storyboardErrors(result: LoadResult) {
  if (result.ok || result.error.kind !== "invalid-storyboard") {
    throw new Error("expected an invalid-storyboard error");
  }
  return result.error;
}

describe("loadStoryboardText", () => {
  it("sets valid narrated JSON as a storyboard-file feed", () => {
    const result = loadStoryboardText(narratedStoryboardText());
    if (!result.ok) throw new Error(`expected ok, got ${result.error.kind}`);
    const { feed } = result;
    expect(feed.source).toBe("storyboard-file");
    expect(feed.manifest.mode).toBe("narrated");
    expect(feed.manifest.reels.length).toBe(buildDemoFeed().manifest.reels.length);
    expect(feed.manifest.reels[0]?.scenes[0]?.narration).toBe("Here is where the story starts.");
    expect(feed.exclusions).toEqual([]);
    expect(feed.issueCount).toBe(0);
  });

  it("returns invalid-storyboard with invalid-json for malformed JSON", () => {
    const error = storyboardErrors(loadStoryboardText("{ not json"));
    expect(error.errors.map((e) => e.code)).toEqual(["invalid-json"]);
    expect(formatLoadError(error)).toEqual(["invalid-json at (root)"]);
  });

  it("returns invalid-storyboard for schema errors", () => {
    const manifest = demoManifestJson();
    manifest.mode = "loud";
    const error = storyboardErrors(loadStoryboardText(JSON.stringify(manifest)));
    expect(error.errors.length).toBeGreaterThan(0);
    expect(error.errors.some((e) => e.path === "/mode")).toBe(true);
  });

  it("formats 7 Validation_Errors as 5 lines plus the remaining count", () => {
    const manifest = demoManifestJson();
    for (let n = 0; n < 7; n += 1) manifest[`extra${n}`] = n;
    const error = storyboardErrors(loadStoryboardText(JSON.stringify(manifest)));
    expect(error.errors).toHaveLength(7);

    const lines = formatLoadError(error);
    expect(lines).toHaveLength(6);
    expect(lines.slice(0, 5)).toEqual(
      error.errors.slice(0, 5).map((e) => `${e.code} at ${e.path}`),
    );
    expect(lines[5]).toBe("…and 2 more errors");
    // Lines carry codes and paths only, never Validation_Error messages.
    for (const e of error.errors) {
      for (const line of lines) expect(line).not.toContain(e.message);
    }
  });
});
