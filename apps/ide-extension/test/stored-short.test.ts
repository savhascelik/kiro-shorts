import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { folderKey, folderName } from "../src/host/channel/folder-key";
import { isChannelEntry } from "../src/shared/channel";
import { isStoredShort } from "../src/shared/stored-short";
import { recordOf } from "./fixtures/stored-short";
import { CARD, SCENE, STORYBOARD } from "./webview/story-fixtures";
const RECORD = recordOf(STORYBOARD, { scene: SCENE, file: CARD.files[0] ?? null });
describe("isStoredShort", () => {
  it("accepts a v2 record with or without a scene", () => {
    expect(isStoredShort(RECORD)).toBe(true);
    expect(isStoredShort(recordOf(STORYBOARD))).toBe(true);
  });
  it("rejects other versions, extra or missing keys, a script, bad folders and another story's card", () => {
    const { savedAt: _savedAt, ...missing } = RECORD;
    const invalid: unknown[] = [
      null,
      STORYBOARD,
      { ...RECORD, v: 1 },
      { ...RECORD, extra: true },
      missing,
      { ...RECORD, script: { v: 1 } },
      { ...RECORD, folder: { key: "C:\\work", name: "work" } },
      { ...RECORD, folder: { key: "0123456789ABCDEF", name: "work" } },
      { ...RECORD, folder: { key: "0123456789abcdef" } },
      { ...RECORD, card: { ...CARD, id: "other" } },
      { ...RECORD, scene: { kind: "title" } },
      { ...RECORD, file: { path: "a.ts" } },
      { ...RECORD, savedAt: Number.NaN },
    ];
    for (const value of invalid) expect(isStoredShort(value)).toBe(false);
  });
});
describe("isChannelEntry", () => {
  const entry = { card: CARD, storyboard: STORYBOARD, hasScene: true, folder: "work", here: true, watched: false };
  it("accepts an entry and rejects wrong shapes", () => {
    expect(isChannelEntry(entry)).toBe(true);
    expect(isChannelEntry({ ...entry, scene: SCENE })).toBe(false);
    expect(isChannelEntry({ ...entry, watched: 1 })).toBe(false);
    expect(isChannelEntry({ ...entry, storyboard: { ...STORYBOARD, storyId: "other" } })).toBe(false);
  });
});
describe("folderKey", () => {
  it("hashes the slashed path, lower-cased on win32, to 16 hex characters", () => {
    const expected = createHash("sha256").update("c:/users/me/kiroshorts").digest("hex").slice(0, 16);
    expect(folderKey("C:\\Users\\Me\\KiroShorts", "win32")).toBe(expected);
    expect(folderKey("c:/users/me/kiroshorts", "win32")).toBe(expected);
    expect(folderKey("/home/Me/repo", "linux")).not.toBe(folderKey("/home/me/repo", "linux"));
    expect(folderKey("/home/me/repo", "linux")).toMatch(/^[0-9a-f]{16}$/);
  });
  it("names a folder by its last segment", () => {
    expect(folderName("C:\\Users\\Me\\KiroShorts")).toBe("KiroShorts");
    expect(folderName("/home/me/repo/")).toBe("repo");
    expect(folderName("/")).toBe("");
  });
});
