// ReelsViewProvider resolved with a fake WebviewView from the vscode stub.
import { beforeEach, describe, expect, it } from "vitest";
import type * as vscode from "vscode";
import { REELS_VIEW_ID, ReelsViewProvider } from "../src/host/reels-view";
import type { WebviewMessage } from "../src/shared/messages";
import { Uri, resetStub, resolveFakeView } from "./vscode-stub";

let provider: ReelsViewProvider;
let received: WebviewMessage[];
let visibility: boolean[];

beforeEach(() => {
  resetStub();
  provider = new ReelsViewProvider(Uri.file("/ext") as unknown as vscode.Uri);
  provider.register();
  received = [];
  visibility = [];
  provider.onMessage((message) => received.push(message));
  provider.onVisibilityChange((visible) => visibility.push(visible));
});

describe("ReelsViewProvider", () => {
  it("sets scripts, the local resource root and the HTML with the CSP and the codicon link", () => {
    const { view } = resolveFakeView(REELS_VIEW_ID);
    expect(view.webview.options).toEqual({ enableScripts: true, localResourceRoots: [Uri.file("/ext/dist/webview")] });
    expect(view.webview.html).toContain('http-equiv="Content-Security-Policy"');
    expect(view.webview.html).toContain("default-src 'none'");
    expect(view.webview.html).toContain('<link rel="stylesheet" href="file:///ext/dist/webview/codicon.css">');
    expect(view.webview.html).toContain('src="file:///ext/dist/webview/webview.js"');
  });

  it("drops messages that fail the guard and passes valid ones on", () => {
    const fake = resolveFakeView(REELS_VIEW_ID);
    fake.send({ type: "probeResults" });
    fake.send({ type: "saveSetup", settings: {}, scope: null });
    fake.send("ready");
    expect(received).toEqual([]);
    fake.send({ type: "makeShort", id: "100-s1" });
    expect(received).toEqual([{ type: "makeShort", id: "100-s1" }]);
  });

  it("posts only after ready", async () => {
    const fake = resolveFakeView(REELS_VIEW_ID);
    expect(provider.isReady).toBe(false);
    expect(await provider.post({ type: "stories", stories: [] })).toBe(false);
    fake.send({ type: "ready" });
    expect(provider.isReady).toBe(true);
    expect(await provider.post({ type: "stories", stories: [] })).toBe(true);
    expect(fake.posts).toEqual([{ type: "stories", stories: [] }]);
  });

  it("shows the new-short count as the view badge and re-applies it to a resolved view", () => {
    provider.setBadge(2);
    const first = resolveFakeView(REELS_VIEW_ID, false);
    const badgeOf = (view: unknown) => (view as { badge?: unknown }).badge;
    expect(badgeOf(first.view)).toEqual({ value: 2, tooltip: "2 new shorts" });
    provider.setBadge(1);
    expect(badgeOf(first.view)).toEqual({ value: 1, tooltip: "1 new short" });
    provider.setBadge(0);
    expect(badgeOf(first.view)).toBeUndefined();
    provider.setBadge(3);
    const second = resolveFakeView(REELS_VIEW_ID);
    expect(badgeOf(second.view)).toEqual({ value: 3, tooltip: "3 new shorts" });
  });

  it("tracks visibility and forgets a disposed view", async () => {
    const fake = resolveFakeView(REELS_VIEW_ID, false);
    expect(provider.isVisible).toBe(false);
    fake.setVisible(true);
    expect(provider.isVisible).toBe(true);
    fake.send({ type: "ready" });
    fake.dispose();
    expect(provider.isVisible).toBe(false);
    expect(provider.isReady).toBe(false);
    expect(visibility).toEqual([false, true, false]);
    expect(await provider.post({ type: "stories", stories: [] })).toBe(false);
  });
});
