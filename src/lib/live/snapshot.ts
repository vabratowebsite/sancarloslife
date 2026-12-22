import { readFile } from "node:fs/promises";
import path from "node:path";

import type { LivePageMeta } from "@/lib/live/schema";
import { toPhotoPaths } from "@/lib/photos/paths";
import { sanitizeSnapshot } from "@/lib/sanitize";

import { LIVE_SLUGS } from "./snapshot-index";

/**
 * Pages copied from the live WordPress (Divi) site so they look exactly the same
 * (scripts/migrate/96-live-snapshot.py writes them). Keyed by file slug: "home",
 * "about-san-carlos", "restaurants-and-services__all-restaurants".
 */
export type LiveSnapshot = {
  slug: string;
  path: string;
  title: string;
  bodyClass: string;
  css: string[];
  /** Facts for the page's structured data (see src/lib/live/schema.ts). */
  meta?: LivePageMeta;
  html: string;
};

export { LIVE_SLUGS, liveSlugForPath } from "./snapshot-index";

const cache = new Map<string, Promise<LiveSnapshot | null>>();

async function read(slug: string): Promise<LiveSnapshot | null> {
  if (!LIVE_SLUGS.includes(slug)) return null;
  const file = path.join(process.cwd(), "src/content/live/pages", `${slug}.json`);
  const data = JSON.parse(await readFile(file, "utf8")) as LiveSnapshot;
  return { ...data, html: toPhotoPaths(sanitizeSnapshot(data.html)) };
}

export function getLiveSnapshot(slug: string): Promise<LiveSnapshot | null> {
  if (process.env.NODE_ENV === "development") return read(slug); // re-read after the snapshot script runs
  let hit = cache.get(slug);
  if (!hit) {
    hit = read(slug);
    cache.set(slug, hit);
  }
  return hit;
}
