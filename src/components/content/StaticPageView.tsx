import Image from "next/image";
import Link from "next/link";

import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import { DeskPublisher } from "@/components/content/DeskPublisher";
import type { StaticPage } from "@/content/pages";
import { restoreDesk } from "@/lib/desk/restore";
import { editImgAttrs, ei, EditMarker, T } from "@/lib/pageEdits";

/**
 * A code page: heading band, then its HTML body (or children, for template-driven
 * pages). Call editablePage() before rendering it so its words and photos can be
 * changed with the on-page editor.
 */
export function StaticPageView({
  slug,
  page,
  html,
  children,
}: {
  slug: string;
  page: StaticPage;
  html?: string | null;
  children?: React.ReactNode;
}) {
  const img = page.image && ei("hero.image", { ...page.image, alt: "" });
  if (page.desk && html) {
    return (
      <div className="scl-desk scl-project">
        <EditMarker />
        <section className="scl-hero" aria-labelledby="page-title">
          <div className="scl-wrap">
            <nav className="scl-crumbs" aria-label="Breadcrumb">
              <Link href="/">Home</Link> › <span aria-current="page">{page.title}</span>
            </nav>
            <p className="scl-label">
              {page.desk.kicker[0]} <span className="navy">{page.desk.kicker[1]}</span>
            </p>
            <h1 id="page-title">
              <T k="hero.title">{page.heading || page.title}</T>
            </h1>
            {page.subheading && (
              <p className="scl-answer">
                <T k="hero.subheading">{page.subheading}</T>
              </p>
            )}
            {page.desk.updated && <p className="scl-updated">Last updated {page.desk.updated}</p>}
          </div>
        </section>
        <div className="prose scl-project-body" dangerouslySetInnerHTML={{ __html: restoreDesk(html) }} />
        <DeskPublisher />
      </div>
    );
  }
  return (
    <>
      <EditMarker />
      <section className="relative overflow-hidden bg-teal-50">
        {img && (
          <Image
            {...editImgAttrs(img)}
            src={img.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-25"
          />
        )}
        <div className="container-site relative py-14">
          <Breadcrumbs items={[{ name: page.title, path: `/${slug}/` }]} />
          <h1 className="mt-3 max-w-4xl text-h2 md:text-h1">
            <T k="hero.title">{page.heading || page.title}</T>
          </h1>
          {page.subheading && (
            <p className="mt-4 max-w-2xl text-ink-500">
              <T k="hero.subheading">{page.subheading}</T>
            </p>
          )}
        </div>
      </section>
      <div className="container-site py-10">
        {html && (
          <div
            className="prose max-w-3xl"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
        {children}
      </div>
    </>
  );
}
