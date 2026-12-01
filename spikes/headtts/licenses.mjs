// Lists every installed package of the spike with its version, declared
// licence and on-disk size, and flags GPL-family licences and known eSpeak
// or phonemizer packages. Run: node licenses.mjs
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const store = join(import.meta.dirname, "node_modules", ".pnpm");

function dirSize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      total += dirSize(path);
    } else {
      total += statSync(path).size;
    }
  }
  return total;
}

function findPackages(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(dir, entry.name);
    if (entry.name.startsWith("@")) {
      findPackages(path, out);
    } else if (existsSync(join(path, "package.json"))) {
      out.push(path);
    }
  }
}

const rows = [];
for (const slot of readdirSync(store)) {
  const nm = join(store, slot, "node_modules");
  if (!existsSync(nm)) continue;
  const found = [];
  findPackages(nm, found);
  for (const path of found) {
    if (statSync(path).isSymbolicLink?.()) continue;
    const pkg = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
    const id = `${pkg.name}@${pkg.version}`;
    if (!slot.startsWith(pkg.name.replace("/", "+"))) continue;
    rows.push({ id, license: pkg.license ?? JSON.stringify(pkg.licenses), size: dirSize(path) });
  }
}

const flag = (r) =>
  /GPL/i.test(r.license) || /espeak|phonemizer/i.test(r.id) ? "  <-- CHECK" : "";
rows.sort((a, b) => a.id.localeCompare(b.id));
let total = 0;
for (const r of rows) {
  total += r.size;
  console.log(`${r.id.padEnd(48)} ${String(r.license).padEnd(22)} ${(r.size / 1048576).toFixed(1).padStart(7)} MB${flag(r)}`);
}
console.log(`${rows.length} packages, ${(total / 1048576).toFixed(1)} MB on disk`);
