"use client";

import { useDocumentInfo, useFormFields } from "@payloadcms/ui";

/**
 * Sidebar button on review-queue items (posts, desk pages, events, places, city
 * projects): opens the latest draft on the real page, where its words and photos
 * can be changed in place. Saved changes become a new draft in the approval queue.
 */
export function OpenOnPage() {
  const { collectionSlug, id } = useDocumentInfo();
  const slug = useFormFields(([fields]) => fields.slug?.value as string | undefined);
  const type = useFormFields(([fields]) => fields.type?.value as string | undefined);
  if (!id || !slug) return null;
  const path =
    collectionSlug === "events"
      ? `/event/${slug}/`
      : collectionSlug === "city-projects"
        ? `/city-projects/${slug}/`
        : collectionSlug === "places"
          ? `/${type === "restaurant" || type === "bar" ? "restaurant" : "store"}/${slug}/`
          : `/${slug}/`;
  return (
    <div style={{ marginBottom: 16 }}>
      {/* A plain link on purpose: /edit/ turns edit mode on, so it must not be prefetched. */}
      <a href={`/edit/?path=${encodeURIComponent(path)}`} className="btn btn--style-primary btn--size-small" style={{ margin: 0 }}>
        Open on page
      </a>
      <p style={{ margin: "6px 0 0", fontSize: 13, opacity: 0.8 }}>
        Change words and photos on the real page. Saving there keeps a new draft here; save this form first if you changed anything in it.
      </p>
    </div>
  );
}
