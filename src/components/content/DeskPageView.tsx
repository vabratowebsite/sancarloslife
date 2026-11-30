import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import { RichText } from "@/components/content/RichText";
import { Cta, Faq, PageHero, Section } from "@/components/sections";
import { JsonLd } from "@/components/seo/JsonLd";
import { DocMarker, editableDoc, F } from "@/lib/docEdits/render";
import { formatDate } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import { absolute } from "@/lib/seo";
import type { DeskPage } from "@/payload-types";

/**
 * The "guide" template for pages made through the Operations Desk: quick
 * answer, sections, FAQ, sources and a call to action. Every desk page looks
 * like this, whoever (or whichever AI) wrote it.
 */
export async function DeskPageView({ page }: { page: DeskPage }) {
  const path = `/${page.slug}/`;
  await editableDoc({ collection: "desk-pages", id: page.id, path, title: page.title });
  const hero = mediaSrc(page.hero, "hero");
  const faq = (page.faq ?? []).map((f) => ({ question: f.question, answer: f.answer }));
  const sources = page.sources ?? [];
  const updated = page.updated || page.updatedAt;
  return (
    <>
      <DocMarker />
      <PageHero
        title={<F k="title">{page.title}</F>}
        subheading={page.eyebrow ? <F k="eyebrow">{page.eyebrow}</F> : undefined}
        image={hero ? { src: hero.src, width: hero.width, height: hero.height, alt: hero.alt } : undefined}
        imageKey="hero"
        crumbs={<Breadcrumbs items={[{ name: page.title, path }]} />}
      />
      <Section id="answer">
        <div className="max-w-3xl rounded-card border-l-4 border-teal-700 bg-teal-50 p-6">
          <p className="eyebrow text-xs text-teal-700">Quick answer</p>
          <p className="mt-2 text-lg">
            <F k="summary">{page.summary}</F>
          </p>
          {updated && <p className="mt-3 text-xs text-ink-500">Last updated {formatDate(updated)}</p>}
        </div>
      </Section>
      {(page.sections ?? []).map((s, i) => (
        <Section key={s.id ?? i} id={`section-${i + 1}`} heading={<F k={`sections.${i}.heading`}>{s.heading}</F>} band={i % 2 === 0}>
          <RichText data={s.body} className="max-w-3xl" editPath={`sections.${i}.body`} />
        </Section>
      ))}
      {faq.length > 0 && (
        <Section id="faq" heading="Frequently asked questions">
          <Faq items={faq} dk="faq" />
        </Section>
      )}
      {sources.length > 0 && (
        <Section id="sources" heading="Sources" band>
          <ul className="grid max-w-3xl gap-2">
            {sources.map((s, i) => (
              <li key={s.id ?? i} id={`fn-${i + 1}`}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center">
                  <F k={`sources.${i}.label`}>{s.label}</F>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {page.cta?.heading && page.cta.buttonLabel && page.cta.buttonHref && (
        <Cta
          heading={<F k="cta.heading">{page.cta.heading}</F>}
          text={page.cta.text ? <F k="cta.text">{page.cta.text}</F> : undefined}
          buttons={[{ label: page.cta.buttonLabel, href: page.cta.buttonHref, node: <F k="cta.buttonLabel">{page.cta.buttonLabel}</F> }]}
        />
      )}
      <JsonLd
        data={
          page.jsonLd ?? {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: page.title,
            description: page.summary,
            dateModified: updated,
            url: absolute(path),
            ...(hero ? { image: absolute(hero.src) } : {}),
            author: { "@type": "Organization", name: "Vabrato Real Estate", url: absolute("/one-of-the-best-realtor-teams-in-san-carlos-ca/") },
            publisher: { "@type": "Organization", name: "San Carlos Life", url: absolute("/") },
            citation: sources.map((s) => s.url),
          }
        }
      />
    </>
  );
}
