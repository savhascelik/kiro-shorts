// Hook recorder entry run by Kiro hooks as `node recorder.mjs <trigger>`.
// Contract: prints nothing and always exits 0. Recording logic comes later.
async function main(): Promise<void> {}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
