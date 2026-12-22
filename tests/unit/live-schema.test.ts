import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildLiveJsonLd, type LivePageMeta } from "@/lib/live/schema";
import { LIVE_SLUGS } from "@/lib/live/snapshot-index";

type Node = Record<string, unknown> & { "@type": string | string[] };

const load = (slug: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "src/content/live/pages", `${slug}.json`), "utf8")) as {
    slug: string;
    path: string;
    title: string;
    meta: LivePageMeta;
    html: string;
  };

const graph = (slug: string, parents: { name: string; path: string }[] = []) =>
  (buildLiveJsonLd(load(slug), { parents }) as unknown as { "@graph": Node[] })["@graph"];

const ofType = (nodes: Node[], type: string) =>
  nodes.filter((n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).includes(type));

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("structured data for pages copied from the live site", () => {
  it("every copied page has the site, its publisher, the page and a breadcrumb trail", () => {
    for (const slug of LIVE_SLUGS) {
      const nodes = graph(slug);
      expect(ofType(nodes, "WebSite"), slug).toHaveLength(1);
      expect(ofType(nodes, "NewsMediaOrganization"), slug).toHaveLength(1);
      expect(ofType(nodes, "BreadcrumbList"), slug).toHaveLength(1);
      const page = nodes.find((n) => String(n["@id"] ?? "").endsWith("#webpage"));
      expect(page, slug).toBeTruthy();
    }
  });

  it("links point at absolute addresses", () => {
    for (const slug of LIVE_SLUGS) {
      const json = JSON.stringify(buildLiveJsonLd(load(slug), { parents: [] }));
      for (const m of json.matchAll(/"(?:url|item|@id)":"([^"]+)"/g)) expect(m[1], slug).toMatch(/^https?:\/\//);
    }
  });

  it("lists the questions the About page answers, word for word", () => {
    const page = load("about-san-carlos");
    const faq = ofType(graph("about-san-carlos"), "FAQPage")[0] as unknown as { mainEntity: { name: string }[] };
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(2);
    for (const q of faq.mainEntity) expect(text(page.html)).toContain(q.name);
  });

  it("adds no FAQ where a page asks no questions", () => {
    expect(ofType(graph("history-of-san-carlos"), "FAQPage")).toHaveLength(0);
  });

  it("describes Viv and Mark with the licences shown on their page", () => {
    const people = ofType(graph("one-of-the-best-realtor-teams-in-san-carlos-ca"), "Person");
    expect(people.map((p) => p.name).sort()).toEqual(["Mark Martinho", "Viv Kelvin"]);
    const shown = text(load("one-of-the-best-realtor-teams-in-san-carlos-ca").html);
    for (const p of people) {
      const id = (p.identifier as { value: string }[])[0].value;
      expect(shown).toContain(id);
      expect(shown).toContain(String(p.email));
    }
  });

  it("marks listing pages as collections, not articles", () => {
    const nodes = graph("restaurants-and-services");
    expect(ofType(nodes, "CollectionPage")).toHaveLength(1);
    expect(ofType(nodes, "Article")).toHaveLength(0);
  });

  it("treats nested listing pages as collections too", () => {
    const nodes = graph("restaurants-and-services__all-restaurants");
    expect(ofType(nodes, "CollectionPage")).toHaveLength(1);
    expect(ofType(nodes, "Article")).toHaveLength(0);
  });

  it("keeps the live page's dates on its article", () => {
    const page = load("history-of-san-carlos");
    const [article] = ofType(graph("history-of-san-carlos"), "Article");
    expect(article.datePublished).toBe(page.meta.datePublished);
    expect(article.dateModified).toBe(page.meta.dateModified);
  });

  it("builds the trail from the parent pages", () => {
    const [crumbs] = ofType(
      graph("restaurants-and-services__all-restaurants", [{ name: "Restaurants & Services", path: "/restaurants-and-services/" }]),
      "BreadcrumbList",
    ) as unknown as { itemListElement: { position: number; name: string }[] }[];
    expect(crumbs.itemListElement.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(crumbs.itemListElement[0].name).toBe("Home");
    expect(crumbs.itemListElement[1].name).toBe("Restaurants & Services");
  });

  it("adds the admin's own JSON-LD from Page SEO", () => {
    const extra = { "@type": "Event", name: "Test" };
    const nodes = (buildLiveJsonLd(load("hometown-days"), { parents: [], extra }) as unknown as { "@graph": Node[] })["@graph"];
    expect(ofType(nodes, "Event")).toHaveLength(1);
  });

  it("doesn't repeat an FAQ the admin's JSON-LD already holds", () => {
    const extra = [{ "@type": "FAQPage", mainEntity: [] }];
    const nodes = (buildLiveJsonLd(load("about-san-carlos"), { parents: [], extra }) as unknown as { "@graph": Node[] })["@graph"];
    expect(ofType(nodes, "FAQPage")).toHaveLength(1);
  });

  it("every page has exactly one main heading for screen readers", () => {
    for (const slug of LIVE_SLUGS) {
      const { html } = load(slug);
      const h1s = [...html.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)].filter((m) => !/aria-level="2"/.test(m[1]));
      const words = new Set(h1s.map((m) => text(m[2]).trim().toLowerCase()));
      expect(words.size, slug).toBe(1);
    }
  });
});
