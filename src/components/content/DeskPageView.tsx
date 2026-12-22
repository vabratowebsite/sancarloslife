import Image from "next/image";
import Link from "next/link";

import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import { DeskPublisher } from "@/components/content/DeskPublisher";
import { isDeskMade, RichText } from "@/components/content/RichText";
import { Cta, Faq, PageHero, Section } from "@/components/sections";
import { JsonLd } from "@/components/seo/JsonLd";
import { docEditing, docImgAttrs, DocMarker, editableDoc, F } from "@/lib/docEdits/render";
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
  const jsonLd = (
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
  );
  // Guides the Operations Desk designed keep its article layout (desk-content.css).
  if (isDeskMade(page.sections)) return <DeskGuide page={page} path={path} hero={hero} updated={updated} jsonLd={jsonLd} />;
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
      {jsonLd}
    </>
  );
}

/** The opening of a desk guide (intro, key numbers or fact box), kept at the top of its first section's text. */
const hasLead = (page: DeskPage) => JSON.stringify(page.sections?.[0]?.body ?? "").includes("scl-lead");

/** Imported labels end with the address ("Title. Publisher, 2026. https://… Accessed …"); the link already carries it. */
const sourceTitle = (label: string) => label.replace(/\s*https?:\/\/[\s\S]*$/, "") || label;
/** Imported answers still hold bare footnote numbers ("[1, 2]"). */
const plainAnswer = (answer: string) => answer.replace(/\s*\[\d+(?:,\s*\d+)*\]/g, "");

function DeskGuide({ page, path, hero, updated, jsonLd }: { page: DeskPage; path: string; hero: ReturnType<typeof mediaSrc>; updated: string; jsonLd: React.ReactNode }) {
  const faq = page.faq ?? [];
  const sources = page.sources ?? [];
  const cta = page.cta;
  const editing = docEditing();
  return (
    <div className="scl-desk scl-guide">
      <DocMarker />
      <article className="scl-post-body">
        <Breadcrumbs items={[{ name: page.title, path }]} />
        {page.eyebrow ? (
          <p className="scl-label">
            <F k="eyebrow">{page.eyebrow}</F>
          </p>
        ) : null}
        <h1>
          <F k="title">{page.title}</F>
        </h1>
        {updated ? <p className="scl-guide-date">Last updated {formatDate(updated)}</p> : null}
        {hero ? (
          <figure className="scl-img">
            <Image {...docImgAttrs("hero", hero)} src={hero.src} alt={hero.alt} width={hero.width} height={hero.height} priority sizes="(min-width: 900px) 780px, 100vw" />
          </figure>
        ) : null}
        {hasLead(page) ? (
          <RichText data={page.sections![0].body} editPath="sections.0.body" part="lead" />
        ) : (
          <p>
            <F k="summary">{page.summary}</F>
          </p>
        )}
        {(page.sections ?? []).map((s, i) => (
          <section key={s.id ?? i} id={`section-${i + 1}`} className="scl-guide-section">
            <h2>
              <F k={`sections.${i}.heading`}>{s.heading}</F>
            </h2>
            <RichText data={s.body} editPath={`sections.${i}.body`} part="rest" />
          </section>
        ))}
        {cta?.heading && cta.buttonLabel && cta.buttonHref ? (
          <aside className="scl-cta soft" aria-label="From the publishers">
            <p className="k">From the publishers</p>
            <h3>
              <F k="cta.heading">{cta.heading}</F>
            </h3>
            {cta.text ? (
              <p>
                <F k="cta.text">{cta.text}</F>
              </p>
            ) : null}
            <Link className="scl-btn" href={cta.buttonHref}>
              <F k="cta.buttonLabel">{cta.buttonLabel}</F>
            </Link>
          </aside>
        ) : null}
        {faq.length > 0 ? (
          <section className="scl-faq" aria-labelledby="guide-faq">
            <h2 id="guide-faq" className="scl-label">
              Frequently asked <span className="navy">questions</span>
            </h2>
            {faq.map((f, i) =>
              editing ? (
                <div key={f.id ?? i}>
                  <h3>
                    <F k={`faq.${i}.question`}>{f.question}</F>
                  </h3>
                  <p>
                    <F k={`faq.${i}.answer`}>{f.answer}</F>
                  </p>
                </div>
              ) : (
                <details key={f.id ?? i}>
                  <summary>{f.question}</summary>
                  <p>{plainAnswer(f.answer)}</p>
                </details>
              ),
            )}
            <JsonLd
              data={{
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: plainAnswer(f.answer) } })),
              }}
            />
          </section>
        ) : null}
        {sources.length > 0 ? (
          <section className="scl-sources" aria-labelledby="guide-sources">
            <h2 id="guide-sources" className="scl-label">
              Sources and <span className="navy">notes</span>
            </h2>
            <ol className="scl-footnotes">
              {sources.map((s, i) => (
                <li key={s.id ?? i} id={`fn-${i + 1}`}>
                  {/^https?:/.test(s.url) ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      <F k={`sources.${i}.label`}>{editing ? s.label : sourceTitle(s.label)}</F>
                    </a>
                  ) : (
                    <F k={`sources.${i}.label`}>{s.label}</F>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </article>
      <DeskPublisher />
      {jsonLd}
    </div>
  );
}
