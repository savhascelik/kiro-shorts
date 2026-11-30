/**
 * Vite plugin that provides `virtual:self-feed`: this repository's own
 * history as a redacted Reel feed (see `self-feed.ts`).
 *
 * - The payload is built once per dev server or build, in Node, through
 *   `runnerImport`, so core-parser resolves to its source.
 * - Under Vitest the module is always `null`, so tests stay fast, never run
 *   git, and keep using the Demo_Feed.
 * - Any failure (no git, shallow clone without commits, parse error) logs one
 *   warning and yields `null`; the studio then starts with the Demo_Feed.
 */
import { fileURLToPath } from "node:url";
import { defaultServerConditions, runnerImport } from "vite";
import type { Plugin } from "vite";
import type { SelfFeedPayload } from "../src/feed/self-feed-payload";

export const SELF_FEED_MODULE_ID = "virtual:self-feed";
const RESOLVED_ID = `\0${SELF_FEED_MODULE_ID}`;

const BUILDER_PATH = fileURLToPath(new URL("./self-feed.ts", import.meta.url));

type SelfFeedBuilder = typeof import("./self-feed");

async function loadPayload(root: string): Promise<SelfFeedPayload | null> {
  const { module } = await runnerImport<SelfFeedBuilder>(BUILDER_PATH, {
    configFile: false,
    logLevel: "silent",
    resolve: { conditions: ["source", ...defaultServerConditions] },
  });
  return module.createSelfFeedPayload(root);
}

export function selfFeedPlugin(): Plugin {
  let root = process.cwd();
  let payload: Promise<SelfFeedPayload | null> | undefined;
  const disabled = process.env["VITEST"] !== undefined;

  return {
    name: "kiro-shorts:self-feed",
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return id === SELF_FEED_MODULE_ID ? RESOLVED_ID : undefined;
    },
    async load(id) {
      if (id !== RESOLVED_ID) {
        return undefined;
      }
      if (disabled) {
        return "export default null;";
      }
      payload ??= loadPayload(root).catch((error: unknown) => {
        const reason = error instanceof Error ? error.message.split("\n")[0] : String(error);
        this.warn(`self feed unavailable, using the demo feed (${reason})`);
        return null;
      });
      return `export default ${JSON.stringify(await payload)};`;
    },
  };
}
