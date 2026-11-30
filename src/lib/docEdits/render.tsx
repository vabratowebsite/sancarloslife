import "server-only";

import { JSDOM } from "jsdom";
import { draftMode, headers } from "next/headers";
import { cache, type ReactNode } from "react";

import { isStaffUser } from "@/access/roles";
import { htmlTextNodes } from "@/lib/docEdits/apply";
import { getPayloadClient } from "@/lib/payload";

/**
 * On-page editing for documents in the review queue (posts, city projects, desk pages,
 * events, restaurants and shops). In edit mode a staff member sees the latest draft on
 * the real page; every editable piece carries data-edit-key (words) or data-edit-img
 * (photos), and the editor bar saves the changes as a new draft (see docEdits/apply.ts
 * for the keys). Outside edit mode these helpers render plain content.
 */

export type DocCollection = "posts" | "city-projects" | "desk-pages" | "events" | "places";

type DocTarget = { collection: DocCollection; id: string | number; path: string; title: string; locked?: string };

const store = cache(() => ({ doc: null as DocTarget | null, editing: false }));

/** True when the visitor is a signed-in staff member with edit mode on. */
export const staffEditing = cache(async (): Promise<boolean> => {
  if (!(await draftMode()).isEnabled) return false;
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });
  return isStaffUser(user);
});

/** The latest draft of a document by slug, for staff in edit mode (else null). */
export async function getDraftBySlug<T>(collection: DocCollection, slug: string, where: Record<string, unknown> = {}): Promise<T | null> {
  if (!(await staffEditing())) return null;
  const payload = await getPayloadClient();
  const res = await payload.find({
    collection,
    where: { slug: { equals: slug }, ...where },
    limit: 1,
    depth: 1,
    ...(collection === "events" ? {} : { draft: true }),
  } as Parameters<typeof payload.find>[0]);
  return (res.docs[0] as T) ?? null;
}

/** Call before rendering a document's page; edit markers appear only for staff in edit mode. */
export async function editableDoc(target: DocTarget) {
  const s = store();
  s.doc = target;
  s.editing = await staffEditing();
}

export const docEditing = () => store().editing;

/** Editable words from a plain text field: <F k="title">{doc.title}</F>. */
export function F({ k, children }: { k: string; children: string | null | undefined }): ReactNode {
  const text = children ?? "";
  if (!docEditing() || !text) return text;
  return (
    <span data-edit-key={`f:${k}`} data-orig={text}>
      {text}
    </span>
  );
}

/** One paragraph of a multi-paragraph text field (paragraphs split by blank lines). */
export function FP({ k, i, children }: { k: string; i: number; children: string }): ReactNode {
  if (!docEditing() || !children) return children;
  return (
    <span data-edit-key={`f:${k}~p${i}`} data-orig={children.replace(/\s+/g, " ").trim()}>
      {children}
    </span>
  );
}

/** Attributes for an editable cover photo (an upload field). */
export function docImgAttrs(k: string, img: { src: string; alt?: string; width: number; height: number } | null | undefined) {
  if (!docEditing() || !img) return {};
  return {
    "data-edit-img": `m:${k}`,
    "data-w": img.width,
    "data-h": img.height,
    "data-edit-src": img.src,
    "data-edit-orig": img.src,
    "data-edit-alt": img.alt ?? "",
  };
}

type LexNode = { type?: string; text?: string; children?: LexNode[]; fields?: { blockType?: string; html?: string }; $ek?: string; $hk?: string };

/**
 * Marks every text node and HTML block of a rich text value with its key, so the
 * converters in RichText can wrap them (only in edit mode; otherwise returns `data`).
 */
export function markRichText(data: unknown, field: string): unknown {
  if (!docEditing() || !data || typeof data !== "object") return data;
  const copy = structuredClone(data) as { root?: LexNode };
  const walk = (node: LexNode, path: string) => {
    if (node.type === "text") node.$ek = `l:${field}.${path}`;
    if (node.type === "block" && node.fields?.blockType === "rawHtml") node.$hk = `h:${field}.${path}`;
    node.children?.forEach((c, i) => walk(c, `${path}.children.${i}`));
  };
  if (copy.root) walk(copy.root, "root");
  return copy;
}

/** Numbers the visible words and photos of a sanitized HTML block for the editor. */
export function markHtml(html: string, key: string): string {
  const doc = new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window.document;
  htmlTextNodes(doc).forEach((node, i) => {
    const span = doc.createElement("span");
    span.setAttribute("data-edit-key", `${key}.n${i}`);
    span.setAttribute("data-orig", (node.nodeValue ?? "").replace(/\s+/g, " ").trim());
    node.parentNode!.insertBefore(span, node);
    span.appendChild(node);
  });
  Array.from(doc.body.querySelectorAll("img")).forEach((img, i) => {
    const src = img.getAttribute("src") || "";
    img.setAttribute("data-edit-img", `${key}.i${i}`);
    img.setAttribute("data-w", img.getAttribute("width") || "");
    img.setAttribute("data-h", img.getAttribute("height") || "");
    img.setAttribute("data-edit-src", src);
    img.setAttribute("data-edit-orig", src);
    img.setAttribute("data-edit-alt", img.getAttribute("alt") || "");
  });
  return doc.body.innerHTML;
}

/** Hidden marker: tells the editor bar which document this page shows. */
export function DocMarker(): ReactNode {
  const { doc: d, editing } = store();
  if (!d) return null;
  // Outside edit mode: only where the "Edit this page" button should send editors.
  if (!editing) return <div hidden data-edit-launch data-edit-path={d.path} />;
  return <div hidden data-edit-doc={d.collection} data-edit-id={String(d.id)} data-edit-path={d.path} data-edit-title={d.title} data-edit-locked={d.locked ?? ""} />;
}
