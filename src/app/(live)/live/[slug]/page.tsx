import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LiveForms } from "@/components/live/LiveForms";
import { LiveMaps } from "@/components/live/LiveMaps";
import { LiveSlots, type LiveSlotData } from "@/components/live/LiveSlots";
import { JsonLd } from "@/components/seo/JsonLd";
import { idxKey } from "@/content/idx";
import { getLiveSnapshot, LIVE_SLUGS } from "@/lib/live/snapshot";
import { metadataFromPage } from "@/lib/pageMeta";
import { buildLiveJsonLd } from "@/lib/live/schema";
import { getNeighborhoodBySlug, getPageSeo } from "@/lib/queries/pages";
import { getSettings } from "@/lib/queries/settings";

export const dynamicParams = false;

export function generateStaticParams() {
  return LIVE_SLUGS.map((slug) => ({ slug }));
}

/** Public path of a snapshot slug ("home" → "/", "a__b" → "/a/b/"). */
function publicSlug(slug: string) {
  return slug === "home" ? "home" : slug.replace(/__/g, "/");
}

export async function generateMetadata({ params }: PageProps<"/live/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await getLiveSnapshot(slug);
  if (!page) return {};
  return metadataFromPage(publicSlug(slug), { title: page.title.replace(/\s*[|–-]\s*San Carlos Life\s*$/i, "") });
}

/** What the page's slots (MLS listings) need: the Buying Buddy key, neighborhood filters, contact details. */
async function slotData(html: string): Promise<LiveSlotData | null> {
  if (!html.includes("data-scl-slot")) return null;
  const hoodSlugs = [...new Set([...html.matchAll(/data-hood="([a-z-]+)"/g)].map((m) => m[1]))];
  const [settings, hoods] = await Promise.all([getSettings(), Promise.all(hoodSlugs.map((s) => getNeighborhoodBySlug(s)))]);
  return {
    idxKey: idxKey(),
    phone: settings.phone,
    email: settings.email,
    hoods: Object.fromEntries(hoodSlugs.map((s, i) => [s, { name: hoods[i]?.name ?? s, filterId: hoods[i]?.bbFilterId ?? null }])),
  };
}

/** The breadcrumb trail above a nested page ("a__b" → the snapshot of "a"). */
async function parentPages(slug: string) {
  const parts = slug.split("__").slice(0, -1);
  const out: { name: string; path: string }[] = [];
  for (let i = 0; i < parts.length; i++) {
    const parent = await getLiveSnapshot(parts.slice(0, i + 1).join("__"));
    if (parent) out.push({ name: parent.meta?.name || parent.title, path: parent.path });
  }
  return out;
}

export default async function LivePage({ params }: PageProps<"/live/[slug]">) {
  const { slug } = await params;
  const page = await getLiveSnapshot(slug);
  if (!page) notFound();
  const [slots, seo, parents] = await Promise.all([slotData(page.html), getPageSeo(publicSlug(slug)), parentPages(slug)]);
  // The HTML is the live page's #page-container (header, content and footer), sanitized.
  return (
    <>
      <JsonLd data={buildLiveJsonLd(page, { parents, extra: seo?.jsonLd })} />
      <div className="scl-live" style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: page.html }} />
      {slots ? <LiveSlots data={slots} /> : null}
      {page.html.includes("wpgmza_map") ? <LiveMaps title={page.meta?.name || page.title} /> : null}
      {page.html.includes("data-scl-form") ? <LiveForms /> : null}
    </>
  );
}
