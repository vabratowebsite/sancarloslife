import { toPhotoPaths } from "@/lib/photos/paths";
import { absolute, SITE_URL } from "@/lib/seo";

/**
 * Structured data (schema.org JSON-LD) for the pages copied from the live site. Every fact comes from the
 * page itself, read by scripts/migrate/96-live-snapshot.py into the snapshot's `meta`: dates, description and
 * share image from the live page's Rank Math schema, the questions its toggles answer, the agents it profiles,
 * the logo and the social links in its footer. Nothing is added that a visitor can't see on the page.
 */
export type LivePageMeta = {
  name: string;
  description?: string;
  datePublished?: string;
  dateModified?: string;
  image?: { url: string; width: number; height: number };
  article?: boolean;
  keywords?: string;
  faq?: { q: string; a: string }[];
  agents?: { name: string; jobTitle: string; dre: string; gc?: string; telephone: string; email: string }[];
  logo?: string;
  sameAs?: string[];
};

type Page = { slug: string; path: string; title: string; meta?: LivePageMeta };

const ORG = `${SITE_URL}/#organization`;
const SITE = `${SITE_URL}/#website`;

/** Pages that list things (cards, posts, places, videos): CollectionPage, never an article. */
const COLLECTIONS = new Set([
  "san-carlos-life-blog",
  "restaurants-and-services",
  "restaurants-and-services__all-restaurants",
  "restaurants-and-services__all-shops-services",
  "attractions",
  "parks-of-san-carlos",
  "events-and-activities",
  "the-neighborhood",
  "videos-of-san-carlos-ca",
  "gallery",
  "explore-the-city",
]);
const NOT_ARTICLES = new Set(["home", "contact-us", "privacy-policy", "cookie-policy", "thank-you", "thank-you-for-sending-your-photo", "subscribe"]);

const pageType = (slug: string) =>
  slug === "contact-us"
    ? "ContactPage"
    : slug === "one-of-the-best-realtor-teams-in-san-carlos-ca"
      ? "AboutPage"
      : COLLECTIONS.has(slug)
        ? "CollectionPage"
        : "WebPage";

/** The photo's address on this site (the old uploads folder goes away with WordPress). */
const photoUrl = (u: string) => {
  const p = toPhotoPaths(u);
  return p.startsWith("/") ? absolute(p) : p;
};

const plain = (s: string) => s.replace(/\s*[|–-]\s*San Carlos Life\s*$/i, "").trim();

export function buildLiveJsonLd(page: Page, opts: { parents: { name: string; path: string }[]; extra?: unknown }) {
  const meta: LivePageMeta = page.meta ?? { name: plain(page.title) };
  const key = page.slug.replace(/\//g, "__"); // snapshot files store nested slugs as "a/b"
  const url = absolute(page.path);
  const pageId = `${url}#webpage`;
  const name = plain(page.title) || meta.name;
  const image = meta.image ? { "@type": "ImageObject", url: photoUrl(meta.image.url), width: meta.image.width, height: meta.image.height } : undefined;

  const graph: Record<string, unknown>[] = [
    {
      "@type": ["NewsMediaOrganization", "Organization"],
      "@id": ORG,
      name: "San Carlos Life",
      url: absolute("/"),
      ...(meta.logo ? { logo: { "@type": "ImageObject", url: photoUrl(meta.logo) } } : {}),
      ...(meta.sameAs?.length ? { sameAs: meta.sameAs } : {}),
    },
    {
      "@type": "WebSite",
      "@id": SITE,
      url: absolute("/"),
      name: "San Carlos Life",
      publisher: { "@id": ORG },
      inLanguage: "en-US",
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${absolute("/search/")}?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": pageType(key),
      "@id": pageId,
      url,
      name,
      ...(meta.description ? { description: meta.description } : {}),
      isPartOf: { "@id": SITE },
      ...(image ? { primaryImageOfPage: image } : {}),
      ...(meta.datePublished ? { datePublished: meta.datePublished } : {}),
      ...(meta.dateModified ? { dateModified: meta.dateModified } : {}),
      breadcrumb: { "@id": `${url}#breadcrumb` },
      inLanguage: "en-US",
    },
  ];

  const trail = [{ name: "Home", path: "/" }, ...opts.parents, ...(page.path === "/" ? [] : [{ name: meta.name || name, path: page.path }])];
  graph.push({
    "@type": "BreadcrumbList",
    "@id": `${url}#breadcrumb`,
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: absolute(t.path) })),
  });

  if (meta.article && !COLLECTIONS.has(key) && !NOT_ARTICLES.has(key)) {
    graph.push({
      "@type": "Article",
      "@id": `${url}#article`,
      headline: (meta.name || name).slice(0, 110),
      ...(meta.description ? { description: meta.description } : {}),
      ...(image ? { image } : {}),
      ...(meta.datePublished ? { datePublished: meta.datePublished } : {}),
      ...(meta.dateModified ? { dateModified: meta.dateModified } : {}),
      ...(meta.keywords ? { keywords: meta.keywords } : {}),
      author: { "@id": ORG },
      publisher: { "@id": ORG },
      mainEntityOfPage: { "@id": pageId },
      isPartOf: { "@id": pageId },
      inLanguage: "en-US",
    });
  }

  // The admin's own additions (Page SEO → JSON-LD, which holds the old Rank Math FAQ/LocalBusiness schema).
  const extra = opts.extra;
  const extras: Record<string, unknown>[] = [];
  if (extra && typeof extra === "object") {
    const items = Array.isArray(extra) ? extra : "@graph" in extra ? ((extra as { "@graph": unknown[] })["@graph"] ?? []) : [extra];
    for (const item of items) if (item && typeof item === "object") extras.push(item as Record<string, unknown>);
  }
  const extraHasFaq = extras.some((n) => ([] as unknown[]).concat(n["@type"] ?? []).includes("FAQPage"));

  if (meta.faq && meta.faq.length >= 2 && !extraHasFaq) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      isPartOf: { "@id": pageId },
      mainEntity: meta.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }

  for (const a of meta.agents ?? []) {
    graph.push({
      "@type": "Person",
      "@id": `${url}#${a.name.toLowerCase().replace(/[^a-z]+/g, "-")}`,
      name: a.name,
      jobTitle: a.jobTitle,
      telephone: a.telephone,
      email: a.email,
      worksFor: { "@type": "RealEstateAgent", name: "Vabrato" },
      identifier: [
        { "@type": "PropertyValue", propertyID: "California DRE license", value: a.dre },
        ...(a.gc ? [{ "@type": "PropertyValue", propertyID: "California contractor license", value: a.gc }] : []),
      ],
      subjectOf: { "@id": pageId },
    });
  }

  graph.push(...extras);

  return { "@context": "https://schema.org", "@graph": graph };
}
