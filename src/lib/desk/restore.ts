import { JSDOM } from "jsdom";

/** Which piece of a guide section to draw: its opening block (`lead`, shown above the first heading) or the rest. */
export type GuidePart = false | "lead" | "rest";

/**
 * Gives pages made in the Operations Desk their original structure back.
 *
 * The desk import (scripts/migrate/90-desk-import.ts) kept every word and the desk's inner classes,
 * but turned the desk's <section>, <aside>, <article> and <details> wrappers into plain <div>s, so
 * bands, fact boxes, checklists, offers and fold-out questions lost their look. This rebuilds those
 * wrappers when the page is drawn (after sanitizing), so the stored drafts don't have to change and
 * content written later in either form looks the same. Styles: app/(site)/desk-content.css.
 *
 * `part`: the HTML is (a piece of) one section of a guide (desk-pages), whose FAQ, sources and offer live in
 * their own fields; the copies the import left at the end of the last section are dropped.
 */
export function restoreDesk(html: string, { part = false }: { part?: GuidePart } = {}): string {
  if (!/\b(scl-|class="k")/.test(html)) return html;
  const doc = new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window.document;
  const { body } = doc;
  const editing = Boolean(body.querySelector("[data-edit-key]"));

  const kids = (el: Element) => Array.from(el.children);
  const words = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const is = (el: Element | undefined, tag: string) => el?.tagName === tag.toUpperCase();
  /** Swaps an element's tag, keeping its content and classes. */
  const retag = (el: Element, tag: string, add = "") => {
    const out = doc.createElement(tag);
    for (const a of Array.from(el.attributes)) out.setAttribute(a.name, a.value);
    if (add) out.className = [el.className, add].filter(Boolean).join(" ");
    out.append(...Array.from(el.childNodes));
    el.replaceWith(out);
    return out;
  };
  const labelOf = (el: Element) => words(el.querySelector(".scl-label")).toLowerCase();

  // Questions: <div><h3>Q</h3>A</div> → <details>. In edit mode they stay plain: every word is in view, and
  // the space bar types instead of folding the answer.
  const questions = (root: Element) =>
    root.querySelectorAll("div").forEach((d) => {
      if (editing || d.className || !is(d.children[0], "h3") || d.children.length < 2) return;
      retag(d.children[0], "summary");
      retag(d, "details");
    });

  /** "Contact: City Hall" paragraphs → label/value rows. */
  const factRows = (box: Element) =>
    kids(box).forEach((p) => {
      const label = p.firstElementChild;
      if (!is(p, "p") || !is(label ?? undefined, "strong")) return;
      if (!editing) label!.textContent = words(label).replace(/:$/, "");
      const value = doc.createElement("div");
      value.append(...Array.from(p.childNodes).filter((n) => n !== label));
      p.append(value);
      retag(p, "div", "row");
    });

  /** Class-less boxes, recognized by what is in them. */
  const boxes = (root: Element) =>
    root.querySelectorAll("div").forEach((d) => {
      if (d.className) return;
      const c = kids(d);
      if (c[0]?.classList.contains("k")) retag(d, "aside", body.querySelector(".scl-wrap") ? "scl-cta soft" : "scl-cta");
      else if (is(c[0], "h3") && c.length > 1 && c.slice(1).every((x) => is(x, "ul") || is(x, "ol"))) retag(d, "aside", "scl-bulletbox");
      else if (is(c[0], "h3") && c.length > 1 && c.slice(1).every((x) => is(x, "p") && is(x.firstElementChild ?? undefined, "strong"))) {
        factRows(d);
        retag(d, "aside", "scl-infobox");
      }
    });

  // The desk's own inline spacing isn't needed; desk-content.css sets it.
  body.querySelectorAll("[style]").forEach((el) => el.removeAttribute("style"));

  // The desk linked its home value page, which lives at /sell-my-house/ on this site.
  body.querySelectorAll('a[href^="/home-value/"]').forEach((a) => a.setAttribute("href", a.getAttribute("href")!.replace("/home-value/", "/sell-my-house/")));

  if (body.querySelector(".scl-wrap")) project();
  else if (part) guidePart();
  else article();

  function project() {
    for (const el of kids(body)) {
      const wrap = el.classList.contains("scl-wrap") ? el : el.firstElementChild;
      if (!wrap?.classList.contains("scl-wrap")) continue;
      if (!words(el)) {
        el.remove();
        continue;
      }
      if (wrap.querySelector(".scl-answer, .scl-track")) {
        // The page draws the breadcrumb, label and title above this; the label moves up there.
        wrap.querySelector(".scl-label")?.remove();
        retag(el, "section", "scl-hero scl-hero-rest");
        continue;
      }
      const label = labelOf(el);
      if (/^frequently asked/.test(label)) questions(wrap);
      wrap.querySelectorAll(".scl-q3 > div").forEach((d) => retag(d, "article"));
      boxes(wrap);
      if (el === wrap) continue; // the offer box sits between the bands
      const band = BANDS.find(([re]) => re.test(label))?.[1] ?? "";
      retag(el, "section", ["scl-sec", band].filter((c) => c && !el.classList.contains(c)).join(" "));
    }
  }

  function article() {
    // The article column: the import left it as one class-less wrapper.
    const only = kids(body);
    const root = only.length === 1 && is(only[0], "div") && !only[0].className ? retag(only[0], "div", "scl-post-body") : body;
    kids(root).forEach((el) => {
      if (!is(el, "div") || el.className) return;
      const label = labelOf(el);
      if (/^frequently asked/.test(label)) {
        questions(el);
        retag(el, "section", "scl-faq");
      } else if (/^sources/.test(label)) retag(el, "section", "scl-sources");
    });
    boxes(root);
  }

  function guidePart() {
    const lead = body.querySelector(":scope > .scl-lead");
    if (part === "lead") {
      body.replaceChildren(...(lead ? [lead] : []));
      if (lead) boxes(lead);
      return;
    }
    lead?.remove();
    const k = body.querySelector(":scope > p.k");
    if (k) for (let n: Element | null = k; n; ) {
      const next: Element | null = n.nextElementSibling;
      n.remove();
      n = next;
    }
    body.querySelectorAll(":scope > .scl-label, :scope > .scl-method").forEach((n) => n.remove());
    boxes(body);
    body.querySelectorAll(":scope > h3").forEach((h) => {
      const list = h.nextElementSibling;
      if (!list || !(is(list, "ul") || is(list, "ol"))) return;
      const box = doc.createElement("aside");
      box.className = "scl-bulletbox";
      h.before(box);
      box.append(h, list);
    });
  }

  return body.innerHTML;
}

/** The background each section had in the desk, by its label. */
const BANDS: [RegExp, string][] = [
  [/^the three questions|^citizen voice|^how to speak up/, "scl-band-cream"],
  [/^who is affected|^how to get involved|^how we report$/, "scl-band-mint"],
  [/^frequently asked/, "scl-faq"],
];

/** The kicker label a project page had above its title ("STREETS AND | SAFETY"), from its stored body. */
export function deskLabel(html: string): [string, string] | null {
  const m = html.match(/<p class="scl-label">([^<]*)(?:<span class="navy">([^<]*)<\/span>)?/);
  return m && html.indexOf(m[0]) < html.search(/scl-(answer|track)"/) ? [m[1].trim(), (m[2] ?? "").trim()] : null;
}
