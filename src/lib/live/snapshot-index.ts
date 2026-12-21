import index from "@/content/live/index.json";

/** File slugs of the pages copied from the live site (scripts/migrate/96-live-snapshot.py). */
export const LIVE_SLUGS: readonly string[] = index;

/** File slug for a public path ("/" → "home", "/a/b/" → "a__b"), or null when the page isn't a copy. */
export function liveSlugForPath(pathname: string): string | null {
  const trimmed = pathname.replace(/^\/+|\/+$/g, "");
  if (trimmed.startsWith("live/")) return null;
  const slug = trimmed === "" ? "home" : trimmed.replace(/\//g, "__");
  return LIVE_SLUGS.includes(slug) ? slug : null;
}
