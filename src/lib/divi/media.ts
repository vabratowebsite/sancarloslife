import "server-only";

import index from "@/content/media-index.json";

/**
 * Photo addresses for pages rebuilt from the WordPress layouts (src/content/divi): every upload is served
 * at /photos/<year>/<month>/<name>, from storage or, until it's copied there, from the old site
 * (src/lib/photos/store.ts).
 */
type Entry = { wp: string; file?: string };
const INDEX = index as Record<string, Entry>;

export function wpImage(src: string | undefined | null): string {
  if (!src) return "";
  if (!src.includes("/wp-content/uploads/")) return src;
  const clean = decodeURIComponent(src.split("?")[0]);
  const base = clean.split("/").pop() ?? "";
  const rel = clean.split("/wp-content/uploads/")[1] ?? "";
  const local = (p: string) => `/photos/${p.split("/").map(encodeURIComponent).join("/")}`;
  if (/^\d{4}\/\d{2}\/[^/]+$/.test(rel)) return local(rel);
  // A bare file name: the index knows its folder.
  const hit = INDEX[base];
  return hit ? local(hit.wp) : src;
}

/** Rewrites every WordPress upload URL inside a block of HTML. */
export function wpImagesInHtml(html: string): string {
  return html.replace(/https?:\/\/(?:www\.)?sancarloslife\.com\/wp-content\/uploads\/[^"'\s)]+/g, (u) => wpImage(u));
}

/** Internal links stay on this site: https://sancarloslife.com/x/ becomes /x/. */
export function localHref(href: string | undefined | null): string {
  if (!href) return "";
  const h = href.replace(/^https?:\/\/(?:www\.)?sancarloslife\.com/i, "");
  if (h.startsWith("/real-estate/the-neighborhood/")) return `/${h.split("/").filter(Boolean).pop()}/`;
  return h || "/";
}
