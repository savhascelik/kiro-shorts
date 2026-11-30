// Hook recorder entry run by Kiro hooks as `node recorder.mjs <trigger>`.
// Contract: prints nothing (stdout would enter the agent's context) and always
// exits 0 (a non-zero exit on UserPromptSubmit blocks the user's prompt).
import { homedir } from "node:os";
import { readStdin } from "./read-stdin";
import { runRecorder } from "./run-recorder";
const startedAt = Date.now();
async function main(): Promise<void> {
  const stdinText = await readStdin();
  await runRecorder({
    argv: process.argv.slice(2),
    stdinText,
    cwd: process.cwd(),
    env: process.env,
    startedAt,
    homeDir: homedir(),
  });
}
main()
  .catch(() => {})
  .finally(() => process.exit(0));
