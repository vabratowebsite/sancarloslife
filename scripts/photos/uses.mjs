// Lists every WordPress upload the site's pages use → src/content/photo-uses.json (read by the photo copy).
// Run after re-copying live pages: node scripts/photos/uses.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const index = JSON.parse(readFileSync("src/content/media-index.json", "utf8"));
const OUT = "src/content/photo-uses.json";
const found = new Set();
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));
const extra = ["src/components/layout/Footer.tsx"];
for (const f of [...walk("src/content"), ...walk("public/live/css"), ...extra]) {
  if (f === OUT || f.endsWith("media-index.json")) continue;
  const text = readFileSync(f, "utf8").replaceAll("\\/", "/");
  for (const [, raw] of text.matchAll(/(?:\/wp-content\/uploads|\/photos)\/([^"'\s)<>&\\?#]+\.(?:jpe?g|png|webp|gif|svg|avif|pdf))/gi)) {
    let rel = raw;
    try {
      rel = decodeURIComponent(raw);
    } catch {}
    if (!/^\d{4}\/\d{2}\/[^/]+$/.test(rel)) rel = index[rel.split("/").pop()]?.wp ?? "";
    if (rel) found.add(rel);
  }
}
writeFileSync(OUT, `${JSON.stringify([...found].sort(), null, 0)}\n`);
console.log(`${found.size} photos used on pages`);
