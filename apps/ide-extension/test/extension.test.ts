import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtensionContext } from "vscode";
import { activate } from "../src/extension";
import { registeredCommands, resetStub } from "./vscode-stub";

interface Manifest {
  contributes?: { commands?: { command: string; title: string }[] };
}

const MANIFEST = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;
const MANIFEST_IDS = (MANIFEST.contributes?.commands ?? []).map((entry) => entry.command);

function fakeContext(): { context: ExtensionContext; subscriptions: { dispose(): unknown }[] } {
  const subscriptions: { dispose(): unknown }[] = [];
  return { context: { subscriptions } as unknown as ExtensionContext, subscriptions };
}

describe("activate", () => {
  beforeEach(() => resetStub());

  it("registers exactly the manifest's command ids", () => {
    const { context, subscriptions } = fakeContext();
    activate(context);
    expect(MANIFEST_IDS).toHaveLength(4);
    expect([...registeredCommands].sort()).toEqual([...MANIFEST_IDS].sort());
    expect(subscriptions).toHaveLength(MANIFEST_IDS.length);
  });

  it("disposes every registration through context.subscriptions", () => {
    const { context, subscriptions } = fakeContext();
    activate(context);
    for (const subscription of subscriptions) subscription.dispose();
    expect(registeredCommands).toEqual([]);
  });
});
