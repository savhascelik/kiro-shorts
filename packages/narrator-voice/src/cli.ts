/**
 * Showcase CLI: `node dist/cli.js <export | check | voice | finalize>`.
 *
 * Paths are resolved from the repository root:
 * - `showcase/feed.json`: deterministic feed (export writes it);
 * - `showcase/storyboard.json`: the `reel-director` output (check reads it);
 * - `apps/web-studio/src/showcase/narrated-feed.json` and
 *   `apps/web-studio/public/showcase/audio/*.wav`: voiced output.
 *
 * Exit codes: 0 success; 1 the storyboard failed the Structure_Check (one
 * problem per stderr line, so the Kiro SubagentStop hook sends the agent
 * back); 3 any other failure (export, model download, synthesis, I/O).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseReelFeedJson, serializeReelFeed } from "@kiro-shorts/core-parser";
import { buildRepoFeed } from "./repo-feed.js";
import { readGitLog, readKiroFiles, repoRoot } from "./repo-input.js";
import { checkStoryboard, formatProblem } from "./structure-check.js";
import { createKokoroSynthesizer } from "./voice.js";
import { referencedClips, voiceStoryboard } from "./voice-feed.js";

const FEED_PATH = "showcase/feed.json";
const STORYBOARD_PATH = "showcase/storyboard.json";
const VOICED_PATH = "apps/web-studio/src/showcase/narrated-feed.json";
const AUDIO_DIR = "apps/web-studio/public/showcase/audio";

class CheckFailed extends Error {}

function writeText(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function readOptional(root: string, path: string): string {
  const absolute = join(root, path);
  return existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
}

function runExport(root: string): void {
  const feed = buildRepoFeed(readGitLog(root), readKiroFiles(root));
  if (feed === null) throw new Error("no reels could be built from this repository");
  writeText(root, FEED_PATH, serializeReelFeed(feed.manifest));
  console.log(`wrote ${FEED_PATH}: ${feed.manifest.reels.length} reels`);
}

function runCheck(root: string): void {
  const problems = checkStoryboard(readOptional(root, FEED_PATH), readOptional(root, STORYBOARD_PATH));
  if (problems.length > 0) {
    for (const problem of problems) console.error(formatProblem(problem));
    throw new CheckFailed(`${STORYBOARD_PATH} failed the structure check`);
  }
  console.log(`${STORYBOARD_PATH} matches ${FEED_PATH}`);
}

async function runVoice(root: string): Promise<void> {
  const parsed = parseReelFeedJson(readOptional(root, STORYBOARD_PATH));
  if (!parsed.ok) throw new Error(`${STORYBOARD_PATH} is not a valid storyboard`);
  const audioDir = join(root, AUDIO_DIR);
  mkdirSync(audioDir, { recursive: true });
  const synth = await createKokoroSynthesizer();
  const voiced = await voiceStoryboard(parsed.manifest, synth, (name, wav) => {
    writeFileSync(join(audioDir, name), wav);
  });
  writeText(root, VOICED_PATH, serializeReelFeed(voiced));
  const keep = referencedClips(voiced);
  for (const name of readdirSync(audioDir)) {
    if (name.endsWith(".wav") && !keep.has(name)) rmSync(join(audioDir, name));
  }
  console.log(`wrote ${VOICED_PATH} and ${keep.size} clips`);
}

async function main(command: string | undefined): Promise<number> {
  const root = repoRoot(process.cwd());
  try {
    switch (command) {
      case "export":
        runExport(root);
        return 0;
      case "check":
        runCheck(root);
        return 0;
      case "voice":
        await runVoice(root);
        return 0;
      case "finalize":
        runCheck(root);
        await runVoice(root);
        return 0;
      default:
        console.error("usage: node dist/cli.js <export | check | voice | finalize>");
        return 3;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return error instanceof CheckFailed ? 1 : 3;
  }
}

process.exitCode = await main(process.argv[2]);
