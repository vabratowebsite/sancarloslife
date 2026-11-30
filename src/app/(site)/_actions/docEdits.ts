"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { isStaffUser } from "@/access/roles";
import { applyDocEdits, type DocEdits } from "@/lib/docEdits/apply";
import type { DocCollection } from "@/lib/docEdits/render";
import { getPayloadClient } from "@/lib/payload";

/**
 * Saves on-page edits to a document in the review queue as a new draft. The live page
 * never changes here: drafts wait in /admin/desk until someone approves them. Events
 * have no drafts, so only events that aren't published can be edited on the page.
 */

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; message: string };

const COLLECTIONS: DocCollection[] = ["posts", "city-projects", "desk-pages", "events", "places"];
const KEY = /^[fhlm]:[a-zA-Z0-9_.$~-]{1,200}$/;
const okPath = (p: string) => p.startsWith("/") && !p.startsWith("//") && p.length < 300;
const okSrc = (s: string) => /^\/api\/media\/file\/[^/?#]+$/.test(s) || /^https:\/\/[^/]+\/[^?#]*\.(jpe?g|png|webp)$/i.test(s);

async function editor() {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });
  if (!isStaffUser(user)) throw new Error("not-allowed");
  return { payload, user: user! };
}

function clean(input: DocEdits): DocEdits {
  const texts: DocEdits["texts"] = {};
  for (const [k, v] of Object.entries(input?.texts ?? {})) {
    if (!KEY.test(k) || k.startsWith("m:") || typeof v?.to !== "string") continue;
    texts[k] = { from: String(v.from ?? "").slice(0, 10000), to: v.to.slice(0, 10000) };
  }
  const images: DocEdits["images"] = {};
  for (const [k, v] of Object.entries(input?.images ?? {})) {
    if (!KEY.test(k) || !(k.startsWith("m:") || k.startsWith("h:")) || !v || !okSrc(String(v.src))) continue;
    images[k] = {
      src: String(v.src),
      alt: String(v.alt ?? "").slice(0, 300),
      width: Math.round(Number(v.width)) || undefined,
      height: Math.round(Number(v.height)) || undefined,
      orig: typeof v.orig === "string" ? v.orig.slice(0, 500) : undefined,
    };
  }
  return { texts, images };
}

const hasDrafts = (c: DocCollection) => c !== "events";

/** Fields Payload manages itself, never sent back in an update. */
const SYSTEM = new Set(["id", "createdAt", "updatedAt", "_status", "review"]);

async function reviewAfterEdit(doc: { review?: { state?: string; source?: string; note?: string } }, who: string) {
  const r = doc.review ?? {};
  const stamp = `[edited on the page by ${who}, ${new Date().toISOString().slice(0, 10)}]`;
  return {
    ...r,
    // Anything edited on the page goes (back) to the queue, so a person approves it before it is live.
    state: "in-review",
    source: r.source || "editor",
    note: r.note?.includes(stamp) ? r.note : [r.note, stamp].filter(Boolean).join("\n"),
  };
}

export async function saveDocEdits(collection: DocCollection, id: string, path: string, input: DocEdits): Promise<Result<{ changes: number; skipped: number }>> {
  if (!COLLECTIONS.includes(collection) || !/^\d{1,12}$/.test(id) || !okPath(path)) return { ok: false, message: "Unknown page" };
  try {
    const { payload, user } = await editor();
    const doc = (await payload.findByID({ collection, id, depth: 0, ...(hasDrafts(collection) ? { draft: true } : {}) } as Parameters<typeof payload.findByID>[0])) as unknown as Record<string, unknown>;
    if (!hasDrafts(collection) && (doc.status === "published" || doc.status === "archived")) {
      return { ok: false, message: "This event is already on the calendar. Change published events in the admin, so the live calendar never changes by accident." };
    }
    const mediaId = async (src: string) => {
      const filename = decodeURIComponent(src.replace(/^\/api\/media\/file\//, ""));
      if (filename === src) return null;
      // The photo picker hands over a size variant (card or hero) as often as the original.
      const m = await payload.find({
        collection: "media",
        where: { or: ["filename", "sizes.card.filename", "sizes.hero.filename", "sizes.thumbnail.filename"].map((f) => ({ [f]: { equals: filename } })) },
        limit: 1,
        depth: 0,
      });
      return (m.docs[0]?.id as number | undefined) ?? null;
    };
    const res = await applyDocEdits(doc, clean(input), mediaId);
    if (!res.changed.length) {
      return res.skipped.length
        ? { ok: false, message: "Nothing was saved: the draft changed since you opened it. Press Discard to load the latest draft, then make your change again." }
        : { ok: true, data: { changes: 0, skipped: 0 } };
    }
    const data: Record<string, unknown> = {};
    for (const f of res.touched) if (!SYSTEM.has(f)) data[f] = res.data[f];
    data.review = await reviewAfterEdit(doc as { review?: { state?: string; source?: string; note?: string } }, String((user as { name?: string }).name || user.email));
    await payload.update({ collection, id, data, user, overrideAccess: false, ...(hasDrafts(collection) ? { draft: true } : {}) } as Parameters<typeof payload.update>[0]);
    revalidatePath(path);
    return { ok: true, data: { changes: res.changed.length, skipped: res.skipped.length } };
  } catch (e) {
    if (e instanceof Error && e.message === "not-allowed") return { ok: false, message: "Your sign-in has expired or you can't edit pages. Sign in again." };
    console.error("saveDocEdits", e);
    return { ok: false, message: "Couldn't save. Check your connection and try again." };
  }
}

export type DocVersionRow = { id: string; updatedAt: string; status: string };

/** The last 10 saved versions of a document, newest first. */
export async function listDocVersions(collection: DocCollection, id: string): Promise<Result<{ history: DocVersionRow[] }>> {
  if (!COLLECTIONS.includes(collection) || !/^\d{1,12}$/.test(id)) return { ok: false, message: "Unknown page" };
  try {
    const { payload } = await editor();
    const v = await payload.findVersions({ collection, where: { parent: { equals: id } }, sort: "-updatedAt", limit: 11, depth: 0 });
    return {
      ok: true,
      data: {
        history: v.docs.slice(1).map((d) => ({
          id: String(d.id),
          updatedAt: d.updatedAt,
          status: String((d.version as { _status?: string })._status ?? ""),
        })),
      },
    };
  } catch {
    return { ok: false, message: "Couldn't load versions." };
  }
}

/** Brings an earlier version back as the newest draft (the live page doesn't change). */
export async function restoreDocVersion(collection: DocCollection, id: string, path: string, versionId: string): Promise<Result> {
  if (!COLLECTIONS.includes(collection) || !/^\d{1,12}$/.test(id) || !okPath(path)) return { ok: false, message: "Unknown page" };
  try {
    const { payload, user } = await editor();
    const v = await payload.findVersionByID({ collection, id: versionId, depth: 0 });
    if (String(v.parent) !== id) return { ok: false, message: "That version belongs to another page." };
    if (!hasDrafts(collection)) {
      const cur = (await payload.findByID({ collection, id, depth: 0 })) as unknown as { status?: string };
      if (cur.status === "published" || cur.status === "archived") return { ok: false, message: "This event is already on the calendar. Change it in the admin." };
    }
    const data = Object.fromEntries(Object.entries(v.version as unknown as Record<string, unknown>).filter(([k]) => !SYSTEM.has(k)));
    const doc = (await payload.findByID({ collection, id, depth: 0, ...(hasDrafts(collection) ? { draft: true } : {}) } as Parameters<typeof payload.findByID>[0])) as unknown as { review?: { state?: string; source?: string; note?: string } };
    data.review = await reviewAfterEdit(doc, String((user as { name?: string }).name || user.email));
    await payload.update({ collection, id, data, user, overrideAccess: false, ...(hasDrafts(collection) ? { draft: true } : {}) } as Parameters<typeof payload.update>[0]);
    revalidatePath(path);
    return { ok: true };
  } catch {
    return { ok: false, message: "Couldn't restore. Try again." };
  }
}
