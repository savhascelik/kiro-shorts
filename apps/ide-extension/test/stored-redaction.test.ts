// The second redaction pass over cache records, alone and through ShortStore.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ShortStore } from "../src/host/narrator/short-store";
import { isCleanRecord } from "../src/host/narrator/stored-redaction";
import type { StoredShort } from "../src/shared/stored-short";
import { recordOf } from "./fixtures/stored-short";
import { CARD, SCENE, STORYBOARD } from "./webview/story-fixtures";
/** A fake AWS access key id, built at run time so no key shape sits in the source. */
const FAKE_KEY = `AKIA${"IOSFODNN7EXAMPLE"}`;
const CLEAN: StoredShort = recordOf(STORYBOARD, { scene: SCENE, file: CARD.files[0] ?? null });
const withKey = (code: string): StoredShort => ({
  ...CLEAN,
  scene: { ...SCENE, after: { code: ["const region = 'eu';", code], startLine: 12 } },
});
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-redact-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("isCleanRecord", () => {
  it("passes a record built from redacted content", () => {
    expect(isCleanRecord(CLEAN)).toBe(true);
  });
  it("fails a record with a secret in a code line, a title, a narration or a path", () => {
    expect(isCleanRecord(withKey(`const key = "${FAKE_KEY}";`))).toBe(false);
    expect(isCleanRecord({ ...CLEAN, storyboard: { ...STORYBOARD, title: `Key ${FAKE_KEY}` } })).toBe(false);
    const beats = STORYBOARD.beats.map((beat, i) => (i === 1 ? { ...beat, narration: `It used ${FAKE_KEY}.` } : beat));
    expect(isCleanRecord({ ...CLEAN, storyboard: { ...STORYBOARD, beats } })).toBe(false);
    expect(isCleanRecord({ ...CLEAN, card: { ...CARD, title: FAKE_KEY } })).toBe(false);
    const files = [{ ...CARD.files[0]!, path: `keys/${FAKE_KEY}.txt` }];
    expect(isCleanRecord({ ...CLEAN, card: { ...CARD, files } })).toBe(false);
    expect(isCleanRecord({ ...CLEAN, file: files[0] ?? null })).toBe(false);
    expect(isCleanRecord({ ...CLEAN, scene: { ...SCENE, path: `src/${FAKE_KEY}.ts` } })).toBe(false);
  });
  it("fails closed on an unterminated PEM block", () => {
    expect(isCleanRecord(withKey("-----BEGIN RSA PRIVATE KEY-----"))).toBe(false);
  });
});
describe("ShortStore with the second redaction pass", () => {
  it("never returns a record whose texts change under redaction", () => {
    const dir = join(root, "stories");
    mkdirSync(dir, { recursive: true });
    const dirty = withKey(`const key = "${FAKE_KEY}";`);
    writeFileSync(join(dir, `${STORYBOARD.storyId}.json`), JSON.stringify(dirty));
    const other = recordOf({ ...STORYBOARD, storyId: "200-s2" });
    writeFileSync(join(dir, "200-s2.json"), JSON.stringify(other));
    const store = new ShortStore(dir);
    expect(store.snapshot(STORYBOARD.storyId)).toBeNull();
    expect(store.get(STORYBOARD.storyId)).toBeNull();
    expect(store.snapshots().map((record) => record.storyboard.storyId)).toEqual(["200-s2"]);
    // Still counted for the paid-members check, so it is never narrated again.
    expect(store.all().map((board) => board.storyId).sort()).toEqual([STORYBOARD.storyId, "200-s2"]);
  });
});
