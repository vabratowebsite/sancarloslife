import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { ContactForm, GuideRequestForm, HeroSignupForm, PhotoSubmitForm, SellMyHouseForm } from "@/components/forms/SiteForms";
import { HeroVideo } from "@/components/home/HeroVideo";
import { IdxEmbed, type IdxWidget } from "@/components/realestate/IdxEmbed";
import { MortgageCalculator } from "@/components/realestate/MortgageCalculator";
import { localHref, wpImage, wpImagesInHtml } from "@/lib/divi/media";
import { formatDate } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import { applyHtmlEdits, editablePage, EditMarker, type PageEditData, T } from "@/lib/pageEdits";
import { getNeighborhoodBySlug } from "@/lib/queries/pages";
import { allPostCards, getCategories, latestPosts } from "@/lib/queries/posts";
import { sanitizeLayout } from "@/lib/sanitize";
import type { Category, Post } from "@/payload-types";

import { SiteMap, type MapMarker, type MapPolygon } from "./SiteMap";
import { MAPS } from "./maps";
import { VideoSlider } from "./VideoSlider";
import { YouTubeLite } from "./YouTubeLite";

/**
 * Renders a page from its WordPress (Divi) layout file (src/content/divi/<slug>.json,
 * made by scripts/migrate/95-divi-layouts.py): the live site's sections, rows, columns and
 * modules in their original order, in the live site's look (fonts, colors and spacing come
 * from the `wp-look` scope and each module's look in the layout file). Text is sanitized again.
 *
 * Plugin content on the live pages (iHomefinder, MailOptin, YouTube galleries, contact forms,
 * The Grid) is a slot here that our own components fill: IDX widgets, forms, video galleries,
 * post lists.
 *
 * "Edit this page" works here like on the other code pages: every module has a key from its
 * place in the layout (s<section>-r<row>-c<column>-i<item>, nested rows add -c-i), HTML text
 * is numbered inside it (…​.h<n>, photos …​.p<n>) and plain strings use <T k="….title">.
 * Re-running the converter can move modules; text edits fall back to matching their old words.
 */
type Btn = { text: string; href: string };
type Item = { t: string; hide?: string[]; [k: string]: unknown };
type Pad = { t?: number; r?: number; b?: number; l?: number };
type BoxLook = { bg?: string; pad?: Pad; r?: number; sh?: number; minh?: number; mask?: string; blend?: string };
type Veil = { c: "black" | "white" | "sand"; a: number } | "white" | "sand" | "none";
// Layout metrics read from the live page at 1366px (scripts/migrate/data/divi-metrics.json):
// paddings in px, row width as vw (`rw`) with its max width (`mw`), column width as % of its row (`pct`).
type Quad = [number, number, number, number];
type Col = { w: string; inline?: boolean; items: Item[]; look?: BoxLook; bg?: string; pct?: number; pad?: Quad };
type Row = { cols: Col[]; hide?: string[]; look?: BoxLook; bg?: string; veil?: Veil; ratio?: number; h?: number; vw?: number; rw?: number; mw?: number; pad?: Quad };
type Section = { rows: Row[]; gap?: number; h?: number; popup?: boolean; full?: boolean; id?: string; hide?: string[]; bg?: string; veil?: Veil; look?: BoxLook; pad?: [number, number]; bgfit?: [string, string] };
export type DiviLayout = { slug: string; title: string; sections: Section[]; banner?: string; bare?: boolean };

const NEIGHBORHOODS: Record<string, string> = {
  "alder manor": "/alder-manor/",
  "beverley terrace": "/beverly-terrace/",
  "beverly terrace": "/beverly-terrace/",
  "clearfield park": "/clearfield-park/",
  cordes: "/cordes/",
  "el sereno": "/el-sereno/",
  "howard park": "/howard-park/",
};

// Divi hides modules per device; its phone/desktop breakpoint is 981px.
const vis = (hide?: string[]) =>
  hide?.includes("desktop") && hide.includes("phone")
    ? "hidden"
    : hide?.includes("desktop")
      ? "min-[981px]:hidden"
      : hide?.includes("phone")
        ? "max-[980px]:hidden"
        : "";

/** Contrast of a text color against white (WCAG relative luminance). */
function contrastOnWhite(hex: string): number {
  const h = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/**
 * WordPress text sometimes carries light inline colors (#888 grey, #66b2b2 teal) that fail WCAG AA
 * on white. Those become the nearest WordPress color that passes: teal-ish → #008080, else #666.
 */
const fixColors = (html: string) =>
  html.replace(/color:\s*#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (m, hex: string) => {
    const c = contrastOnWhite(hex);
    // White and near-white text sits on a dark or photo background (sidebars, banners): leave it.
    if (c >= 4.5 || c < 1.6) return m;
    const h = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return `color: var(--scl-${g > r + 20 && b > r ? "wp-link" : "wp-gray"})`;
  });

// Links to the old site become site-relative; WordPress photo addresses keep their host.
const clean = (html: unknown) => fixColors(sanitizeLayout(wpImagesInHtml(String(html ?? "")).replace(/https?:\/\/(?:www\.)?sancarloslife\.com(?=\/(?!wp-content\/))/g, "")));
const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', "#39": "'", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—" };
const plain = (html: unknown) =>
  String(html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(amp|nbsp|quot|#39|rsquo|lsquo|ndash|mdash);/g, (_, e: string) => ENTITIES[e])
    .replace(/\s+/g, " ")
    .trim();
// Raw palette variables (--scl-*): Tailwind only emits --color-* theme variables that CSS uses.
const color = (token?: string) => (token ? (token === "white" ? "white" : `var(--scl-${token})`) : undefined);

/** A module's look from the live stylesheet (scripts/migrate/divi_styles.py), mapped to the WordPress palette. */
type Part = { f?: string; lh?: string; dw?: number; mask?: string; s?: number; ps?: number; w?: string; c?: string; pc?: string; tt?: string; ta?: string; ls?: number; bl?: number; blc?: string; bg?: string; pad?: Pad; r?: number; mt?: number; wpx?: number };
type Look = Record<string, Part>;

const size = (s: number, ps?: number) => (s <= 18 ? `${s}px` : `clamp(${ps ?? Math.max(16, Math.round(s * 0.68))}px, ${(s / 13.66).toFixed(2)}vw, ${s}px)`);

function partVars(prefix: string, p: Part | undefined, out: Record<string, string>) {
  if (!p) return;
  if (p.f) out[`--${prefix}-f`] = `var(--font-${p.f})`;
  if (p.s) out[`--${prefix}-s`] = size(p.s, p.ps);
  if (p.w) out[`--${prefix}-w`] = p.w;
  if (p.lh) out[`--${prefix}-lh`] = p.lh;
  if (p.c) out[`--${prefix}-c`] = color(p.c) as string;
  if (p.tt) out[`--${prefix}-tt`] = p.tt;
  if (p.ls) out[`--${prefix}-ls`] = `${p.ls}px`;
  if (p.pc) out["--pc"] = color(p.pc) as string;
}

const padStyle = (pad?: Pad): CSSProperties =>
  pad ? { paddingTop: pad.t, paddingRight: pad.r, paddingBottom: pad.b, paddingLeft: pad.l } : {};

function lookStyle(look?: Look): { style?: Record<string, string>; className: string } {
  if (!look) return { className: "" };
  const v: Record<string, string> = {};
  partVars("b", look.b, v);
  for (const h of ["h1", "h2", "h3", "h4", "h5", "h6"]) partVars(h, look[h], v);
  if (look.t) partVars("h4", look.t, v);
  const m = look.m ?? {};
  const ta = m.ta ?? look.b?.ta ?? ["h1", "h2", "h3", "h4", "h5", "h6"].map((h) => look[h]?.ta).find(Boolean);
  if (ta) v.textAlign = ta;
  if (m.c) v["--b-c"] = color(m.c) as string;
  if (m.s) v["--b-s"] = size(m.s, m.ps);
  if (m.f) v["--b-f"] = `var(--font-${m.f})`;
  if (m.lh) v["--b-lh"] = m.lh;
  let className = "divi-look";
  if (m.bl) {
    className += " border-l-2 pl-4";
    v.borderLeftColor = color(m.blc ?? "wp-mint") as string;
  }
  if (m.bg) {
    v.backgroundColor = color(m.bg) as string;
    Object.assign(v, m.pad ? padStyle(m.pad) : { padding: "20px" });
  } else if (m.pad) {
    Object.assign(v, padStyle(m.pad));
  }
  if (m.r) v.borderRadius = `${m.r}px`;
  return { style: v, className };
}

function Html({ html, k, ctx, className = "", look }: { html: unknown; k: string; ctx: Ctx; className?: string; look?: Look }) {
  const l = lookStyle(look);
  const out = applyHtmlEdits(clean(html), ctx.edits, ctx.editing, `${k}.`);
  return <div className={`divi-text ${l.className} ${className}`} style={l.style} dangerouslySetInnerHTML={{ __html: out }} />;
}

/** Editable plain words: the saved change, or the layout's own text. */
function Tx({ k, children }: { k: string; children: unknown }) {
  const text = String(children ?? "");
  return text ? <T k={k}>{text}</T> : null;
}

/** A photo the editor can swap: the saved swap if there is one, else the WordPress photo. */
function photo(ctx: Ctx, k: string, src: string, alt: string) {
  const swap = ctx.edits.images[k];
  const out = { src: swap?.src ?? wpImage(src), alt: swap?.alt ?? alt };
  const attrs = ctx.editing
    ? { "data-edit-img": k, "data-edit-src": out.src, "data-edit-orig": wpImage(src), "data-edit-alt": out.alt }
    : {};
  return { ...out, attrs };
}

function Photo({ ctx, k, src, alt, className, style }: { ctx: Ctx; k: string; src: string; alt: string; className?: string; style?: CSSProperties }) {
  const p = photo(ctx, k, src, alt);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={p.src} alt={p.alt} loading="lazy" className={className} style={style} {...p.attrs} />;
}

/** A Divi button: Bebas Neue on the live site's dark teal, or the colors its stylesheet gives it. */
function Button({ b, k, look }: { b: Btn; k?: string; look?: Look }) {
  if (!b?.text) return null;
  const m = look?.m ?? {};
  const style: CSSProperties = {
    backgroundColor: color(m.bg) ?? "var(--scl-wp-teal)",
    color: color(m.c) ?? "white",
    fontSize: m.s ? `${m.s}px` : undefined,
    borderRadius: m.r ? `${m.r}px` : undefined,
  };
  return (
    <a
      href={localHref(b.href)}
      className="inline-flex min-h-11 items-center justify-center rounded-[3px] px-5 py-1.5 font-label text-[20px] uppercase leading-[34px] tracking-[0.02em] transition hover:opacity-85"
      style={style}
    >
      {k ? <T k={k}>{b.text}</T> : b.text}
    </a>
  );
}

function PostCards({ posts, layout, meta, excerpt }: { posts: Post[]; layout: string; meta: boolean; excerpt: boolean }) {
  if (layout === "list") {
    // Home page: photo on the left half, title and excerpt on the right, rows alternating pale blues.
    return (
      <ul>
        {posts.map((p, i) => {
          const img = mediaSrc(p.cover, "card");
          return (
            <li key={p.id} className={`grid min-[1080px]:grid-cols-[50%_1fr] min-[1080px]:gap-[4%] ${i % 2 ? "bg-wp-sky" : "bg-wp-pale"}`}>
              <a href={`/${p.slug}/`} tabIndex={-1} aria-hidden="true" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img ? <img src={img.src} alt="" loading="lazy" className="aspect-[500/281] size-full object-cover" /> : null}
              </a>
              <div className="px-5 py-4 min-[1080px]:pl-0 min-[1080px]:pr-5 min-[1080px]:pt-5">
                <h3 className="border-b border-white pb-[5px] font-[family-name:var(--font-oswald-real)] text-[21px] font-bold leading-[1.15] text-wp-ink">
                  <a href={`/${p.slug}/`} className="text-wp-ink hover:text-wp-link">
                    {p.title}
                  </a>
                </h3>
                {excerpt && p.excerpt ? <p className="mt-3 line-clamp-5 text-wp-gray">{p.excerpt}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className="grid gap-[5.5%] gap-y-8 min-[981px]:grid-cols-3">
      {posts.map((p) => {
        const img = mediaSrc(p.cover, "card");
        const cats = (p.categories ?? []).filter((c): c is Category => typeof c === "object");
        return (
          <li key={p.id} className="border border-wp-line bg-white p-[19px]">
            <a href={`/${p.slug}/`} tabIndex={-1} aria-hidden="true" className="-mx-[19px] -mt-[19px] mb-[19px] block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {img ? <img src={img.src} alt="" loading="lazy" className="aspect-[8/5] w-full object-cover" /> : null}
            </a>
            <h3 className="pb-2.5 font-[family-name:var(--font-oswald-real)] text-[18px] font-medium leading-[1.5] text-wp-ink">
              <a href={`/${p.slug}/`} className="text-wp-ink hover:text-wp-link">
                {p.title}
              </a>
            </h3>
            {meta ? (
              <p className="mb-1.5 text-wp-gray">
                by sancarloslife
                {p.publishedAt ? (
                  <>
                    {" | "}
                    <time dateTime={p.publishedAt}>{formatDate(p.publishedAt)}</time>
                  </>
                ) : null}
                {cats.length ? ` | ${cats.map((c) => c.name).join(", ")}` : null}
              </p>
            ) : null}
            {excerpt && p.excerpt ? <p className="line-clamp-5 text-wp-gray">{p.excerpt}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** A readable name for a link from its address: "Vabrato.com", or the page name from its path. */
function linkLabel(href: string): string {
  try {
    const u = new URL(href, "https://sancarloslife.com");
    if (!/(^|\.)sancarloslife\.com$/.test(u.hostname)) return `Visit ${u.hostname.replace(/^www\./, "")}`;
    const last = u.pathname.split("/").filter(Boolean).pop();
    return last ? last.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : "San Carlos Life home page";
  } catch {
    return "Open link";
  }
}

/** The Grid's date line on the live blog page: "Saturday 31st of October 2026 01:00:00 AM" (San Carlos time). */
function gridDate(iso: string): string {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", ...o }).format(d);
  const day = Number(part({ day: "numeric" }));
  const th = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  const time = part({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
  return `${part({ weekday: "long" })} ${day}${th} of ${part({ month: "long" })} ${part({ year: "numeric" })} ${time}`;
}

/** The Grid cuts excerpts to about 240 characters. */
const gridExcerpt = (t: string) => (t.length <= 240 ? t : `${t.slice(0, 240).replace(/\s+\S*$/, "")}…`);

function PostGrid({ posts, categories, filters, active }: { posts: Post[]; categories: Category[]; filters: string[]; active?: string }) {
  // The live blog page's The Grid: a search box, then every post as a card in four masonry columns,
  // each card going into the shortest column (heights estimated here, as The Grid measures them).
  // The live page shows no category buttons; ?cat=<slug> still narrows the list.
  const current = categories.find((c) => c.slug === active && filters.some((n) => n.toLowerCase() === c.name.toLowerCase()));
  const shown = current ? posts.filter((p) => (p.categories ?? []).some((c) => (typeof c === "object" ? c.id : c) === current.id)) : posts;
  const W = 273;
  const stacks: { h: number; items: { p: Post; i: number }[] }[] = Array.from({ length: 4 }, () => ({ h: 0, items: [] }));
  shown.forEach((p, i) => {
    const img = mediaSrc(p.cover, "card");
    const est =
      (img?.width && img?.height ? (W * img.height) / img.width : 0) +
      44 + 10 + Math.ceil(p.title.length / 21) * 25 + 32 + (p.excerpt ? 18 + Math.ceil(gridExcerpt(p.excerpt).length / 38) * 22 : 0);
    const col = stacks.reduce((m, st, j) => (st.h < stacks[m].h ? j : m), 0);
    stacks[col].h += est;
    stacks[col].items.push({ p, i });
  });
  return (
    <div>
      <form action="/search/" role="search" className="mb-6 flex justify-center">
        <label className="sr-only" htmlFor="blog-search">
          Search the blog
        </label>
        <input id="blog-search" name="q" type="search" placeholder="Search..." className="h-[34px] w-[180px] border border-wp-line bg-white px-3 text-[13px] text-wp-dark placeholder:text-wp-placeholder" />
      </form>
      <ul className="grid grid-cols-1 min-[600px]:grid-cols-2 min-[981px]:flex min-[981px]:items-start">
        {stacks.map((st, j) => (
          <li key={j} className="contents min-[981px]:block min-[981px]:w-1/4">
            <ul className="contents min-[981px]:block">
              {st.items.map(({ p, i }) => {
                const img = mediaSrc(p.cover, "card");
                return (
                  <li key={p.id} className="bg-white" style={{ order: i }}>
                    <a href={`/${p.slug}/`} tabIndex={-1} aria-hidden="true" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img ? <img src={img.src} alt="" loading="lazy" width={img.width} height={img.height} className="h-auto w-full" /> : null}
                    </a>
                    <div className="px-6 py-[22px]">
                      <h3 className="pt-2.5 font-heading text-[21px] leading-[25px] text-wp-dark">
                        <a href={`/${p.slug}/`} className="text-wp-dark hover:text-wp-link">
                          {p.title}
                        </a>
                      </h3>
                      {p.publishedAt ? (
                        <p className="mt-2 text-center text-[12px] leading-4 tracking-[0.7px] text-wp-gray">
                          <time dateTime={p.publishedAt}>{gridDate(p.publishedAt)}</time>
                        </p>
                      ) : null}
                      {p.excerpt ? <p className="pt-[18px] text-[13px] leading-[22px] text-wp-gray">{gridExcerpt(p.excerpt)}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Faq({ it, k, ctx }: { it: Item; k: string; ctx: Ctx }) {
  const items = (it.items as { q: string; html: string }[]) ?? [];
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: plain(x.html) } })),
  };
  return (
    <section className="mx-auto max-w-[820px] px-[30px]">
      {it.label ? (
        <p
          className="mb-3.5 text-[13px] font-bold uppercase tracking-[3px] text-wp-green [&_.navy]:text-wp-navy"
          dangerouslySetInnerHTML={{ __html: sanitizeLayout(String(it.label)) }}
        />
      ) : null}
      {items.map((x, i) => (
        <details key={i} className="group border-b border-wp-rule py-[18px]">
          <summary className="relative flex min-h-6 cursor-pointer list-none pr-[30px] text-[17px] font-semibold text-wp-navy [&::-webkit-details-marker]:hidden">
            <Tx k={`${k}-x${i}.q`}>{x.q}</Tx>
            <span aria-hidden className="absolute right-1 top-0 text-[20px] font-normal leading-6 text-wp-green group-open:hidden">
              +
            </span>
            <span aria-hidden className="absolute right-1 top-0 hidden text-[20px] font-normal leading-6 text-wp-green group-open:inline">
              –
            </span>
          </summary>
          <Html html={x.html} k={`${k}-x${i}`} ctx={ctx} className="mt-3 text-[15px] leading-[1.7] [&]:text-wp-slate" />
        </details>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </section>
  );
}

function Module({ it, ctx, k }: { it: Item; ctx: Ctx; k: string }): ReactNode {
  switch (it.t) {
    case "heading": {
      // A level-1 heading is the page title unless a banner or video hero already gave one.
      // Its look follows the live heading level (the old theme styles h3 as Book Antiqua capitals).
      const level = Math.min(6, Math.max(ctx.hasH1 ? 2 : 1, Number(it.level) || 2));
      const L = `h${level}` as "h2";
      const l = lookStyle(it.look as Look | undefined);
      return (
        <div className={`divi-text ${l.className}`} style={l.style}>
          <L className={it.as ? `as-h${it.as}` : undefined}>
            <Tx k={`${k}.text`}>{it.text}</Tx>
          </L>
        </div>
      );
    }
    case "text":
      return <Html html={it.html} k={k} ctx={ctx} look={it.look as Look | undefined} />;
    case "image": {
      if (!it.src) return null;
      // Some live images are pulled up over the one before (a logo on a photo) or set to a fixed width.
      const m = (it.look as Look | undefined)?.m ?? {};
      const box: CSSProperties = { ...(m.mt ? { marginTop: m.mt } : {}), ...(m.wpx ? { width: m.wpx, maxWidth: "100%", marginInline: "auto", position: "relative" } : {}) };
      const img = <Photo ctx={ctx} k={`${k}.p0`} src={String(it.src)} alt={String(it.alt ?? "")} className="h-auto w-full" style={box} />;
      // A linked photo without alt text still needs a name for its link.
      return it.href ? (
        <a href={localHref(String(it.href))} aria-label={it.alt ? undefined : linkLabel(String(it.href))}>
          {img}
        </a>
      ) : (
        img
      );
    }
    case "button":
      return (
        <div className="text-center">
          <Button b={it as unknown as Btn} k={`${k}.text`} look={it.look as Look | undefined} />
        </div>
      );
    case "blurb": {
      const body = (
        <>
          {it.img ? <Photo ctx={ctx} k={`${k}.p0`} src={String(it.img)} alt="" className="mx-auto mb-3 h-16 w-16 object-contain" /> : null}
          {it.title ? (
            <h4 className="divi-look mb-2 font-heading text-[18px] uppercase text-wp-ink" style={lookStyle({ b: (it.look as Look | undefined)?.t ?? (it.look as Look | undefined)?.h4 ?? {} }).style}>
              <Tx k={`${k}.title`}>{it.title}</Tx>
            </h4>
          ) : null}
          <Html html={it.html} k={`${k}.body`} ctx={ctx} look={it.look ? { b: (it.look as Look).b ?? {} } : undefined} />
        </>
      );
      return <div className="text-center">{it.href ? <a href={localHref(String(it.href))}>{body}</a> : body}</div>;
    }
    case "gallery": {
      const imgs = (it.images as { src: string; alt: string }[]) ?? [];
      if (!imgs.length) return null;
      return it.slider ? (
        // Divi's fullwidth gallery slider: one photo at a time across the column.
        <div role="region" className="flex snap-x snap-mandatory overflow-x-auto" tabIndex={0} aria-label="Photo gallery, scroll sideways">
          {imgs.map((g, i) => (
            <Photo key={i} ctx={ctx} k={`${k}.p${i}`} src={g.src} alt={g.alt} className="aspect-[3/2] w-full shrink-0 snap-center object-cover" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {imgs.map((g, i) => (
            <Photo key={i} ctx={ctx} k={`${k}.p${i}`} src={g.src} alt={g.alt} className="aspect-[4/3] w-full object-cover" />
          ))}
        </div>
      );
    }
    case "timeline": {
      type Story = { year: string; when?: string; title: string; img: string; alt: string; html: string; side: string };
      const stories = (it.items as Story[]) ?? [];
      if (it.horizontal) {
        // The live page shows these as a sliding row, three at a time, along a line.
        return (
          <ol className="flex snap-x snap-mandatory gap-5 overflow-x-auto border-t-2 border-wp-mint pb-4 pt-6" tabIndex={0} aria-label="Annual timeline, scroll sideways">
            {stories.map((st, i) => (
              <li key={i} className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.7rem)] lg:w-[calc(33.333%-0.85rem)]">
                <p className="font-label text-2xl uppercase leading-none text-wp-link"><Tx k={`${k}-x${i}.year`}>{st.year}</Tx></p>
                {st.when ? <p className="mb-3 mt-1 text-wp-gray"><Tx k={`${k}-x${i}.when`}>{st.when}</Tx></p> : null}
                <div className="overflow-hidden bg-white shadow-[0_2px_8px_rgb(0_0_0/10%)]">
                  {st.img ? <Photo ctx={ctx} k={`${k}-x${i}.p0`} src={st.img} alt={st.alt} className="aspect-[16/11] w-full object-cover" /> : null}
                  <div className="space-y-2 p-4">
                    {st.title ? <h3 className="font-sans text-[16px] font-bold text-wp-ink"><Tx k={`${k}-x${i}.title`}>{st.title}</Tx></h3> : null}
                    <Html html={st.html} k={`${k}-x${i}`} ctx={ctx} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        );
      }
      const card = ({ st, i }: { st: Story; i: number }) => (
        <li key={i} className="overflow-hidden bg-white shadow-[0_2px_8px_rgb(0_0_0/10%)]">
          <p className="bg-wp-teal px-4 py-2 font-label text-2xl text-white"><Tx k={`${k}-x${i}.year`}>{st.year}</Tx></p>
          {st.img ? <Photo ctx={ctx} k={`${k}-x${i}.p0`} src={st.img} alt={st.alt} className="w-full" /> : null}
          <div className="space-y-2 p-4">
            {st.title ? <h3 className="font-sans text-[16px] font-bold text-wp-ink"><Tx k={`${k}-x${i}.title`}>{st.title}</Tx></h3> : null}
            <Html html={st.html} k={`${k}-x${i}`} ctx={ctx} />
          </div>
        </li>
      );
      // The live timeline packs stories into two columns either side of a line (Cool Timeline
      // "right" stories sit in the left column). Phones read them in order. Each story keeps
      // its own index for edit keys.
      const all = stories.map((st, i) => ({ st, i }));
      const left = all.filter((x) => x.st.side === "right");
      const right = all.filter((x) => x.st.side !== "right");
      return (
        <div className="bg-wp-pale p-4 md:p-6">
          {it.title ? <h2 className="mb-5 font-heading text-[30px] uppercase text-wp-ink"><Tx k={`${k}.title`}>{it.title}</Tx></h2> : null}
          <ol className="space-y-5 md:hidden">{all.map(card)}</ol>
          <div className="relative hidden gap-10 md:grid md:grid-cols-2">
            <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-wp-ink" aria-hidden />
            <ol className="space-y-6">{left.map(card)}</ol>
            <ol className="space-y-6 pt-10">{right.map(card)}</ol>
          </div>
        </div>
      );
    }
    case "cards": {
      const cards = (it.items as { title: string; href: string; img: string; alt: string; tags: string[][]; more: boolean; html?: string }[]) ?? [];
      return (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c, i) => (
            <li key={`${i}-${c.title}`} className="group relative">
              {c.img ? <Photo ctx={ctx} k={`${k}-x${i}.p0`} src={c.img} alt={c.alt} className="aspect-square w-full object-cover transition group-hover:opacity-90" /> : null}
              <h3 className="mt-3 font-label text-[20px] uppercase leading-tight text-wp-ink">
                {c.href ? (
                  <a href={localHref(c.href)} className="text-wp-ink after:absolute after:inset-0 hover:text-wp-link">
                    <Tx k={`${k}-x${i}.title`}>{c.title}</Tx>
                  </a>
                ) : (
                  <Tx k={`${k}-x${i}.title`}>{c.title}</Tx>
                )}
              </h3>
              {c.html ? <Html html={c.html} k={`${k}-x${i}`} ctx={ctx} className="mt-1" /> : null}
              {c.tags.length ? <p className="mt-1 text-wp-gray">{c.tags.map((g) => g.join(", ")).join(" | ")}</p> : null}
              {c.more ? <p className="mt-1 font-label text-[16px] uppercase text-wp-link">Read more →</p> : null}
            </li>
          ))}
        </ul>
      );
    }
    case "collage": {
      // The live page scatters these photos over a mural; phones get a tidy two-column grid.
      const imgs = (it.images as { src: string; alt: string; box: [number, number, number, number] }[]) ?? [];
      return (
        <>
          <div className="relative hidden w-full md:block" style={{ aspectRatio: String(it.ratio) }}>
            {imgs.map((g, i) => (
              <Photo
                key={i}
                ctx={ctx}
                k={`${k}.p${i}`}
                src={g.src}
                alt={g.alt}
                className="absolute border-[6px] border-white object-cover shadow-[0_2px_8px_rgb(0_0_0/15%)]"
                style={{ left: `${g.box[0]}%`, top: `${g.box[1]}%`, width: `${g.box[2]}%`, height: `${g.box[3]}%` }}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 md:hidden">
            {imgs.map((g, i) => {
              // Same photo as the desktop collage (swaps show in both); only the desktop copy carries the edit marker.
              const p = photo(ctx, `${k}.p${i}`, g.src, g.alt);
              // eslint-disable-next-line @next/next/no-img-element
              return <img key={i} src={p.src} alt={p.alt} loading="lazy" className="aspect-[3/4] w-full border-4 border-white object-cover shadow-[0_2px_8px_rgb(0_0_0/15%)]" />;
            })}
          </div>
        </>
      );
    }
    case "video":
      return <YouTubeLite id={String(it.id)} />;
    case "videos":
      return <VideoSlider ids={it.ids as string[]} titles={it.titles as string[] | undefined} label={`${ctx.title} videos`} />;
    case "toggle":
      return (
        <details className="divi-toggle" open={Boolean(it.open)}>
          <summary><Tx k={`${k}.title`}>{it.title}</Tx></summary>
          <Html html={it.html} k={k} ctx={ctx} />
        </details>
      );
    case "accordion":
      return (
        <div className="space-y-2">
          {(it.items as Item[]).map((x, i) => (
            <Module key={i} it={x} ctx={ctx} k={`${k}-x${i}`} />
          ))}
        </div>
      );
    case "faq":
      return <Faq it={it} k={k} ctx={ctx} />;
    case "testimonial":
      return (
        <figure className="relative bg-wp-sand px-8 pb-6 pt-10 text-left">
          <span aria-hidden className="absolute left-1/2 top-0 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-wp-link font-heading text-[34px] leading-none text-white">
            “
          </span>
          <blockquote>
            <Html html={it.html} k={k} ctx={ctx} look={it.look as Look | undefined} />
          </blockquote>
          <figcaption className="mt-4">
            <strong className="text-wp-ink"><Tx k={`${k}.author`}>{it.author}</Tx></strong>
            {it.where ? <span className="block text-wp-gray"><Tx k={`${k}.where`}>{it.where}</Tx></span> : null}
          </figcaption>
        </figure>
      );
    case "cta": {
      const name = plain(it.html).toLowerCase();
      if (it.bg) {
        // A photo box: the name on a light band across the middle, the button under it.
        const b = it.button as Btn | null;
        const href = b?.href ? localHref(b.href) : NEIGHBORHOODS[name];
        return (
          <a
            href={href}
            className="group relative flex h-[350px] flex-col items-center justify-end overflow-hidden bg-wp-ink bg-cover bg-center pb-[58px] text-center shadow-[0_2px_18px_rgb(0_0_0/30%)]"
            style={{ backgroundImage: `url(${wpImage(String(it.bg))})` }}
          >
            <span className="block w-full bg-[rgb(225_225_225/90%)] p-5 font-heading text-[20px] uppercase leading-tight text-wp-ink transition group-hover:bg-white/95">
              <Tx k={`${k}.title`}>{plain(it.title || it.html)}</Tx>
            </span>
            {b?.text || NEIGHBORHOODS[name] ? (
              <span className="absolute bottom-[9px] rounded-[3px] bg-wp-forest px-[21px] py-[3px] font-label text-[17px] uppercase leading-[29px] text-wp-sand">
                <Tx k={`${k}.button`}>{b?.text || "Browse Neighborhood"}</Tx>
              </span>
            ) : null}
          </a>
        );
      }
      const btn = (it.button as Btn | null) ?? (NEIGHBORHOODS[name] ? { text: "", href: NEIGHBORHOODS[name] } : null);
      const box = (
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-wp-pale p-5 text-center">
          {it.title ? <h3 className="font-heading text-[20px] uppercase text-wp-ink"><Tx k={`${k}.title`}>{it.title}</Tx></h3> : null}
          {it.html ? <Html html={it.html} k={k} ctx={ctx} className="font-heading uppercase tracking-wide" /> : null}
          {btn?.text ? <Button b={btn} k={`${k}.button`} /> : null}
        </div>
      );
      return btn && !btn.text ? (
        <a href={btn.href} className="block h-full transition hover:-translate-y-0.5">
          {box}
        </a>
      ) : (
        box
      );
    }
    case "divider": {
      const dw = (it.look as Look | undefined)?.m?.dw;
      return <hr className="mx-auto my-2 w-full border-t border-black/10" style={dw ? { width: `${dw}%` } : undefined} />;
    }
    case "counter":
      return (
        <div className="text-center">
          <p className="font-heading text-[clamp(2.2rem,4vw,3.1rem)] font-bold leading-tight text-wp-ink">
            <Tx k={`${k}.number`}>{`${it.prefix ?? ""}${it.number ?? ""}${it.suffix ?? ""}`}</Tx>
          </p>
          <p className="mx-auto mt-2 w-fit border-t-2 border-wp-mint pt-2 font-label text-[1.5rem] uppercase leading-none text-wp-link"><Tx k={`${k}.title`}>{it.title}</Tx></p>
        </div>
      );
    case "map": {
      const id = String(it.id);
      if (id === "29" && ctx.maps.has("18")) return null; // phone copy of the neighborhood map
      ctx.maps.add(id);
      const m = MAPS[id];
      if (!m) return null;
      return <SiteMap polygons={m.polygons as MapPolygon[]} markers={m.markers as MapMarker[]} label={`Map of ${ctx.title}`} />;
    }
    case "listings":
      return <IdxEmbed widget="results" filterId={ctx.filterId} label={`${ctx.title} homes for sale`} />;
    case "idx": {
      const hood = it.hood ? ctx.hoods[String(it.hood)] : undefined;
      const w = String(it.w) as IdxWidget;
      return (
        <IdxEmbed
          widget={w}
          filterId={hood ? hood.filterId : w === "results" || w === "map" ? ctx.filterId : null}
          label={hood ? `Homes for sale in ${hood.name}` : `${ctx.title}: ${w === "search" ? "search homes" : w === "open-houses" ? "open houses" : w === "market-report" ? "market report" : "homes for sale"}`}
        />
      );
    }
    case "valuation":
      return (
        <div className="bg-white">
          <SellMyHouseForm />
        </div>
      );
    case "calculator":
      return <MortgageCalculator />;
    case "photoform":
      return <PhotoSubmitForm />;
    case "contactform":
      return <ContactForm />;
    case "guideform":
      return <GuideRequestForm guide={it.guide === "seller" ? "seller" : "buyer"} />;
    case "testimonials": {
      // Strong Testimonials grid: title, round photo, the opening lines with "Read more", the client.
      const list = (it.items as { title: string; img: string; short: string; full: string; author: string; where: string }[]) ?? [];
      return (
        <ul className="mx-auto grid max-w-[340px] gap-5">
          {list.map((t, i) => (
            <li key={i} className="border border-wp-hair bg-white p-5 text-left">
              <h3 className="font-label text-[28px] leading-tight text-wp-black">
                <Tx k={`${k}-x${i}.title`}>{t.title}</Tx>
              </h3>
              {t.img ? <Photo ctx={ctx} k={`${k}-x${i}.p0`} src={t.img} alt="" className="float-left mb-2 mr-3 mt-3 size-[75px] rounded-full object-cover" /> : null}
              <details className="group mt-3">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">
                    <Tx k={`${k}-x${i}.short`}>{t.short}</Tx>…{" "}
                  </span>
                  <span className="text-wp-link underline group-open:hidden">Read more</span>
                  <span className="hidden text-wp-link underline group-open:inline">Show less</span>
                </summary>
                <p className="mt-2 text-wp-black">
                  <Tx k={`${k}-x${i}.full`}>{t.full}</Tx>
                </p>
              </details>
              <p className="clear-both mt-3 text-right text-[12px] text-wp-black">
                <Tx k={`${k}-x${i}.author`}>{t.author}</Tx>
                {t.where ? <span className="block text-wp-gray"><Tx k={`${k}-x${i}.where`}>{t.where}</Tx></span> : null}
              </p>
            </li>
          ))}
        </ul>
      );
    }
    case "signup":
      return (
        // The live MailOptin box: a heading, the email field, "Next", the privacy line.
        <div className="bg-wp-sky p-5 text-center text-wp-black">
          <p className="mb-4 text-[14px] font-bold">Don’t miss out on the latest news in town!</p>
          <div className="text-left">
            <HeroSignupForm />
          </div>
          <p className="mt-3 text-[11px] font-semibold">
            Your information is protected by our{" "}
            <Link href="/privacy-policy/" className="text-wp-black underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      );
    case "posts": {
      const posts = ctx.posts[`${it.category ?? ""}:${it.count ?? 3}`] ?? [];
      return <PostCards posts={posts} layout={String(it.layout)} meta={Boolean(it.meta)} excerpt={it.excerpt !== false} />;
    }
    case "postgrid":
      return <PostGrid posts={ctx.allPosts} categories={ctx.categories} filters={(it.filters as string[]) ?? []} active={ctx.query?.cat} />;
    case "embed":
      return null; // background videos are drawn by the hero; other embeds are not carried over
    case "slider":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          {(it.slides as { title: string; html: string; button: Btn | null }[]).map((s, i) => (
            <div key={i} className="bg-wp-pale p-6 text-center">
              <h3 className="mb-2 font-heading text-[20px] text-wp-ink"><Tx k={`${k}-x${i}.title`}>{s.title}</Tx></h3>
              <Html html={s.html} k={`${k}-x${i}`} ctx={ctx} />
              {s.button ? <Button b={s.button} k={`${k}-x${i}.button`} /> : null}
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
}

type Ctx = {
  title: string;
  maps: Set<string>;
  filterId?: string | null;
  edits: PageEditData;
  editing: boolean;
  hasH1: boolean;
  posts: Record<string, Post[]>;
  allPosts: Post[];
  categories: Category[];
  hoods: Record<string, { name: string; filterId: string | null }>;
  query?: Record<string, string | undefined>;
};

const frac = (w: string) => {
  const [a, b] = w.split("/").map(Number);
  return b ? a / b : 1;
};

/** A length read at 1366px, scaled with the window (Divi sizes most spacing in % of the width). */
const vw = (px: number) => `${(px / 13.66).toFixed(2)}vw`;

/** Divi's column widths with its default gutter (5.5% between columns): k/n of a row. */
const GUTTER = 5.5;
function diviWidth(f: number): number {
  for (let n = 1; n <= 12; n++) {
    const k = Math.round(f * n);
    if (Math.abs(k / n - f) < 0.01) return (k * (100 - (n - 1) * GUTTER)) / n + (k - 1) * GUTTER;
  }
  return f * 100;
}

/** A row of photo link boxes (CTAs with a background) runs edge to edge with no gaps, as on the live site. */
const isPhotoRow = (cols: Col[]) => cols.length > 1 && cols.every((c) => c.items.length === 1 && c.items[0].t === "cta" && c.items[0].bg);

function Columns({ cols, ctx, k, parent = "1/1" }: { cols: Col[]; ctx: Ctx; k: string; parent?: string }) {
  if (isPhotoRow(cols) && cols.length > 3) {
    return (
      <div className={`grid grid-cols-2 ${cols.length === 5 ? "md:grid-cols-5" : cols.length === 6 ? "md:grid-cols-3" : "md:grid-cols-4"}`}>
        {cols.map((c, i) => (
          <Module key={i} it={c.items[0]} ctx={ctx} k={`${k}-c${i}-i0`} />
        ))}
      </div>
    );
  }
  // Divi sizes inner columns against their parent column (1/4 inside a 1/2 column is half of it).
  // Widths come from the live page when measured (pct); the gap is what the columns leave over.
  const within = frac(parent);
  const widths = cols.map((c) => c.pct ?? diviWidth(Math.min(1, frac(c.w) / within)));
  const spare = 100 - widths.reduce((a, b) => a + b, 0);
  const gap = cols.length > 1 ? Math.max(0, spare / (cols.length - 1)) : 0;
  return (
    <div className="flex flex-col gap-[30px] min-[981px]:flex-row min-[981px]:gap-x-[var(--gap)]" style={{ ["--gap" as string]: `${gap.toFixed(3)}%` }}>
      {cols.map((c, i) => {
        const look = c.look ?? {};
        // The live sidebars are #30afc0 with white text (2.6:1); they use the site's darker teal for AA.
        const bg = look.bg && ["wp-sea", "wp-aqua", "wp-cyan", "wp-mint"].includes(look.bg) ? "wp-teal" : look.bg;
        const style: CSSProperties = {
          ["--w" as string]: `${widths[i]}%`,
          backgroundColor: color(bg),
          ...(c.pad ? { paddingTop: c.pad[0], paddingRight: vw(c.pad[1]), paddingBottom: c.pad[2], paddingLeft: vw(c.pad[3]) } : padStyle(look.pad)),
          ...(c.bg ? { backgroundImage: `url(${wpImage(c.bg)})`, backgroundSize: "cover", backgroundPosition: "center" } : {}),
        };
        return (
          <div
            key={i}
            // The real estate pages' teal 1/4 sidebar stays in view while the page scrolls, as on the live site.
            className={`w-full space-y-[30px] ${c.inline ? "inline-btns" : ""} ${bg === "wp-teal" ? "on-dark" : ""} min-[981px]:w-[var(--w)] min-[981px]:shrink-0 ${c.items.length ? "" : "max-[980px]:hidden"} ${look.bg && c.w === "1/4" ? "min-[981px]:sticky min-[981px]:top-[20px] min-[981px]:self-start" : ""}`}
            style={style}
          >
            {c.items.map((it, j) =>
              it.t === "row" ? (
                <div key={j} className={vis(it.hide)}>
                  <Columns cols={(it as unknown as Row).cols} ctx={ctx} k={`${k}-c${i}-i${j}`} parent={c.w} />
                </div>
              ) : (
                <div key={j} className={`${it.t === "button" ? "btn-item" : ""} ${vis(it.hide)}`}>
                  <Module it={it} ctx={ctx} k={`${k}-c${i}-i${j}`} />
                </div>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The light (or dark) wash laid over a section's background photo. */
function veilColor(v?: Veil): string | null {
  if (v === "none") return null;
  if (!v || v === "sand") return "color-mix(in srgb, var(--scl-sand-100) 90%, transparent)";
  if (v === "white") return "rgb(255 255 255 / 80%)";
  const base = v.c === "black" ? "0 0 0" : v.c === "sand" ? "247 247 239" : "255 255 255";
  return `rgb(${base} / ${Math.round(v.a * 100)}%)`;
}

function bgStyle(bg: string | undefined, v: Veil | undefined, fit?: [string, string]): CSSProperties {
  if (!bg) return {};
  const wash = veilColor(v);
  return {
    backgroundImage: wash ? `linear-gradient(${wash}, ${wash}), url(${wpImage(bg)})` : `url(${wpImage(bg)})`,
    backgroundSize: fit ? (wash ? `cover, ${fit[0]}` : fit[0]) : "cover",
    backgroundPosition: fit ? (wash ? `center, ${fit[1]}` : fit[1]) : "center",
    backgroundRepeat: "no-repeat",
  };
}

/** The page title over the bay photo, as the live site's header shows it on inner pages. */
function Banner({ title, image }: { title: ReactNode; image: string }) {
  return (
    <section
      className="relative isolate flex min-h-[190px] items-center justify-center overflow-hidden bg-wp-sky bg-cover bg-center py-[35px] min-[981px]:min-h-[213px]"
      style={{ backgroundImage: `linear-gradient(rgb(8 25 64 / 57%), var(--scl-wp-cyan)), url(${wpImage(image)})` }}
    >
      <h1 className="wp-row pb-2.5 text-center font-[family-name:var(--font-raleway-real)] text-[clamp(32px,4.6vw,63px)] font-medium leading-[1.25] text-wp-ink">{title}</h1>
    </section>
  );
}

function Hero({ hero, title, vimeo, poster, h }: { hero: Item; title: ReactNode; vimeo?: string; poster?: string; h?: number }) {
  if (hero.signup) {
    // Home page: the Vimeo loop with the welcome line, the newsletter box and "Scroll down" at its foot.
    const btn = ((hero.buttons as Btn[]) ?? [])[0];
    return (
      <section
        className="relative isolate flex min-h-[1149px] flex-col items-center justify-end overflow-hidden bg-wp-ink bg-cover bg-center pb-[315px] text-center text-white max-[980px]:hidden"
        style={poster ? { backgroundImage: `url(${wpImage(poster)})` } : undefined}
      >
        {vimeo ? (
          <div className="absolute inset-0 -z-10">
            <HeroVideo vimeoId={vimeo} />
          </div>
        ) : null}
        <div className="absolute inset-0 -z-10 bg-black/25" aria-hidden />
        <h1 className="mb-2.5 px-4 font-[Arial,sans-serif] text-[21px] font-medium text-white [text-shadow:0_1px_6px_rgb(0_0_0/50%)]">
          <T k="hero.lead">{String(hero.lead ?? "")}</T>
        </h1>
        <div className="mx-auto w-[min(658px,90%)] px-5 pb-5 pt-2.5">
          <p className="text-[21px] font-medium leading-[1.7] [text-shadow:0_1px_6px_rgb(0_0_0/50%)]">Don’t miss out on the latest news in town!</p>
          <div className="mt-5 text-left">
            <HeroSignupForm />
          </div>
          <p className="mt-2 text-[12px] [text-shadow:0_1px_4px_rgb(0_0_0/60%)]">
            Your information is protected by our{" "}
            <Link href="/privacy-policy/" className="text-white underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
        {btn?.text ? (
          <a href={localHref(btn.href)} className="mt-6 inline-flex min-h-11 items-center rounded-[3px] bg-wp-teal px-5 py-1.5 font-label text-[20px] uppercase leading-[34px] tracking-[3px] text-white hover:opacity-85">
            <T k="hero.button">{btn.text}</T>
          </a>
        ) : null}
      </section>
    );
  }
  return (
    <section
      className="relative isolate flex min-h-[260px] items-center justify-center overflow-hidden bg-wp-ink bg-cover bg-center md:min-h-[var(--hh)]"
      style={{ ["--hh" as string]: `${h ?? 460}px`, ...(poster ? { backgroundImage: `url(${wpImage(poster)})` } : {}) }}
    >
      {vimeo ? (
        <div className="absolute inset-0 -z-10 opacity-90">
          <HeroVideo vimeoId={vimeo} />
        </div>
      ) : null}
      <div className="absolute inset-0 -z-10 bg-black/30" aria-hidden />
      <h1 className="wp-row text-center font-sans text-[clamp(2.4rem,6vw,4.5rem)] font-light text-white [text-shadow:0_2px_12px_rgb(0_0_0/45%)]">{title}</h1>
    </section>
  );
}

/** Everything a page's plugin slots need from the database, fetched before rendering. */
async function pageData(layout: DiviLayout) {
  const items: Item[] = [];
  const walk = (list: Item[]) => {
    for (const it of list) {
      items.push(it);
      if (it.t === "row") for (const c of (it as unknown as Row).cols) walk(c.items);
    }
  };
  for (const s of layout.sections) for (const r of s.rows) for (const c of r.cols) walk(c.items);
  const postKeys = [...new Set(items.filter((x) => x.t === "posts").map((x) => `${x.category ?? ""}:${x.count ?? 3}`))];
  const hoodSlugs = [...new Set(items.filter((x) => x.t === "idx" && x.hood).map((x) => String(x.hood)))];
  const grid = items.some((x) => x.t === "postgrid");
  const [postLists, hoodList, allPosts, categories] = await Promise.all([
    Promise.all(postKeys.map((key) => latestPosts(key.split(":")[0] || null, Number(key.split(":")[1]) || 3))),
    Promise.all(hoodSlugs.map((s) => getNeighborhoodBySlug(s))),
    grid ? allPostCards() : Promise.resolve([] as Post[]),
    grid ? getCategories() : Promise.resolve([] as Category[]),
  ]);
  return {
    posts: Object.fromEntries(postKeys.map((key, i) => [key, postLists[i]])),
    hoods: Object.fromEntries(hoodSlugs.map((s, i) => [s, { name: hoodList[i]?.name ?? s, filterId: (hoodList[i] as { bbFilterId?: string | null } | null)?.bbFilterId ?? null }])),
    allPosts,
    categories,
  };
}

export async function DiviPage({ layout, filterId = null, query }: { layout: DiviLayout; filterId?: string | null; query?: Record<string, string | undefined> }) {
  const path = layout.slug === "home" ? "/" : `/${layout.slug}/`;
  const [s0, data] = await Promise.all([editablePage(layout.slug, path), pageData(layout)]);
  // Short name for labels: the banner title ("Alder Manor"), not the long SEO page title.
  const heroItem = layout.sections.flatMap((s) => s.rows.flatMap((r) => r.cols.flatMap((c) => c.items))).find((x) => x.t === "hero");
  const heroTitle = heroItem?.title || heroItem?.lead;
  const ctx: Ctx = {
    title: heroTitle ? String(heroTitle) : layout.title,
    maps: new Set(),
    filterId,
    edits: s0.edits,
    editing: s0.editing,
    // The home page's welcome line is its desktop h1; phones get the phone-only heading as their h1.
    hasH1: Boolean(heroItem?.title || heroItem?.lead || layout.banner),
    query,
    ...data,
  };
  const secs = layout.sections;
  const heroAt = secs.findIndex((s) => s.rows.some((r) => r.cols.some((c) => c.items.some((i) => i.t === "hero"))));
  return (
    // "bare": the WordPress blank-page template (a landing page without the site header and footer).
    <article className={`wp-look ${layout.bare ? "wp-bare" : ""}`}>
      <EditMarker />
      {layout.banner && heroAt < 0 ? <Banner title={<T k="banner.title">{layout.title}</T>} image={layout.banner} /> : null}
      {secs.map((s, i) => {
        const items = s.rows.flatMap((r) => r.cols.flatMap((c) => c.items));
        const hero = items.find((x) => x.t === "hero");
        if (hero) {
          const embed = items.find((x) => x.t === "embed" && String(x.src).includes("vimeo"));
          const vimeo = embed ? String(embed.src).match(/video\/(\d+)/)?.[1] : undefined;
          return (
            <Hero
              key={i}
              h={s.h}
              hero={hero}
              title={<T k="hero.title">{String(hero.title || hero.lead || layout.title)}</T>}
              vimeo={vimeo}
              poster={hero.poster ? String(hero.poster) : s.bg}
            />
          );
        }
        // The phone-only title above a video banner repeats the banner's title.
        if (heroAt === i + 1 && items.length === 1 && /^<h1/i.test(String(items[0].html ?? "").trim())) return null;
        if (s.rows.length === 1 && isPhotoRow(s.rows[0].cols) && s.rows[0].cols.length > 3) {
          return (
            <section key={i} id={s.id} className={vis(s.hide)}>
              <Columns cols={s.rows[0].cols} ctx={ctx} k={`s${i}-r0`} />
            </section>
          );
        }
        // An empty section the live page keeps only for its spacing.
        if (!s.rows.length && s.gap) {
          return <div key={i} aria-hidden className={`h-[50px] min-[981px]:h-[var(--gap)] ${vis(s.hide)}`} style={{ ["--gap" as string]: vw(s.gap) }} />;
        }
        const look = s.look ?? {};
        const collage = s.rows.some((r) => r.cols.some((c) => c.items.some((x) => x.t === "collage")));
        // Section padding from the live page (default: Divi's 4% of the width); phones get 50px.
        const spt = s.pad ? vw(s.pad[0]) : look.pad?.t != null ? `${look.pad.t}px` : "4vw";
        const spb = s.pad ? vw(s.pad[1]) : look.pad?.b != null ? `${look.pad.b}px` : "4vw";
        return (
          <section
            key={i}
            id={s.id}
            className={`relative isolate ${s.popup ? "wp-popup" : ""} ${s.bgfit ? "max-[980px]:!bg-cover max-[980px]:!bg-center" : ""} ${s.pad && !s.pad[0] ? "" : "pt-[50px]"} ${s.pad && !s.pad[1] ? "" : "pb-[50px]"} min-[981px]:pt-[var(--spt)] min-[981px]:pb-[var(--spb)] ${vis(s.hide)}`}
            style={{ ["--spt" as string]: spt, ["--spb" as string]: spb, backgroundColor: color(look.bg), ...bgStyle(s.bg, s.veil, s.bgfit), ...(look.blend ? { backgroundBlendMode: look.blend } : {}) }}
          >
            {look.mask ? (
              // Divi's background mask: a shape drawn over the section photo (the diagonal bands on Gallery).
              <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-no-repeat [background-size:100%_100%] max-[980px]:hidden" style={{ backgroundImage: `url("${look.mask}")` }} />
            ) : null}
            {s.rows.map((r, j) => {
              const rl = r.look ?? {};
              const empty = !r.cols.some((c) => c.items.length);
              // A row with its own photo keeps the live height.
              const photoRow = Boolean(r.bg && r.h);
              const p = r.pad;
              const rowStyle: CSSProperties = {
                ["--rw" as string]: r.rw ? `${r.rw}%` : r.vw ? `${r.vw}%` : "80%",
                ["--rmw" as string]: `${r.mw ?? 1280}px`,
                ["--rpt" as string]: p ? vw(p[0]) : "2vw",
                ["--rpb" as string]: p ? vw(p[2]) : "2vw",
                ...(p && (p[1] || p[3]) ? { paddingLeft: vw(p[3]), paddingRight: vw(p[1]) } : {}),
                backgroundColor: color(rl.bg),
                ...padStyle(rl.pad),
                ...bgStyle(r.bg, r.veil ?? (r.bg ? "none" : undefined)),
                ...(photoRow ? { minHeight: `min(${r.h}px, ${((r.h ?? 0) / 13.66).toFixed(1)}vw + 120px)` } : {}),
                ...(empty && r.ratio && !photoRow ? { aspectRatio: String(r.ratio) } : {}),
                ...(rl.minh ? { ["--rmh" as string]: `${rl.minh}px` } : {}),
              };
              return (
                <div
                  key={j}
                  className={`mx-auto ${collage ? "w-full px-4" : s.full ? "w-full" : "w-[80%] max-w-[var(--rmw)] min-[981px]:w-[var(--rw)]"} ${empty ? "" : "py-[30px] min-[981px]:pt-[var(--rpt)] min-[981px]:pb-[var(--rpb)]"} ${photoRow ? "flex flex-col justify-center" : ""} ${rl.minh ? "min-[981px]:flex min-[981px]:min-h-[var(--rmh)] [&>*]:flex-1" : ""} ${vis(r.hide)}`}
                  style={rowStyle}
                >
                  {empty ? null : <Columns cols={r.cols} ctx={ctx} k={`s${i}-r${j}`} />}
                </div>
              );
            })}
          </section>
        );
      })}
    </article>
  );
}
