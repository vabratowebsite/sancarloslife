import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import { DeskPublisher } from "@/components/content/DeskPublisher";
import { isDeskMade, RichText } from "@/components/content/RichText";
import { JsonLd } from "@/components/seo/JsonLd";
import { deskLabel } from "@/lib/desk/restore";
import { DocMarker, editableDoc, F, getDraftBySlug } from "@/lib/docEdits/render";
import { formatDate } from "@/lib/format";
import { getCityProject } from "@/lib/queries/community";
import { absolute, buildMetadata } from "@/lib/seo";
import type { CityProject } from "@/payload-types";

type Props = { params: Promise<{ slug: string }> };

/** The HTML of a body kept as sanitized HTML blocks. */
const rawHtmlOf = (body: CityProject["body"]) =>
  ((body as { root?: { children?: { fields?: { html?: string } }[] } } | null)?.root?.children ?? []).map((c) => c.fields?.html ?? "").join("");

const STATUS: Record<string, string> = {
  proposed: "Proposed",
  planning: "Planning",
  approved: "Approved",
  construction: "Under construction",
  completed: "Completed",
  on_hold: "On hold",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getCityProject(slug);
  if (!p) return {};
  return buildMetadata({ path: `/city-projects/${slug}/`, title: `${p.title}: San Carlos City Project`, description: p.summary, seo: p.seo, image: p.cover });
}

export default async function CityProjectPage({ params }: Props) {
  const { slug } = await params;
  // Staff in edit mode see the latest draft (review-queue items wait there).
  const p = (await getDraftBySlug<CityProject>("city-projects", slug)) ?? (await getCityProject(slug));
  if (!p) notFound();
  await editableDoc({ collection: "city-projects", id: p.id, path: `/city-projects/${slug}/`, title: p.title });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    dateModified: p.latestUpdateAt || p.updatedAt,
    mainEntityOfPage: absolute(`/city-projects/${slug}/`),
    publisher: { "@type": "Organization", name: "San Carlos Life" },
  };
  // Project pages made in the Operations Desk keep the desk's layout: a navy band with the
  // title, then the desk's own sections (desk-content.css).
  if (isDeskMade(p.body)) {
    const html = rawHtmlOf(p.body);
    const kicker = deskLabel(html);
    // The desk's own quick answer (with its evidence labels) is in the body; the plain summary is for listings.
    const bodyHasAnswer = html.includes("scl-answer");
    const label = [p.area || "San Carlos", p.status ? (STATUS[p.status] ?? p.status) : ""].filter(Boolean).join(" · ");
    return (
      <div className="scl-desk scl-project">
        <DocMarker />
        <section className="scl-hero scl-project-head" aria-labelledby="project-title">
          <div className="scl-wrap">
            <nav className="scl-crumbs" aria-label="Breadcrumb">
              <Link href="/">Home</Link> › <Link href="/city-projects/">City Projects</Link> › <span aria-current="page">{p.title}</span>
            </nav>
            <p className="scl-label">{kicker ? <>{kicker[0]} <span className="navy">{kicker[1]}</span></> : label}</p>
            <h1 id="project-title">
              <F k="title">{p.title}</F>
            </h1>
            {p.latestUpdateAt ? <p className="scl-updated">Last updated {formatDate(p.latestUpdateAt)}</p> : null}
            {p.summary && !bodyHasAnswer ? (
              <p className="scl-answer">
                <F k="summary">{p.summary}</F>
              </p>
            ) : null}
          </div>
        </section>
        <RichText data={p.body} className="scl-project-body" editPath="body" />
        {/* Desk pages carry their own numbered sources; the list below is for the others. */}
        {(p.sources ?? []).length > 0 && !JSON.stringify(p.body).includes("scl-footnotes") && (
          <section className="scl-sec scl-project-sources" aria-labelledby="sources">
            <div className="scl-wrap scl-narrow">
              <p className="scl-label">Sources</p>
              <h2 id="sources">Where these facts come from</h2>
              <ol className="scl-footnotes">
                {(p.sources ?? []).map((s, i) => (
                  // id="fn-N" so numbered source markers in the text ([1], [2]…) jump here.
                  <li key={s.id} id={`fn-${i + 1}`}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      <F k={`sources.${i}.title`}>{s.title}</F>
                    </a>
                    {s.publishedAt && <span> ({formatDate(s.publishedAt)})</span>}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}
        <DeskPublisher />
        <JsonLd data={jsonLd} />
      </div>
    );
  }
  return (
    <div className="container-site grid grid-cols-[minmax(0,1fr)] gap-10 py-10 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
      <article className="min-w-0">
        <DocMarker />
        <Breadcrumbs items={[{ name: "City Projects", path: "/city-projects/" }, { name: p.title, path: `/city-projects/${slug}/` }]} />
        <h1 className="mt-3 text-h2 md:text-h1">
          <F k="title">{p.title}</F>
        </h1>
        {p.summary && (
          <p className="mt-4 text-lg text-ink-500">
            <F k="summary">{p.summary}</F>
          </p>
        )}
        <RichText data={p.body} className="mt-8" editPath="body" />
        {(p.sources ?? []).length > 0 && (
          <section aria-labelledby="sources" className="mt-10">
            <h2 id="sources" className="text-h4">
              Sources
            </h2>
            <ol className="mt-3 list-decimal pl-6 text-small">
              {(p.sources ?? []).map((s, i) => (
                // id="fn-N" so numbered source markers in the text ([1], [2]…) jump here.
                <li key={s.id} id={`fn-${i + 1}`}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    <F k={`sources.${i}.title`}>{s.title}</F>
                  </a>
                  {s.publishedAt && <span className="text-ink-500"> ({formatDate(s.publishedAt)})</span>}
                </li>
              ))}
            </ol>
          </section>
        )}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Article",
            headline: p.title,
            dateModified: p.latestUpdateAt || p.updatedAt,
            mainEntityOfPage: absolute(`/city-projects/${slug}/`),
            publisher: { "@type": "Organization", name: "San Carlos Life" },
          }}
        />
      </article>
      <aside aria-label="Project status" className="grid h-fit gap-4 rounded-card bg-teal-50 p-6">
        {p.status && (
          <div>
            <h2 className="eyebrow text-teal-700">Status</h2>
            <p className="mt-1 font-bold">{STATUS[p.status] ?? p.status}</p>
          </div>
        )}
        {p.area && (
          <div>
            <h2 className="eyebrow text-teal-700">Area</h2>
            <p className="mt-1">
              <F k="area">{p.area}</F>
            </p>
          </div>
        )}
        {p.latestUpdateAt && (
          <div>
            <h2 className="eyebrow text-teal-700">Last update</h2>
            <p className="mt-1">{formatDate(p.latestUpdateAt)}</p>
          </div>
        )}
        <Link href="/city-projects/" className="text-small">
          All city projects
        </Link>
      </aside>
    </div>
  );
}

export const revalidate = 3600;
