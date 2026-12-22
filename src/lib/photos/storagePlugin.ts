import { s3Storage } from "@payloadcms/storage-s3";
import type { Field, Plugin } from "payload";

type Env = Record<string, string | undefined>;

/** Media uploads go to S3-compatible storage (Cloudflare R2). */
export function photoStorage(env: Env): Plugin {
  const s3 = s3Storage({
    collections: { media: true },
    bucket: env.S3_BUCKET || "",
    config: {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION || "us-west-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID || "",
        secretAccessKey: env.S3_SECRET_ACCESS_KEY || "",
      },
    },
  });
  return async (incoming) => {
    const config = await s3(incoming);
    return {
      ...config,
      collections: config.collections?.map((c) =>
        c.slug === "media"
          ? {
              ...c,
              // The storage plugin adds `_objectKey`, which only direct browser uploads (clientUploads,
              // off here) fill in. Virtual means no database column, so switching storage on never
              // changes the schema. Turning clientUploads on needs this removed and a migration.
              fields: c.fields.map((f) => ("name" in f && f.name === "_objectKey" ? ({ ...f, virtual: true } as Field) : f)),
            }
          : c,
      ),
    };
  };
}
