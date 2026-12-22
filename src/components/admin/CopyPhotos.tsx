import { storageReady } from "@/lib/photos/store";

import { CopyPhotosButton } from "./CopyPhotosButton";

/** Above the Media list: copies the old WordPress photos into the site's own storage. */
export function CopyPhotos() {
  return (
    <section style={{ margin: "0 0 24px", padding: "16px 20px", borderRadius: 8, border: "1px solid var(--theme-elevation-150)" }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>Photos from the old site</h2>
      {storageReady() ? (
        <CopyPhotosButton />
      ) : (
        <p style={{ margin: "6px 0 0" }}>
          Photo storage isn&rsquo;t connected yet, so photos are still read from the old WordPress site. Add the storage keys in Vercel and redeploy; the copy button
          appears here.
        </p>
      )}
    </section>
  );
}
