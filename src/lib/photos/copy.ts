import "server-only";

import type { Payload } from "payload";

import uses from "@/content/photo-uses.json";
import type { Media } from "@/payload-types";

import { librarySource, pageKey, resizeFor, uploadPath, wpUrl } from "./paths";
import { BusyError, fromOldSite, resized, save, stored } from "./store";

/**
 * Copies the old site's photos into storage, a slice per call (the admin button calls it until done).
 * Safe to stop and repeat: what is already stored is skipped, nothing is overwritten or deleted.
 */
export type CopyCursor = { stage: "library" | "pages"; after: number };
export type CopyResult = { next: CopyCursor | null; copied: number; skipped: number; failed: string[]; position: number; total: number; waitSeconds?: number };

const BUDGET_MS = 25_000;
const PARALLEL = 3;

/** Uploads whose folder isn't in the photo index: ask WordPress by attachment id, then by name. */
async function lookUp(filename: string, attachmentId?: number | null): Promise<string | null> {
  const api = "https://sancarloslife.com/wp-json/wp/v2/media";
  const stem = filename.replace(/\.[a-z0-9]+$/i, "").replace(/-\d+x\d+$/, "");
  for (const url of [attachmentId ? `${api}/${attachmentId}?_fields=source_url,media_details` : "", `${api}?per_page=20&_fields=source_url,media_details&search=${encodeURIComponent(stem)}`]) {
    if (!url) continue;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.status === 429) throw new BusyError("The old site asked us to slow down");
    if (!res?.ok) continue;
    const data = (await res.json().catch(() => null)) as unknown;
    for (const item of (Array.isArray(data) ? data : [data]) as { source_url?: string; media_details?: { sizes?: Record<string, { source_url?: string }> } }[]) {
      const found = [item?.source_url, ...Object.values(item?.media_details?.sizes ?? {}).map((s) => s.source_url)];
      const hit = found.find((u) => u && (attachmentId && url.includes(`/${attachmentId}?`) ? u === item.source_url : decodeURIComponent(u.split("/").pop() ?? "") === filename));
      const rel = hit?.split("/wp-content/uploads/")[1];
      if (rel && uploadPath(decodeURIComponent(rel))) return decodeURIComponent(rel);
    }
  }
  return null;
}

type Tally = { copied: number; skipped: number; failed: string[] };

async function copyLibraryItem(doc: Media, t: Tally) {
  const names = [doc.filename, doc.sizes?.thumbnail?.filename, doc.sizes?.card?.filename, doc.sizes?.hero?.filename].filter((n): n is string => Boolean(n));
  const have = await Promise.all(names.map(stored));
  const todo = names.filter((_, i) => !have[i]);
  t.skipped += names.length - todo.length;
  if (!todo.length || !doc.filename) return;
  const rel = librarySource(doc.filename)?.rel ?? (await lookUp(doc.filename, doc.wpAttachmentId));
  const source = rel ? await fromOldSite(wpUrl(rel)) : null;
  if (!source) {
    t.failed.push(doc.filename);
    return;
  }
  for (const name of todo) {
    const size = name === doc.filename ? null : name.match(/-(\d+x\d+)\.[a-z0-9]+$/i)?.[1];
    await save(name, size ? await resized(source, resizeFor(size)) : source);
    t.copied++;
  }
}

async function copyPagePhoto(rel: string, t: Tally) {
  if (await stored(pageKey(rel))) {
    t.skipped++;
    return;
  }
  const source = await fromOldSite(wpUrl(rel));
  if (!source) t.failed.push(rel);
  else {
    await save(pageKey(rel), source);
    t.copied++;
  }
}

/** `giveUp`: report photos the old site keeps failing on instead of waiting for them again. */
export async function copyPhotos(payload: Payload, cursor: CopyCursor, giveUp = false): Promise<CopyResult> {
  const started = Date.now();
  const t: Tally = { copied: 0, skipped: 0, failed: [] };
  const pages = uses as string[];
  const library = (await payload.count({ collection: "media" })).totalDocs;
  const total = library + pages.length;
  let { stage, after } = cursor;
  let done = false;

  const result = async (waitSeconds?: number): Promise<CopyResult> => {
    const before = stage === "library" ? (await payload.count({ collection: "media", where: { id: { less_than_equal: after } } })).totalDocs : library + after;
    return { next: done ? null : { stage, after }, ...t, position: done ? total : before, total, ...(waitSeconds ? { waitSeconds } : {}) };
  };
  /** Runs one small group; an unreadable photo is reported and skipped, a busy old site pauses the copy. */
  const group = async (jobs: { name: string; run: () => Promise<void> }[]) => {
    const out = await Promise.allSettled(jobs.map((j) => j.run()));
    let busy = false;
    out.forEach((r, i) => {
      if (r.status === "fulfilled") return;
      if (r.reason instanceof BusyError && !giveUp) busy = true;
      else {
        giveUp = false; // only for the group that kept failing
        console.error("Photo copy failed", jobs[i].name, (r.reason as Error)?.name);
        t.failed.push(jobs[i].name);
      }
    });
    return busy;
  };

  while (Date.now() - started < BUDGET_MS) {
    if (stage === "library") {
      const { docs } = await payload.find({ collection: "media", where: { id: { greater_than: after } }, sort: "id", limit: PARALLEL, depth: 0, pagination: false });
      if (!docs.length) {
        stage = "pages";
        after = 0;
        continue;
      }
      if (await group(docs.map((d) => ({ name: d.filename ?? String(d.id), run: () => copyLibraryItem(d, t) })))) return result(30);
      after = docs[docs.length - 1].id;
    } else {
      const slice = pages.slice(after, after + PARALLEL);
      if (!slice.length) {
        done = true;
        break;
      }
      if (await group(slice.map((rel) => ({ name: rel, run: () => copyPagePhoto(rel, t) })))) return result(30);
      after += slice.length;
    }
  }
  return result();
}
