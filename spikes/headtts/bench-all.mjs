// Runs bench.mjs once per configuration, each in a fresh Node process, one
// after another so they do not compete for the CPU.
// Run: node bench-all.mjs
import { spawnSync } from "node:child_process";
import { join } from "node:path";

// [dtype, device, WebAssembly threads for ort-web]
const configs = [
  ["fp32", "cpu"],
  ["fp32", "cpu"],
  ["q8", "cpu"],
  ["fp32", "dml"],
  ["q8", "wasm"],
  ["fp32", "ort-web", "1"],
  ["q8", "ort-web", "1"],
  ["q8", "ort-web", "4"],
];
for (const [dtype, device, threads = "1"] of configs) {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, "bench.mjs"), "--dtype", dtype, "--device", device], {
    encoding: "utf8",
    timeout: 900000,
    env: { ...process.env, HEADTTS_WASM_THREADS: threads },
  });
  const line = r.stdout.trim().split("\n").pop();
  const extra = device === "ort-web" ? { wasmThreads: Number(threads) } : {};
  if (r.status === 0 && line) console.log(JSON.stringify({ ...JSON.parse(line), ...extra }));
  else console.log(JSON.stringify({ dtype, device, ...extra, failed: r.status, error: r.stderr.trim().split("\n").slice(0, 6) }));
}
