// Prints the runtime versions, so a run under Kiro's own Electron
// (ELECTRON_RUN_AS_NODE=1) can show the Node version of the extension host.
// Run: node runtime-info.mjs
console.log(
  JSON.stringify({
    node: process.versions.node,
    electron: process.versions.electron ?? null,
    v8: process.versions.v8,
    platform: `${process.platform}-${process.arch}`,
  }),
);
