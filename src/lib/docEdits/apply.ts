import { JSDOM } from "jsdom";

import { sanitize } from "@/lib/sanitize";

/**
 * Applies on-page edits to a document's data (posts, city projects, desk pages,
 * events, places). Keys say where the words live:
 *
 *   f:<path>              a plain text field            f:title, f:sections.2.heading
 *   f:<path>~p<i>         the i-th paragraph of a text field (paragraphs split by blank lines)
 *   l:<field>.<path>      a text node in rich text      l:body.root.children.0.children.1
 *   h:<field>.<path>.n<i> the i-th text node of an HTML block inside rich text,
 *                         counted in the sanitized HTML the visitor sees
 *   h:<field>.<path>.i<i> the i-th photo of that HTML block (src swap)
 *   m:<path>              an upload field (the cover photo), by media file URL
 *
 * Every text edit carries the words the editor saw (`from`); an edit whose words
 * no longer match the saved draft is skipped and reported, so a save never
 * overwrites a change someone else made in the meantime.
 */

export type DocTextEdit = { from: string; to: string };
export type DocImageEdit = { src: string; alt: string; width?: number; height?: number; orig?: string };
export type DocEdits = { texts: Record<string, DocTextEdit>; images: Record<string, DocImageEdit> };
export type ApplyResult = { data: Record<string, unknown>; changed: string[]; skipped: string[]; touched: Set<string> };

const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);

const seg = (p: string) => p.split(".").map((s) => (/^\d+$/.test(s) ? Number(s) : s));

function getAt(obj: unknown, path: (string | number)[]): unknown {
  let cur: unknown = obj;
  for (const k of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string | number, unknown>)[k];
  }
  return cur;
}

function setAt(obj: unknown, path: (string | number)[], value: unknown): boolean {
  const parent = getAt(obj, path.slice(0, -1));
  if (parent === null || typeof parent !== "object") return false;
  (parent as Record<string | number, unknown>)[path[path.length - 1]] = value;
  return true;
}

/** Keeps the spaces around the words (rich text runs often start or end with one). */
const keepSpaces = (old: string, to: string) => `${old.match(/^\s*/)![0]}${to}${old.match(/\s*$/)![0]}`;

/** Text nodes of an HTML string in document order (the same walk the page uses). */
export function htmlTextNodes(doc: Document): Text[] {
  const out: Text[] = [];
  const walk = (n: Node) => {
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3) {
        if ((c.nodeValue ?? "").trim() && !SKIP.has((c.parentElement?.tagName ?? "").toUpperCase())) out.push(c as Text);
      } else if (c.nodeType === 1) walk(c);
    }
  };
  walk(doc.body);
  return out;
}

const parse = (html: string) => new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window.document;

/**
 * Changes the n-th visible text node (counted in the sanitized HTML) in the stored HTML.
 * The stored HTML can hold things the sanitizer drops, so the node is found again by its
 * words and by which occurrence of those words it is.
 */
function editHtmlText(stored: string, n: number, from: string, to: string): string | null {
  const shown = htmlTextNodes(parse(sanitize(stored))).map((t) => norm(t.nodeValue));
  if (shown[n] === undefined || shown[n] !== from) return null;
  const occurrence = shown.slice(0, n).filter((t) => t === from).length;
  const doc = parse(stored);
  const node = htmlTextNodes(doc).filter((t) => norm(t.nodeValue) === from)[occurrence];
  if (!node) return null;
  node.nodeValue = keepSpaces(node.nodeValue ?? "", to);
  return doc.body.innerHTML;
}

function editHtmlImage(stored: string, i: number, img: DocImageEdit): string | null {
  const doc = parse(stored);
  const all = Array.from(doc.body.querySelectorAll("img"));
  const el = (img.orig && all.find((x) => x.getAttribute("src") === img.orig)) || all[i];
  if (!el) return null;
  el.setAttribute("src", img.src);
  el.setAttribute("alt", img.alt);
  if (img.width) el.setAttribute("width", String(img.width));
  if (img.height) el.setAttribute("height", String(img.height));
  el.removeAttribute("srcset");
  el.removeAttribute("sizes");
  return doc.body.innerHTML;
}

/**
 * Returns a patched copy of `doc`. `mediaId` turns a media file URL into the id an upload
 * field stores (null: not in the library, so the photo edit is skipped).
 */
export async function applyDocEdits(
  doc: Record<string, unknown>,
  edits: DocEdits,
  mediaId: (src: string) => Promise<number | null>,
): Promise<ApplyResult> {
  const data = structuredClone(doc);
  const changed: string[] = [];
  const skipped: string[] = [];
  const touched = new Set<string>();

  for (const [key, e] of Object.entries(edits.texts ?? {})) {
    const to = norm(e?.to);
    const from = norm(e?.from);
    if (!to || to === from) continue;
    const [kind, full] = [key.slice(0, 2), key.slice(2)];
    const [rest, para] = full.split("~p");
    const path = seg(rest);
    let ok = false;
    if (kind === "f:" && para !== undefined) {
      const cur = getAt(data, path);
      if (typeof cur === "string") {
        // Paragraphs and the blank lines between them, so the other paragraphs keep their spacing.
        const parts = cur.split(/(\n\s*\n)/);
        const idx = parts.map((t, i) => (i % 2 === 0 && t.trim() ? i : -1)).filter((i) => i >= 0)[Number(para)];
        if (idx !== undefined && norm(parts[idx]) === from) {
          parts[idx] = keepSpaces(parts[idx], to);
          ok = setAt(data, path, parts.join(""));
        }
      }
    } else if (kind === "f:") {
      const cur = getAt(data, path);
      if (typeof cur === "string" && norm(cur) === from) ok = setAt(data, path, to);
    } else if (kind === "l:") {
      const node = getAt(data, path) as { type?: string; text?: string } | undefined;
      if (node?.type === "text" && norm(node.text) === from) {
        node.text = keepSpaces(node.text ?? "", to);
        ok = true;
      }
    } else if (kind === "h:") {
      const m = rest.match(/^(.*)\.n(\d+)$/);
      const block = m ? (getAt(data, seg(m[1])) as { fields?: { html?: string } } | undefined) : undefined;
      const next = block?.fields?.html !== undefined ? editHtmlText(block.fields.html, Number(m![2]), from, to) : null;
      if (next !== null && block?.fields) {
        block.fields.html = next;
        ok = true;
      }
    }
    if (ok) {
      changed.push(key);
      touched.add(String(path[0]));
    } else skipped.push(key);
  }

  for (const [key, img] of Object.entries(edits.images ?? {})) {
    const [kind, rest] = [key.slice(0, 2), key.slice(2)];
    let ok = false;
    if (kind === "m:") {
      const id = await mediaId(img.src);
      if (id !== null) ok = setAt(data, seg(rest), id);
    } else if (kind === "h:") {
      const m = rest.match(/^(.*)\.i(\d+)$/);
      const block = m ? (getAt(data, seg(m[1])) as { fields?: { html?: string } } | undefined) : undefined;
      const next = block?.fields?.html !== undefined ? editHtmlImage(block.fields.html, Number(m![2]), img) : null;
      if (next !== null && block?.fields) {
        block.fields.html = next;
        ok = true;
      }
    }
    if (ok) {
      changed.push(key);
      touched.add(rest.split(".")[0]);
    } else skipped.push(key);
  }
  return { data, changed, skipped, touched };
}
