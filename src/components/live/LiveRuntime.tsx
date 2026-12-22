"use client";

import { useEffect } from "react";

const PLUS =
  '<svg class="dt-icons dt-open-icon" xmlns="http://www.w3.org/2000/svg" height="1em" viewBox="0 0 448 512" aria-hidden="true"><path d="M256 80c0-17.7-14.3-32-32-32s-32 14.3-32 32V224H48c-17.7 0-32 14.3-32 32s14.3 32 32 32H192V432c0 17.7 14.3 32 32 32s32-14.3 32-32V288H400c17.7 0 32-14.3 32-32s-14.3-32-32-32H256V80z"/></svg>';
const CROSS =
  '<svg class="dt-icons dt-close-icon" xmlns="http://www.w3.org/2000/svg" height="1em" viewBox="0 0 384 512" aria-hidden="true"><path d="M342.6 150.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 210.7 86.6 105.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L146.7 256 41.4 361.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 301.3 297.4 406.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.3 256 342.6 150.6z"/></svg>';

/** Phone menus: Divi copies the desktop menu into ul.et_mobile_menu and the hamburger opens it. */
function mobileMenus(off: (() => void)[]) {
  document.querySelectorAll<HTMLElement>(".et_mobile_nav_menu").forEach((wrap, n) => {
    const menuModule = wrap.closest(".et_pb_menu, .et_pb_fullwidth_menu");
    const source = menuModule?.querySelector<HTMLUListElement>(".et-menu-nav > ul, nav > ul");
    const bar = wrap.querySelector<HTMLElement>(".mobile_nav");
    if (!source || !bar || bar.querySelector("ul.et_mobile_menu")) return;
    const menu = source.cloneNode(true) as HTMLUListElement;
    menu.removeAttribute("id");
    menu.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    menu.className = "et_mobile_menu";
    menu.id = `scl-mobile-menu-${n}`;
    menu.style.display = "none";
    // Sub-menus fold away behind a +/× button (the live site's "collapsible mobile menu" script).
    menu.querySelectorAll<HTMLLIElement>("li.menu-item-has-children").forEach((li) => {
      const t = document.createElement("a");
      t.href = "#";
      t.className = "mobile-toggle";
      t.setAttribute("aria-label", "Toggle sub menu");
      t.setAttribute("aria-expanded", "false");
      t.innerHTML = PLUS + CROSS;
      t.addEventListener("click", (e) => {
        e.preventDefault();
        const open = li.classList.toggle("dt-open");
        li.querySelector(":scope > ul.sub-menu")?.classList.toggle("visible", open);
        t.setAttribute("aria-expanded", String(open));
      });
      li.appendChild(t);
    });
    bar.appendChild(menu);
    const icon = bar.querySelector<HTMLElement>(".mobile_menu_bar");
    if (icon) {
      icon.setAttribute("role", "button");
      icon.setAttribute("tabindex", "0");
      icon.setAttribute("aria-label", "Menu");
      icon.setAttribute("aria-controls", menu.id);
      icon.setAttribute("aria-expanded", "false");
    }
    const toggle = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
      if (!(e.target instanceof Element) || !e.target.closest(".mobile_menu_bar")) return;
      e.preventDefault();
      const open = bar.classList.contains("closed");
      bar.classList.toggle("closed", !open);
      bar.classList.toggle("opened", open);
      menu.style.display = open ? "block" : "none";
      icon?.setAttribute("aria-expanded", String(open));
    };
    bar.addEventListener("click", toggle);
    bar.addEventListener("keydown", toggle);
    off.push(() => {
      bar.removeEventListener("click", toggle);
      bar.removeEventListener("keydown", toggle);
      menu.remove();
    });
  });
}

/** Accordions and toggles: the title opens its content; an accordion keeps one item open. */
function toggles(off: (() => void)[]) {
  const onClick = (e: Event) => {
    if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
    const title = e.target instanceof Element ? e.target.closest(".et_pb_toggle_title") : null;
    const item = title?.closest<HTMLElement>(".et_pb_toggle");
    if (!title || !item) return;
    e.preventDefault();
    const open = !item.classList.contains("et_pb_toggle_open");
    const accordion = item.closest(".et_pb_accordion");
    if (accordion && !open) return; // an accordion always keeps one item open
    if (accordion) {
      accordion.querySelectorAll<HTMLElement>(".et_pb_toggle").forEach((other) => {
        other.classList.remove("et_pb_toggle_open");
        other.classList.add("et_pb_toggle_close");
        other.querySelector(".et_pb_toggle_title")?.setAttribute("aria-expanded", "false");
      });
    }
    item.classList.toggle("et_pb_toggle_open", open);
    item.classList.toggle("et_pb_toggle_close", !open);
    title.setAttribute("aria-expanded", String(open));
  };
  document.querySelectorAll<HTMLElement>(".et_pb_toggle_title").forEach((t) => {
    t.setAttribute("role", "button");
    t.setAttribute("tabindex", "0");
    t.setAttribute("aria-expanded", String(!!t.closest(".et_pb_toggle_open")));
  });
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onClick);
  off.push(() => {
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onClick);
  });
}

/** Whole-module links (Divi "module link"): a click anywhere on the module follows it. */
function moduleLinks(off: (() => void)[]) {
  const onClick = (e: MouseEvent) => {
    if (!(e.target instanceof Element) || e.target.closest("a, button, input, select, textarea")) return;
    const el = e.target.closest<HTMLElement>("[data-scl-href]");
    const href = el?.dataset.sclHref;
    if (href) window.location.href = href;
  };
  document.querySelectorAll<HTMLElement>("[data-scl-href]").forEach((el) => (el.style.cursor = "pointer"));
  document.addEventListener("click", onClick);
  off.push(() => document.removeEventListener("click", onClick));
}

/** Sticky sections (the header): pinned to the top once the page scrolls past them, like Divi's sticky option. */
function sticky(off: (() => void)[]) {
  document.querySelectorAll<HTMLElement>("[data-scl-sticky='top']").forEach((el) => {
    const holder = document.createElement("div");
    holder.className = "et_pb_sticky_placeholder";
    holder.style.display = "none";
    el.before(holder);
    let start = 0;
    const measure = () => {
      if (!el.classList.contains("et_pb_sticky")) start = el.getBoundingClientRect().top + window.scrollY;
    };
    const onScroll = () => {
      const stuck = window.scrollY > start;
      if (stuck === el.classList.contains("et_pb_sticky")) return;
      if (stuck) {
        holder.style.height = `${el.offsetHeight}px`;
        holder.style.display = "block";
      } else holder.style.display = "none";
      el.classList.toggle("et_pb_sticky", stuck);
      el.classList.toggle("et_pb_sticky--top", stuck);
      el.style.position = stuck ? "fixed" : "";
      el.style.top = stuck ? "0" : "";
      el.style.left = stuck ? "0" : "";
      el.style.width = stuck ? "100%" : "";
      el.style.zIndex = stuck ? "10000" : "";
    };
    measure();
    onScroll();
    const onResize = () => {
      measure();
      onScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    off.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      holder.remove();
    });
  });
}

/** Strong Testimonials: "Read more" swaps the excerpt for the full text. */
function readMore(off: (() => void)[], relayout: () => void) {
  const onClick = (e: Event) => {
    if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
    const btn = e.target instanceof Element ? e.target.closest<HTMLElement>(".readmore-toggle") : null;
    const id = btn?.getAttribute("aria-controls");
    const full = id ? document.getElementById(id) : null;
    const excerpt = full?.parentElement?.querySelector<HTMLElement>(".readmore-excerpt");
    if (!btn || !full || !excerpt) return;
    e.preventDefault();
    const open = btn.getAttribute("aria-expanded") !== "true";
    full.hidden = !open;
    excerpt.hidden = open;
    btn.setAttribute("aria-expanded", String(open));
    const label = btn.querySelector<HTMLElement>(".readmore-text");
    const sr = label?.querySelector(".screen-reader-text");
    if (label) {
      label.firstChild!.textContent = (open ? label.dataset.lessText : label.dataset.moreText) ?? label.firstChild!.textContent;
      if (sr && !label.contains(sr)) label.appendChild(sr);
    }
    relayout();
  };
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onClick);
  off.push(() => {
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onClick);
  });
}

/** Outer height of an element, margins included (what Masonry measures). */
function outer(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return { h: el.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom) };
}

/**
 * Masonry layout as the WordPress plugins ran it (Masonry.js): every item keeps its CSS width,
 * columns are as wide as the first item, and each item drops into the shortest column.
 */
function placeMasonry(grid: HTMLElement, items: HTMLElement[], gutter: number) {
  // The old height stays while items are measured, and overrides.css keeps these grids out of the browser's
  // scroll anchoring: otherwise each photo that loads throws the reader somewhere else on the page.
  items.forEach((it) => Object.assign(it.style, { position: "", left: "", top: "", marginLeft: "", marginRight: "" }));
  if (!items.length) return;
  // Horizontal margins are left out: a centred item's "auto" margins would read as the whole row.
  const colW = items[0].offsetWidth;
  const cols = Math.max(1, Math.floor((grid.clientWidth + gutter + 1) / (colW + gutter)));
  if (cols === 1) {
    grid.style.height = "";
    return;
  }
  const gs = getComputedStyle(grid);
  const padTop = parseFloat(gs.paddingTop);
  const padLeft = parseFloat(gs.paddingLeft);
  const heights = new Array(cols).fill(0);
  grid.style.position = "relative";
  for (const it of items) {
    const c = heights.indexOf(Math.min(...heights));
    const left = padLeft + c * (colW + gutter);
    Object.assign(it.style, { position: "absolute", left: `${left}px`, top: `${padTop + heights[c]}px`, marginLeft: "0", marginRight: "0" });
    heights[c] += outer(it).h;
  }
  // Masonry sizes the container's content box (box-sizing aside, padding stays as styled).
  grid.style.height = `${Math.max(...heights) + (gs.boxSizing === "border-box" ? padTop + parseFloat(gs.paddingBottom) : 0)}px`;
}

/** Strong Testimonials' masonry grid (gutter from its .gutter-sizer width, a percentage). */
function testimonials(grid: HTMLElement) {
  const items = [...grid.querySelectorAll<HTMLElement>(":scope > .wpmtst-testimonial")];
  const cols = Number(/columns-(\d)/.exec(grid.className)?.[1] ?? 1);
  const itemW = items[0]?.offsetWidth ?? 0;
  const gutter = cols > 1 ? Math.max(0, (grid.clientWidth - cols * itemW) / (cols - 1)) : 0;
  placeMasonry(grid, items, gutter);
}

/** Cool Timeline's "compact" layout: two masonry columns, stories marked left/right like the plugin does. */
function compactTimeline(grid: HTMLElement) {
  const stories = [...grid.querySelectorAll<HTMLElement>(":scope > .ctl-story")];
  placeMasonry(grid, stories, 0);
  let left = 0;
  let right = 0;
  stories.forEach((el, i) => {
    el.classList.remove("ctl-story-left", "ctl-story-right", "ctl-left-odd", "ctl-left-even", "ctl-right-odd", "ctl-right-even");
    if (el.offsetLeft <= 0) el.classList.add("ctl-story-left", left++ % 2 === 0 ? "ctl-left-odd" : "ctl-left-even");
    else el.classList.add("ctl-story-right", right++ % 2 === 0 ? "ctl-right-odd" : "ctl-right-even");
    const prev = stories[i - 1];
    if (!prev) return;
    const diff = el.offsetTop - prev.offsetTop;
    const icon = el.querySelector<HTMLElement>(".ctl-icon, .ctl-icondot");
    const need = (icon?.offsetHeight ?? 0) + 12;
    if (diff < need) {
      el.classList.remove("ctl-compact-up");
      el.classList.add("ctl-compact-down");
      el.style.setProperty("--ctw-compact-top-spacing", `${need - diff - 5}px`);
      prev.classList.remove("ctl-compact-down");
      prev.classList.add("ctl-compact-up");
    }
  });
  // The plugin lays the grid out again on load, with the spacing classes above in place.
  placeMasonry(grid, stories, 0);
  grid.querySelectorAll(".ctl-icon").forEach((e) => e.classList.add("showit"));
  grid.querySelectorAll(".ctl-title").forEach((e) => e.classList.add("showit-after"));
}

/** Value for the current screen width from The Grid's [[maxWidth, value], ...] settings. */
function atWidth(json: string | undefined, fallback: number) {
  try {
    const steps = JSON.parse(json ?? "[]") as [number, number][];
    const w = window.innerWidth;
    return (steps.find(([max]) => w <= max) ?? steps[steps.length - 1] ?? [0, fallback])[1];
  } catch {
    return fallback;
  }
}

/**
 * The Grid (WordPress plugin) layouts: columns and gutters per screen width; "grid" items share one
 * height (width / ratio), "masonry" items keep their own; "vertical" grids stack in columns, "horizontal"
 * ones run sideways as a slider with arrows.
 */
function theGrid(holder: HTMLElement) {
  const d = holder.dataset;
  const items = [...holder.querySelectorAll<HTMLElement>(":scope > .tg-item")].filter((it) => !it.hidden);
  const slider = holder.parentElement as HTMLElement;
  const wrapper = holder.closest<HTMLElement>(".tg-grid-wrapper");
  if (!items.length || !wrapper) return;
  if (d.fullwidth === "1") {
    // Full-width grids span the whole window, whatever column they sit in.
    wrapper.style.left = "0px";
    const offset = wrapper.getBoundingClientRect().left;
    Object.assign(wrapper.style, { position: "relative", left: `${-offset}px`, width: `${document.documentElement.clientWidth}px` });
    if (slider !== wrapper) slider.style.padding = "0px";
  }
  const cols = Math.max(1, atWidth(d.cols, 1));
  const gutter = atWidth(d.gutters, 0);
  const W = slider.clientWidth - parseFloat(getComputedStyle(slider).paddingLeft) - parseFloat(getComputedStyle(slider).paddingRight);
  const itemW = (W - gutter * (cols - 1)) / cols;
  const fixedH = d.style === "grid" ? itemW / (parseFloat(d.ratio || "1") || 1) : 0;
  items.forEach((it) => {
    Object.assign(it.style, { position: "absolute", width: `${itemW}px`, height: fixedH ? `${fixedH}px` : "", opacity: "1", visibility: "visible" });
  });
  const horizontal = d.layout === "horizontal";
  if (!horizontal && d.fitrows === "1") {
    // "Fit rows": cards fill each row left to right; the next row starts below the row's tallest card.
    let top = 0;
    for (let i = 0; i < items.length; i += cols) {
      const row = items.slice(i, i + cols);
      row.forEach((it, c) => Object.assign(it.style, { left: `${c * (itemW + gutter)}px`, top: `${top}px` }));
      top += Math.max(...row.map((it) => it.offsetHeight)) + gutter;
    }
    holder.style.height = `${Math.max(0, top - gutter)}px`;
    holder.style.position = "relative";
    return;
  }
  if (!horizontal) {
    const heights = new Array(cols).fill(0);
    for (const it of items) {
      const c = heights.indexOf(Math.min(...heights));
      Object.assign(it.style, { left: `${c * (itemW + gutter)}px`, top: `${heights[c]}px` });
      heights[c] += it.offsetHeight + gutter;
    }
    holder.style.height = `${Math.max(0, Math.max(...heights) - gutter)}px`;
    holder.style.position = "relative";
    return;
  }
  // Sideways: items fill each column top to bottom (data-row rows), columns run past the edge.
  const rows = Math.max(1, Number(d.row) || 1);
  let colH = 0;
  items.forEach((it, i) => {
    const c = Math.floor(i / rows);
    const r = i % rows;
    const h = fixedH || it.offsetHeight;
    colH = Math.max(colH, h);
    Object.assign(it.style, { left: `${c * (itemW + gutter)}px`, top: `${r * (h + gutter)}px` });
  });
  const totalCols = Math.ceil(items.length / rows);
  const height = rows * (colH + gutter) - gutter;
  Object.assign(holder.style, { position: "relative", height: `${height}px`, width: `${totalCols * (itemW + gutter) - gutter}px`, transition: "transform 0.7s" });
  Object.assign(slider.style, { overflow: "hidden", height: `${height}px` });
  const pages = Math.max(1, Math.ceil(totalCols / cols));
  let page = Number(holder.dataset.sclPage || 0);
  const left = wrapper.querySelector<HTMLElement>(".tg-left-arrow");
  const right = wrapper.querySelector<HTMLElement>(".tg-right-arrow");
  const show = () => {
    page = Math.min(Math.max(page, 0), pages - 1);
    holder.dataset.sclPage = String(page);
    holder.style.transform = `translateX(${-page * cols * (itemW + gutter)}px)`;
  };
  if (!holder.dataset.sclArrows) {
    holder.dataset.sclArrows = "1";
    for (const [el, step] of [[left, -1], [right, 1]] as const) {
      if (!el) continue;
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", step < 0 ? "Previous" : "Next");
      const go = (e: Event) => {
        if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        page = Number(holder.dataset.sclPage || 0) + step;
        show();
      };
      el.addEventListener("click", go);
      el.addEventListener("keydown", go);
    }
  }
  show();
}

/**
 * The Grid's controls above a grid: the category dropdown or buttons filter the cards, the search box
 * matches card text, the sort dropdown orders cards by title. The grid is laid out again after each change.
 */
function gridControls(off: (() => void)[], relayout: () => void) {
  document.querySelectorAll<HTMLElement>(".tg-grid-wrapper").forEach((wrapper) => {
    const holder = wrapper.querySelector<HTMLElement>(".tg-grid-holder");
    if (!holder || wrapper.dataset.sclControls) return;
    wrapper.dataset.sclControls = "1";
    const items = () => [...holder.querySelectorAll<HTMLElement>(":scope > .tg-item")];
    let filter = "*";
    let query = "";
    const apply = () => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      for (const it of items()) {
        const inFilter = filter === "*" || filter.split(/[ ,]+/).some((c) => c && it.matches(c));
        const text = (it.textContent || "").toLowerCase();
        it.hidden = !(inFilter && words.every((w) => text.includes(w)));
      }
      holder.dataset.sclPage = "0";
      relayout();
    };
    // Dropdowns (filter and sort): open on click or Enter, close on Escape or a click elsewhere.
    wrapper.querySelectorAll<HTMLElement>(".tg-dropdown-holder").forEach((dd) => {
      const title = dd.querySelector<HTMLElement>(".tg-dropdown-title");
      dd.setAttribute("role", "button");
      dd.setAttribute("tabindex", "0");
      dd.setAttribute("aria-haspopup", "listbox");
      dd.setAttribute("aria-expanded", "false");
      if (title) dd.setAttribute("aria-label", title.textContent?.trim() || "Options");
      dd.querySelectorAll<HTMLElement>(".tg-dropdown-item").forEach((li) => {
        li.setAttribute("role", "option");
        li.setAttribute("tabindex", "-1");
      });
      const set = (open: boolean) => dd.setAttribute("aria-expanded", String(open));
      const onClick = (e: Event) => {
        const li = (e.target as Element).closest<HTMLElement>(".tg-dropdown-item");
        if (li) choose(dd, li);
        set(!li && dd.getAttribute("aria-expanded") !== "true");
      };
      const onKey = (e: KeyboardEvent) => {
        const open = dd.getAttribute("aria-expanded") === "true";
        const list = [...dd.querySelectorAll<HTMLElement>(".tg-dropdown-item")];
        const at = list.indexOf(document.activeElement as HTMLElement);
        if (e.key === "Escape") return set(false), dd.focus();
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          set(true);
          list[Math.min(list.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (open && at >= 0) {
            choose(dd, list[at]);
            set(false);
            dd.focus();
          } else set(!open);
        }
      };
      const outside = (e: Event) => {
        if (!dd.contains(e.target as Node)) set(false);
      };
      dd.addEventListener("click", onClick);
      dd.addEventListener("keydown", onKey);
      document.addEventListener("click", outside);
      off.push(() => document.removeEventListener("click", outside));
    });
    const choose = (dd: HTMLElement, li: HTMLElement) => {
      if (li.classList.contains("tg-filter")) {
        dd.querySelectorAll(".tg-filter").forEach((f) => f.classList.toggle("tg-filter-active", f === li));
        filter = li.dataset.filter || "*";
        const title = dd.querySelector(".tg-dropdown-title");
        if (title && !title.getAttribute("data-scl-label")) title.setAttribute("data-scl-label", title.textContent || "");
        if (title) title.textContent = filter === "*" ? title.getAttribute("data-scl-label") || "" : li.textContent?.trim() || "";
        apply();
      } else if (li.dataset.value) {
        const value = dd.querySelector(".tg-dropdown-value");
        if (value) value.textContent = li.textContent?.trim() || "";
        sort();
      }
    };
    // Filter buttons outside a dropdown (the blog's category buttons).
    wrapper.querySelectorAll<HTMLElement>(".tg-filter:not(.tg-dropdown-item)").forEach((btn) => {
      btn.setAttribute("role", "button");
      btn.setAttribute("tabindex", "0");
      const go = (e: Event) => {
        if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        wrapper.querySelectorAll(".tg-filter:not(.tg-dropdown-item)").forEach((f) => f.classList.toggle("tg-filter-active", f === btn));
        filter = btn.dataset.filter || "*";
        apply();
      };
      btn.addEventListener("click", go);
      btn.addEventListener("keydown", go);
    });
    // Sort by title, flipped by the arrow button.
    const order = wrapper.querySelector<HTMLElement>(".tg-sorter-order");
    const sort = () => {
      const asc = order?.dataset.asc === "true";
      const title = (it: HTMLElement) => (it.querySelector(".tg-item-title, .tg-item-meta-data")?.textContent || "").trim().toLowerCase();
      items()
        .sort((a, b) => (asc ? title(a).localeCompare(title(b)) : title(b).localeCompare(title(a))))
        .forEach((it) => holder.appendChild(it));
      relayout();
    };
    if (order) {
      order.setAttribute("role", "button");
      order.setAttribute("tabindex", "0");
      order.setAttribute("aria-label", "Reverse the order");
      const flip = (e: Event) => {
        if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        order.dataset.asc = order.dataset.asc === "true" ? "false" : "true";
        sort();
      };
      order.addEventListener("click", flip);
      order.addEventListener("keydown", flip);
    }
    // Search box: matches every word typed, anywhere in a card's text.
    const input = wrapper.querySelector<HTMLInputElement>("input.tg-search");
    const clear = wrapper.querySelector<HTMLElement>(".tg-search-clear");
    if (input) {
      if (!input.getAttribute("aria-label")) input.setAttribute("aria-label", "Search these listings");
      const onInput = () => {
        query = input.value;
        apply();
      };
      input.addEventListener("input", onInput);
      clear?.addEventListener("click", () => {
        input.value = "";
        onInput();
      });
    }
  });
}

/**
 * Cool Timeline's horizontal layout (events page): a row of stories, three at a time on wide screens,
 * moved by the arrow buttons and every few seconds on its own. It stops while the pointer or focus is on it
 * and does not move by itself for visitors who ask for reduced motion.
 */
function horizontalTimelines(off: (() => void)[]) {
  document.querySelectorAll<HTMLElement>(".ctl-horizontal-wrapper").forEach((root) => {
    const container = root.querySelector<HTMLElement>(".ctl-slider-container");
    const track = root.querySelector<HTMLElement>(".ctl-slider-wrapper");
    if (!container || !track || root.dataset.sclSlider) return;
    root.dataset.sclSlider = "1";
    const slides = [...track.querySelectorAll<HTMLElement>(":scope > .ctl-story")];
    const prev = root.querySelector<HTMLElement>(".ctl-button-prev");
    const next = root.querySelector<HTMLElement>(".ctl-button-next");
    const most = Math.max(1, Number(root.dataset.items) || 3);
    let index = Math.max(0, Number(root.dataset.startOn) || 0);
    const perView = () => (window.innerWidth < 768 ? 1 : window.innerWidth < 1024 ? Math.min(2, most) : most);
    const layout = () => {
      const n = perView();
      const w = container.clientWidth / n;
      slides.forEach((s) => (s.style.width = `${w}px`));
      index = Math.min(index, Math.max(0, slides.length - n));
      track.style.transform = `translate3d(${-index * w}px, 0, 0)`;
      prev?.setAttribute("aria-disabled", String(index === 0));
      next?.setAttribute("aria-disabled", String(index >= slides.length - n));
      slides.forEach((s, i) => s.toggleAttribute("inert", i < index || i >= index + n));
      // As tall as the stories in view (Swiper's "auto height").
      const shown = slides.slice(index, index + n);
      const tallest = Math.max(0, ...shown.map((s) => s.offsetHeight + parseFloat(getComputedStyle(s).marginTop) + parseFloat(getComputedStyle(s).marginBottom)));
      container.style.height = tallest ? `${tallest}px` : "";
    };
    const go = (step: number) => {
      const last = Math.max(0, slides.length - perView());
      index = index + step > last ? 0 : index + step < 0 ? last : index + step;
      layout();
    };
    for (const [el, step] of [[prev, -1], [next, 1]] as const) {
      if (!el) continue;
      const press = (e: Event) => {
        if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        go(step);
      };
      el.addEventListener("click", press);
      el.addEventListener("keydown", press);
    }
    let paused = false;
    const pause = () => (paused = true);
    const resume = () => (paused = false);
    root.addEventListener("mouseenter", pause);
    root.addEventListener("mouseleave", resume);
    root.addEventListener("focusin", pause);
    root.addEventListener("focusout", resume);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = root.dataset.autoplay === "true" && !still ? window.setInterval(() => paused || go(1), Number(root.dataset.autoplaySpeed) || 4000) : 0;
    layout();
    window.addEventListener("resize", layout);
    root.querySelectorAll("img").forEach((img) => img.addEventListener("load", layout));
    off.push(() => {
      window.clearInterval(timer);
      window.removeEventListener("resize", layout);
    });
  });
}

/**
 * Runs a layout without losing the reader's place: the timeline story at the top of the screen is still
 * there afterwards. (It matters when the script starts late, or photos arrive, while someone is reading.)
 */
function keepPlace(layout: () => void) {
  const story =
    window.scrollY > 0
      ? [...document.querySelectorAll<HTMLElement>(".ctl-compact-wrapper .ctl-story")].find((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom > 120 && r.top < window.innerHeight;
        })
      : undefined;
  const before = story?.getBoundingClientRect().top ?? 0;
  layout();
  const moved = story ? story.getBoundingClientRect().top - before : 0;
  if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: "instant" });
}

function masonry(off: (() => void)[]) {
  const layout = () =>
    keepPlace(() => {
      document.querySelectorAll<HTMLElement>(".tg-grid-holder").forEach(theGrid);
      document.querySelectorAll<HTMLElement>(".strong-masonry").forEach(testimonials);
      document.querySelectorAll<HTMLElement>(".ctl-compact-wrapper .ctl-timeline-container").forEach(compactTimeline);
    });
  layout();
  // Stylesheets and photos can arrive after this runs: lay out again whenever a grid's width changes.
  let frame = 0;
  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  };
  const ro = new ResizeObserver(later);
  document.querySelectorAll(".strong-masonry, .ctl-compact-wrapper .ctl-timeline-container, .tg-grid-wrapper").forEach((g) => ro.observe(g));
  window.addEventListener("load", later);
  document.querySelectorAll(".strong-masonry img, .ctl-compact-wrapper img, .tg-grid-holder img").forEach((img) => img.addEventListener("load", later));
  off.push(() => {
    ro.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("load", later);
  });
  return layout;
}

function html(markup: string) {
  const t = document.createElement("template");
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as HTMLElement;
}

/** Plays a video whose cover photo (Divi's .et_pb_video_overlay) was clicked: the cover fades and the frame starts. */
function playBehindOverlay(box: Element | null) {
  const overlay = box?.querySelector<HTMLElement>(":scope .et_pb_video_overlay");
  const frame = box?.querySelector<HTMLIFrameElement>("iframe");
  if (overlay) overlay.style.display = "none";
  if (frame?.src && !/[?&]autoplay=1/.test(frame.src)) frame.src += (frame.src.includes("?") ? "&" : "?") + "autoplay=1";
}

/**
 * Divi sliders (galleries in slider mode, video sliders, full-width sliders): one slide shows at a time,
 * with the arrows, dots and (video slider) thumbnail strip Divi's script adds.
 */
function sliders(off: (() => void)[]) {
  const all: { root: HTMLElement; slides: HTMLElement[]; go: (n: number) => void }[] = [];
  document.querySelectorAll<HTMLElement>(".et_pb_slider").forEach((root) => {
    if (root.dataset.sclSlider) return;
    root.dataset.sclSlider = "1";
    const gallery = root.classList.contains("et_pb_gallery");
    const container = gallery ? root.querySelector<HTMLElement>(".et_pb_gallery_items") : root.querySelector<HTMLElement>(".et_pb_slides");
    if (!container) return;
    const slides = [...container.children].filter((c): c is HTMLElement => c instanceof HTMLElement && (gallery ? c.classList.contains("et_pb_gallery_item") : c.classList.contains("et_pb_slide")));
    if (!slides.length) return;
    root.classList.remove("et_pb_preload");
    let current = 0;
    const video = root.closest(".et_pb_video_slider");
    const carouselItems: HTMLElement[] = [];
    const controls: HTMLElement[] = [];
    const go = (n: number) => {
      current = (n + slides.length) % slides.length;
      slides.forEach((s, i) => {
        s.classList.toggle("et-pb-active-slide", i === current);
        s.style.display = i === current ? "" : "none";
        if (i !== current) s.querySelectorAll("iframe").forEach((f) => (f.src = f.src.replace(/[?&]autoplay=1/, "")));
      });
      controls.forEach((c, i) => c.classList.toggle("et-pb-active-control", i === current));
      carouselItems.forEach((c, i) => c.classList.toggle("et-pb-active-control", i === current));
    };
    if (slides.length > 1) {
      const arrows = html('<div class="et-pb-slider-arrows"><a class="et-pb-arrow-prev" href="#" aria-label="Previous slide"><span>Previous</span></a><a class="et-pb-arrow-next" href="#" aria-label="Next slide"><span>Next</span></a></div>');
      if (gallery) arrows.querySelectorAll("a").forEach((a) => (a.style.color = "inherit"));
      arrows.querySelector(".et-pb-arrow-prev")!.addEventListener("click", (e) => (e.preventDefault(), go(current - 1)));
      arrows.querySelector(".et-pb-arrow-next")!.addEventListener("click", (e) => (e.preventDefault(), go(current + 1)));
      root.appendChild(arrows);
      if (!root.classList.contains("et_pb_slider_no_pagination") && !video) {
        const dots = html('<div class="et-pb-controllers"></div>');
        slides.forEach((_, i) => {
          const a = html(`<a href="#">${i + 1}</a>`);
          a.setAttribute("aria-label", `Slide ${i + 1}`);
          a.addEventListener("click", (e) => (e.preventDefault(), go(i)));
          controls.push(a);
          dots.appendChild(a);
        });
        root.appendChild(dots);
      }
    }
    if (video) {
      const strip = html('<div class="et_pb_carousel"><div class="et_pb_carousel_items columns-4"><div class="et-carousel-group active"></div></div></div>');
      const group = strip.querySelector(".et-carousel-group")!;
      slides.forEach((s, i) => {
        const item = html(`<div class="et_pb_carousel_item_${i} et_pb_carousel_item position_${(i % 4) + 1}" data-slide-id="${i}" style="display:block"><div class="et_pb_video_overlay"><div class="et_pb_video_overlay_hover"><a href="#" class="et_pb_video_play" aria-label="Show video ${i + 1}"></a></div></div></div>`);
        const img = s.dataset.image;
        if (img) item.querySelector<HTMLElement>(".et_pb_video_overlay")!.style.backgroundImage = `url(${img})`;
        item.addEventListener("click", (e) => (e.preventDefault(), go(i)));
        carouselItems.push(item);
        group.appendChild(item);
      });
      video.appendChild(strip);
      const size = () => {
        // The strip is as tall as its thumbnails (Divi draws them at 4:3).
        const w = carouselItems[0]?.offsetWidth ?? 0;
        const h = (group as HTMLElement).offsetHeight || w * 0.75;
        (strip.firstElementChild as HTMLElement).style.height = `${h}px`;
      };
      size();
      window.addEventListener("resize", size);
      off.push(() => window.removeEventListener("resize", size));
    }
    go(0);
    all.push({ root, slides, go });
  });
  // A cover photo's play button starts its video (video modules and video slider slides).
  const onPlay = (e: MouseEvent) => {
    const btn = e.target instanceof Element ? e.target.closest(".et_pb_video_play") : null;
    if (!btn || btn.closest(".et_pb_carousel")) return;
    e.preventDefault();
    playBehindOverlay(btn.closest(".et_pb_video_box, .et_pb_video_wrap, .et_pb_video"));
  };
  document.addEventListener("click", onPlay);
  off.push(() => document.removeEventListener("click", onPlay));
}

/** Behaviour of the Divi pages copied from the live site (what the WordPress scripts did). */
export function LiveRuntime() {
  useEffect(() => {
    const off: (() => void)[] = [];
    document.documentElement.classList.add("js");
    mobileMenus(off);
    toggles(off);
    moduleLinks(off);
    sticky(off);
    sliders(off);
    horizontalTimelines(off);
    const relayout = masonry(off);
    gridControls(off, relayout);
    readMore(off, relayout);
    return () => off.forEach((f) => f());
  }, []);
  return null;
}
