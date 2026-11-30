// apps/web-studio/src/feed/load-demo.test.ts
// Demo_Feed content, validity, determinism, and fixture hygiene
// (Requirements 3.3, 3.4, 3.5, 3.6, 3.7, 13.2, 13.6).
import { describe, expect, it } from "vitest";
import {
  REDACTION_MASK,
  serializeReelFeed,
  validateReelFeed,
} from "@kiro-shorts/core-parser";
import type { ReelKind, SceneKind } from "@kiro-shorts/core-parser";
import { DEMO_GIT_LOG } from "./demo/demo-git-log";
import { DEMO_KIRO_FILES } from "./demo/demo-kiro-files";
import { buildDemoFeed } from "./load-demo";

const ALL_SCENE_KINDS: readonly SceneKind[] = [
  "problem",
  "code",
  "result",
  "requirement",
  "task-progress",
  "steering",
  "agent",
  "hook",
];

/** Every string value reachable from `value`, depth first. */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

/** Email addresses in `text`, ignoring URL credentials such as `scheme://user:pass@host`. */
function findEmails(text: string): string[] {
  const withoutUrls = text.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "");
  return withoutUrls.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
}

describe("buildDemoFeed", () => {
  const feed = buildDemoFeed();
  const reels = feed.manifest.reels;

  function countKind(kind: ReelKind): number {
    return reels.filter((reel) => reel.kind === kind).length;
  }

  it("uses the demo Feed_Source", () => {
    expect(feed.source).toBe("demo");
    expect(feed.manifest.source).toBe("demo");
  });

  it("has at least two reels each of the commit, bugfix, and spec kinds", () => {
    expect(countKind("commit-magic-move")).toBeGreaterThanOrEqual(2);
    expect(countKind("bugfix-story")).toBeGreaterThanOrEqual(2);
    expect(countKind("spec-to-code")).toBeGreaterThanOrEqual(2);
  });

  it("has exactly one steering-brain reel and one hook-xray reel", () => {
    expect(countKind("steering-brain")).toBe(1);
    expect(countKind("hook-xray")).toBe(1);
  });

  it("has at least one scene of every Scene kind", () => {
    const sceneKinds = new Set(reels.flatMap((reel) => reel.scenes.map((scene) => scene.kind)));
    for (const kind of ALL_SCENE_KINDS) {
      expect(sceneKinds, `missing scene kind ${kind}`).toContain(kind);
    }
  });

  it("contains at least one string with the Redaction_Mask", () => {
    const masked = collectStrings(feed.manifest).filter((text) => text.includes(REDACTION_MASK));
    expect(masked.length).toBeGreaterThan(0);
  });

  it("passes validateReelFeed", () => {
    // A valid result is `{ ok: true, manifest }`; an invalid one carries `errors`.
    const result = validateReelFeed(feed.manifest);
    expect(result).toMatchObject({ ok: true });
    expect(result).not.toHaveProperty("errors");
  });

  it("serializes identically across two builds", () => {
    expect(serializeReelFeed(buildDemoFeed().manifest)).toBe(serializeReelFeed(feed.manifest));
  });
});

describe("Demo_Fixtures", () => {
  it("use only example.com email addresses", () => {
    const texts = [DEMO_GIT_LOG, ...DEMO_KIRO_FILES.map((file) => file.content)];
    const emails = texts.flatMap(findEmails);
    expect(emails.length).toBeGreaterThan(0);
    for (const email of emails) {
      expect(email, `non-example email ${email}`).toMatch(/@example\.com$/);
    }
  });
});
