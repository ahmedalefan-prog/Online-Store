// Fails when code uses a Tailwind font-weight utility that app/globals.css removed (`--font-weight-*: initial`).
// Tailwind emits NO css for an unknown utility, so `font-bold` / `font-medium` silently render at 400 (bug #3).
// The allowed weights are read from globals.css, so adding a theme weight there is enough.
// Usage: node scripts/check-fonts.mjs   (exit 1 when a banned class is found)
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
const allowed = new Set([...css.matchAll(/--font-weight-([a-z0-9-]+):\s*\d+/g)].map((m) => m[1]).filter((n) => n !== "*"));
const resetsWeights = /--font-weight-\*:\s*initial/.test(css);
const TW_WEIGHTS = ["thin", "extralight", "light", "normal", "medium", "semibold", "bold", "extrabold", "black"];
const banned = resetsWeights ? TW_WEIGHTS.filter((w) => !allowed.has(w)) : [];

const bad = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!["node_modules", "out", ".next", "android", "scripts"].includes(e.name)) walk(p); }
    else if (/\.(tsx?|css)$/.test(p) && !p.endsWith("globals.css")) {
      fs.readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        for (const w of banned) {
          // a utility token: not part of a longer word, optional variants (hover:, md:) and important marker
          if (new RegExp(`(^|[\\s"'\`:!])font-${w}(?![\\w-])`).test(line)) bad.push(`${path.relative(root, p)}:${i + 1} font-${w}`);
        }
      });
    }
  }
})(root);

console.log(`allowed weights: ${[...allowed].join(", ")}; banned classes found: ${bad.length}`);
for (const b of bad) console.log(`BANNED ${b}`);
process.exit(bad.length ? 1 : 0);
