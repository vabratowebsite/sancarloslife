import type { CollectionConfig, Config, Field } from "payload";
import { describe, expect, it } from "vitest";

import { photoStorage } from "@/lib/photos/storagePlugin";

const media: CollectionConfig = { slug: "media", upload: true, fields: [{ name: "alt", type: "text" }] };

// Names of the fields that need a database column ("url" is one of Payload's own upload columns).
const stored = (fields: Field[]) =>
  fields
    .filter((f) => "name" in f && !("virtual" in f && f.virtual) && f.name !== "url")
    .map((f) => ("name" in f ? f.name : ""));

describe("photoStorage", () => {
  it("turning storage on needs no database columns beyond the migrated ones", async () => {
    const out = (await photoStorage({ S3_BUCKET: "b", S3_ENDPOINT: "https://example.com", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s" })(
      { collections: [media] } as unknown as Config,
    )) as Config;
    const collection = out.collections![0];
    expect((collection.upload as { disableLocalStorage?: boolean }).disableLocalStorage).toBe(true);
    expect(stored(collection.fields)).toEqual(["alt"]);
  });
});
