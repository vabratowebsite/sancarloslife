import index from "@/content/media-index.json";
import extras from "@/content/photo-extras.json";
import uses from "@/content/photo-uses.json";

/**
 * Where a photo comes from. Pure functions (no network), so they are unit tested.
 *
 * - Page photos keep their WordPress folder: /wp-content/uploads/2022/07/x.jpg is served at
 *   /photos/2022/07/x.jpg (Vercel's firewall refuses every address that starts with /wp-).
 * - Photo library files (/api/media/file/x.jpg) map to the upload they were imported from.
 */
type Entry = { wp: string; file?: string };
const INDEX = index as Record<string, Entry>;

export const WP_UPLOADS = "https://sancarloslife.com/wp-content/uploads/";
const REL = /^\d{4}\/\d{2}\/[^/\\]+\.(?:jpe?g|png|webp|gif|svg|avif|pdf)$/i;
const UPLOAD_URL = /https?:\/\/(?:www\.)?sancarloslife\.com\/wp-content\/uploads\/(\d{4}\/\d{2}\/)/gi;

/** "2022/07/x.jpg" when it's a plain upload path, else null. */
export function uploadPath(rel: string): string | null {
  return REL.test(rel) && !rel.includes("..") ? rel : null;
}

/** Storage key of a page photo. Library files use their bare file name (Payload's own key). */
export const pageKey = (rel: string) => `photos/${rel}`;

export const wpUrl = (rel: string) => WP_UPLOADS + rel.split("/").map(encodeURIComponent).join("/");

/** Points every WordPress upload address in a text (HTML, CSS, JSON) at this site. */
export const toPhotoPaths = (text: string) => text.replace(UPLOAD_URL, "/photos/$1");

const byFile = new Map<string, string>();
for (const e of Object.values(INDEX)) if (e.file) byFile.set(e.file, e.wp);

// File names used on pages, when a name occurs in one folder only (WordPress reuses names across months).
const byUse = new Map<string, string | null>();
for (const rel of uses as string[]) {
  const name = rel.split("/").pop() as string;
  byUse.set(name, byUse.has(name) && byUse.get(name) !== rel ? null : rel);
}

export type Resize = { width: number; height?: number };
/** The sizes src/collections/Media.ts makes, by the suffix Payload gives the file. */
const SIZE = /-(400x300|768x512|1920x\d+)(\.[a-z0-9]+)$/i;

export type LibrarySource = { rel: string; resize?: Resize };

/** Also: uploads WordPress has no record of, found by hand (src/content/photo-extras.json). */
function original(filename: string): string | null {
  const known = byFile.get(filename) ?? (extras as Record<string, string>)[filename] ?? INDEX[filename]?.wp ?? byUse.get(filename);
  if (known) return uploadPath(known);
  // A WordPress size saved as its own library item: same folder as the full photo.
  const full = filename.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, "$1");
  if (full === filename) return null;
  const parent = INDEX[full]?.wp ?? byUse.get(full);
  return parent ? uploadPath(parent.replace(/[^/]+$/, filename)) : null;
}

/** The upload a library file was made from, or null when it isn't a WordPress photo. */
export function librarySource(filename: string): LibrarySource | null {
  if (!filename || /[/\\]|\.\./.test(filename)) return null;
  if (byFile.has(filename)) return { rel: byFile.get(filename) as string };
  const m = filename.match(SIZE);
  if (m) {
    const rel = original(filename.replace(SIZE, "$2"));
    if (rel) return { rel, resize: resizeFor(m[1]) };
  }
  const rel = original(filename);
  return rel ? { rel } : null;
}

export function resizeFor(size: string): Resize {
  const [width, height] = size.split("x").map(Number);
  return width === 1920 ? { width } : { width, height };
}
