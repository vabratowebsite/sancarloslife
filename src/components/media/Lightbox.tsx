"use client";

import { useEffect } from "react";

import { captionOf, isImageHref, largest } from "@/lib/lightbox/source";

import "./lightbox.css";

/**
 * Photo pop-ups for the whole site (both root layouts): a click on a photo opens it large, with its caption,
 * previous/next within the same gallery, swipe, arrow keys and Esc. It works on the page's plain HTML, so
 * photos in posts, desk pages, place pages and the pages copied from WordPress all get it.
 *
 * What opens: links to a photo file, gallery items, and content photos shown at 200px or wider.
 * What doesn't: photos inside a link or button (they already go somewhere), logos, icons, SVGs,
 * decoration, the header and footer, and anything while a page is being edited.
 */
type Shot = { src: string; alt: string; caption: string; el: HTMLElement };

/** Photos in one of these belong together: previous/next stays inside it. */
const GROUPS = "[data-lightbox-group], .et_pb_gallery, .ctl-wrapper, .tg-grid-wrapper, article, main, .scl-live";
/** Where a plain (unlinked) photo counts as content. */
const CONTENT = ".prose, [data-lightbox-group], .et_pb_image, .et_pb_text, .et_pb_gallery, .ctl-media, main figure, main img";
const SKIP = "header, footer, nav, form, button, dialog, [data-edit-img], [data-no-lightbox], [data-scl-href], .et-l--header, .et-l--footer, .et_pb_video, .et_pb_menu, .et_pb_blurb, .scl-widget [role=group]";

const visible = (el: Element) => (el as HTMLElement).offsetParent !== null || el.getClientRects().length > 0;

/** The photo behind an element, or null when it shouldn't open. */
function shotOf(el: Element): Shot | null {
  if (el.closest(SKIP)) return null;
  // Photo cards of the attractions and restaurants grids keep their file in a data attribute.
  const card = el.closest<HTMLElement>(".tg-item");
  const button = card?.querySelector<HTMLElement>("[data-tolb-type='image'][data-tolb-src]");
  if (card && button) {
    if (el.closest("a[href]")) return null;
    const title = card.querySelector(".tg-item-title")?.textContent;
    return { src: button.dataset.tolbSrc!, alt: button.dataset.tolbAlt ?? title ?? "", caption: captionOf(title, button.dataset.tolbAlt), el: card };
  }
  const link = el.closest<HTMLAnchorElement>("a[href]");
  const img = el.matches("img") ? (el as HTMLImageElement) : el.querySelector("img");
  if (link && !isImageHref(link.getAttribute("href"))) return null;
  if (!img && !link) return null;
  if (!link) {
    // No description means decoration, except in the copied pages, where many real photos lack one.
    if (!img!.alt.trim() && !img!.closest(".et_pb_image")) return null;
    if (/mark-(?:martinho-)?and-viv-(?:kelvin-of-)?vabrato/i.test(img!.src)) return null; // the agents' portrait in every contact box
    if (!img!.closest(CONTENT) || /\.svg(?:$|\?)/i.test(img!.src) || /logo/i.test(img!.src)) return null;
    if (img!.getBoundingClientRect().width < 200 && !img!.closest("[data-lightbox-group]")) return null;
  }
  const story = el.closest(".ctl-story");
  const caption = captionOf(
    el.closest("figure")?.querySelector("figcaption")?.textContent,
    story?.querySelector(".ctl-description em")?.textContent,
    link?.title,
    img?.alt,
  );
  return { src: link ? link.getAttribute("href")! : largest(img!.currentSrc && /_next\/image/.test(img!.currentSrc) ? img!.currentSrc : img!.src, img!.srcset), alt: img?.alt ?? "", caption, el: link ?? img! };
}

function groupOf(el: Element): Shot[] {
  const root = el.closest(GROUPS) ?? document.body;
  const seen = new Set<string>();
  const out: Shot[] = [];
  root.querySelectorAll("a[href] img, img, .tg-item").forEach((node) => {
    // Hidden slides of a gallery still belong to it; phone/desktop copies that aren't shown don't.
    if (!visible(node) && !node.closest(".et_pb_gallery, [data-lightbox-group]")) return;
    const shot = shotOf(node);
    if (!shot || seen.has(shot.src)) return;
    seen.add(shot.src);
    out.push(shot);
  });
  return out;
}

function buildDialog() {
  const dlg = document.createElement("dialog");
  dlg.className = "scl-lightbox";
  dlg.setAttribute("aria-label", "Photo");
  dlg.innerHTML = `
    <button type="button" class="scl-lb-close" aria-label="Close photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
    <button type="button" class="scl-lb-prev" aria-label="Previous photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg></button>
    <figure><img alt=""><p class="scl-lb-error" hidden>This photo didn't load.</p><figcaption><span class="scl-lb-text"></span><span class="scl-lb-count" aria-live="polite"></span></figcaption></figure>
    <button type="button" class="scl-lb-next" aria-label="Next photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8"/></svg></button>`;
  document.body.appendChild(dlg);
  return dlg;
}

export function Lightbox() {
  useEffect(() => {
    let dlg: HTMLDialogElement | null = null;
    let shots: Shot[] = [];
    let at = 0;
    let from: HTMLElement | null = null;

    const show = (n: number) => {
      if (!dlg) return;
      at = (n + shots.length) % shots.length;
      const shot = shots[at];
      const img = dlg.querySelector("img")!;
      const error = dlg.querySelector<HTMLElement>(".scl-lb-error")!;
      error.hidden = true;
      img.hidden = false;
      dlg.classList.add("is-loading");
      img.onload = () => dlg?.classList.remove("is-loading");
      img.onerror = () => {
        dlg?.classList.remove("is-loading");
        img.hidden = true;
        error.hidden = false;
      };
      img.src = shot.src;
      img.alt = shot.alt;
      dlg.querySelector(".scl-lb-text")!.textContent = shot.caption;
      dlg.querySelector(".scl-lb-count")!.textContent = shots.length > 1 ? `${at + 1} of ${shots.length}` : "";
      dlg.querySelectorAll<HTMLElement>(".scl-lb-prev, .scl-lb-next").forEach((b) => (b.hidden = shots.length < 2));
      // The next photo is fetched ahead, so paging feels instant.
      if (shots.length > 1) new Image().src = shots[(at + 1) % shots.length].src;
    };

    const open = (shot: Shot) => {
      if (!dlg) {
        dlg = buildDialog();
        const box = dlg;
        box.addEventListener("click", (e) => {
          const t = e.target as Element;
          if (t.closest(".scl-lb-prev")) show(at - 1);
          else if (t.closest(".scl-lb-next")) show(at + 1);
          else if (t.closest(".scl-lb-close") || !t.closest("img, figcaption")) box.close();
        });
        box.addEventListener("keydown", (e) => {
          if (e.key === "ArrowLeft") show(at - 1);
          else if (e.key === "ArrowRight") show(at + 1);
          else return;
          e.preventDefault();
        });
        let x = 0;
        let y = 0;
        box.addEventListener("touchstart", (e) => ([x, y] = [e.touches[0].clientX, e.touches[0].clientY]), { passive: true });
        box.addEventListener("touchend", (e) => {
          const dx = e.changedTouches[0].clientX - x;
          const dy = e.changedTouches[0].clientY - y;
          if (shots.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(at + (dx < 0 ? 1 : -1));
        });
        box.addEventListener("close", () => {
          document.documentElement.classList.remove("scl-lb-open");
          from?.focus({ preventScroll: true });
        });
      }
      from = shot.el;
      shots = groupOf(shot.el);
      if (!shots.some((s) => s.src === shot.src)) shots = [shot];
      document.documentElement.classList.add("scl-lb-open");
      dlg.showModal();
      show(shots.findIndex((s) => s.src === shot.src));
    };

    const editing = () => Boolean(document.querySelector("[data-edit-key], [data-edit-doc]"));
    const onClick = (e: MouseEvent | KeyboardEvent) => {
      if (!(e.target instanceof Element) || e.defaultPrevented || editing()) return;
      if (e instanceof KeyboardEvent) {
        if ((e.key !== "Enter" && e.key !== " ") || !e.target.matches("[data-lb]")) return;
      } else if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; // open in a new tab still works
      const hit = e.target.closest("img, a[href], .tg-item");
      const shot = hit && shotOf(hit);
      if (!shot) return;
      e.preventDefault();
      open(shot);
    };

    // Photos that open get a zoom cursor and, when they aren't links, a place in the Tab order.
    const mark = () => {
      if (editing()) return;
      document.querySelectorAll<HTMLElement>("main img, article img, .scl-live img, .tg-item").forEach((el) => {
        if (el.dataset.lb) return;
        const shot = shotOf(el);
        if (!shot) return;
        const target = shot.el;
        if (target.dataset.lb) return;
        target.dataset.lb = "1";
        if (target instanceof HTMLAnchorElement) return;
        target.setAttribute("role", "button");
        target.tabIndex = 0;
        target.setAttribute("aria-label", `Enlarge photo${shot.alt ? `: ${shot.alt}` : ""}`);
      });
    };
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(mark, 300);
    };
    later();
    const seen = new MutationObserver(later);
    seen.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", later);
    document.addEventListener("load", later, true); // each photo as it arrives (its size decides)
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onClick);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
      window.removeEventListener("load", later);
      document.removeEventListener("load", later, true);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onClick);
      dlg?.remove();
    };
  }, []);
  return null;
}
