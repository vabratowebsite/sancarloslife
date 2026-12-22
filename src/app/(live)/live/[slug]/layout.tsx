import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LiveRuntime } from "@/components/live/LiveRuntime";
import { Lightbox } from "@/components/media/Lightbox";
import { indexingAllowed } from "@/lib/indexing";
import { getLiveSnapshot } from "@/lib/live/snapshot";

import "./widgets.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://sancarloslife.com"),
  robots: indexingAllowed() ? undefined : { index: false, follow: false },
  alternates: { types: { "application/rss+xml": "/feed/" } },
};

/**
 * Root layout for pages copied from the live WordPress site (src/content/live). It loads only the
 * live page's own stylesheets (in the live order) and the self-hosted fonts, not the site's
 * Tailwind CSS, so the Divi markup renders exactly as it does on sancarloslife.com.
 * Visitors reach these pages at their normal URLs: src/proxy.ts rewrites /<slug>/ to /live/<slug>/.
 */
export default async function LiveLayout({ children, params }: LayoutProps<"/live/[slug]">) {
  const { slug } = await params;
  const page = await getLiveSnapshot(slug);
  if (!page) notFound();
  return (
    <html lang="en-US">
      <head>
        {/* The live site's own stylesheets, unbundled and in their original order (that order decides which rules win). */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/live/fonts.css" />
        {page.css.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/live/overrides.css" />
      </head>
      <body className={page.bodyClass}>
        {children}
        <LiveRuntime />
        <Lightbox />
      </body>
    </html>
  );
}
