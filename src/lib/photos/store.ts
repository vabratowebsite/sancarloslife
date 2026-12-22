import "server-only";

import type { S3 } from "@aws-sdk/client-s3";
import sharp from "sharp";

import { librarySource, pageKey, type Resize, uploadPath, wpUrl } from "./paths";

/**
 * Photos live in the Cloudflare R2 bucket (S3_* variables). A photo that isn't there yet is read from the
 * old WordPress site, saved to the bucket when it's configured, and served; so nothing goes missing while
 * the copy (Media → "Copy photos") runs. The old site must stay up until that copy reports no failures.
 */
export const storageReady = () =>
  Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY);

const MAX_BYTES = 40 * 1024 * 1024;
// Page photos never change under the same name; library photos can be cropped again in the admin.
const PAGE_CACHE = "public, max-age=86400, s-maxage=2592000";
const LIBRARY_CACHE = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", pdf: "application/pdf",
};
const typeOf = (name: string) => TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";

let client: Promise<S3> | undefined;
function s3() {
  client ??= import("@aws-sdk/client-s3").then(
    ({ S3 }) =>
      new S3({
        endpoint: process.env.S3_ENDPOINT,
        region: process.env.S3_REGION || "auto",
        forcePathStyle: true,
        credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || "", secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "" },
      }),
  );
  return client;
}
const Bucket = () => process.env.S3_BUCKET as string;
const missing = (e: unknown) => {
  const x = e as { name?: string; $metadata?: { httpStatusCode?: number } };
  return x?.name === "NoSuchKey" || x?.name === "NotFound" || x?.$metadata?.httpStatusCode === 404;
};

export async function stored(key: string): Promise<boolean> {
  try {
    await (await s3()).headObject({ Bucket: Bucket(), Key: key });
    return true;
  } catch (e) {
    if (missing(e)) return false;
    throw e;
  }
}
export async function save(key: string, body: Buffer) {
  await (await s3()).putObject({ Bucket: Bucket(), Key: key, Body: body, ContentType: typeOf(key) });
}

/** The old site asks us to slow down (429) or is unwell (5xx): try again later. */
export class BusyError extends Error {}

/** Reads one upload from the old site. Null when it isn't there. */
export async function fromOldSite(url: string): Promise<Buffer | null> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(25_000), headers: { "User-Agent": "SanCarlosLife-photo-copy" } });
  } catch {
    throw new BusyError("The old site didn't answer");
  }
  // The old site sends visitors of a missing photo to another page. Only these mean "try again later":
  if (res.status === 429 || res.status >= 500) throw new BusyError(`The old site answered ${res.status}`);
  if (!res.ok) return null;
  const type = res.headers.get("content-type") ?? "";
  if (!/^(image\/|application\/pdf)/i.test(type) || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
  const body = Buffer.from(await res.arrayBuffer());
  return body.length && body.length <= MAX_BYTES ? body : null;
}

/** The same crops Payload makes for the library (centre crop; hero keeps its shape). */
export const resized = (body: Buffer, r: Resize) =>
  sharp(body).rotate().resize({ width: r.width, height: r.height, fit: "cover", position: "centre", withoutEnlargement: !r.height }).toBuffer();

function headers(key: string, length?: number) {
  const page = key.startsWith("photos/");
  const name = key.split("/").pop() as string;
  const h = new Headers({ "Content-Type": typeOf(name), "Cache-Control": page ? PAGE_CACHE : LIBRARY_CACHE, "X-Content-Type-Options": "nosniff" });
  if (length) h.set("Content-Length", String(length));
  // An SVG opened on its own could run scripts; as a download it still shows inside pages.
  if (/\.svg$/i.test(name)) h.set("Content-Disposition", "attachment");
  return h;
}

async function serve(key: string, rel: string, resize?: Resize): Promise<Response> {
  if (storageReady()) {
    try {
      const obj = await (await s3()).getObject({ Bucket: Bucket(), Key: key });
      if (obj.Body) return new Response(obj.Body.transformToWebStream() as ReadableStream, { headers: headers(key, obj.ContentLength) });
    } catch (e) {
      if (!missing(e)) console.error("Photo storage read failed", (e as Error).name);
    }
  }
  try {
    const source = await fromOldSite(wpUrl(rel));
    if (!source) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
    const body = resize ? await resized(source, resize) : source;
    if (storageReady()) await save(key, body).catch((e) => console.error("Photo storage write failed", (e as Error).name));
    return new Response(new Blob([new Uint8Array(body)]).stream(), { headers: headers(key, body.length) });
  } catch {
    // Let the visitor's browser ask the old site itself rather than show a broken photo.
    return new Response(null, { status: 302, headers: { Location: wpUrl(rel), "Cache-Control": "no-store" } });
  }
}

export async function servePagePhoto(path: string): Promise<Response> {
  const rel = uploadPath(path);
  return rel ? serve(pageKey(rel), rel) : new Response("Not found", { status: 404 });
}

/** Library file; undefined leaves it to Payload (files uploaded in the admin). */
export async function serveLibraryPhoto(filename: string): Promise<Response | undefined> {
  const source = librarySource(filename);
  return source ? serve(filename, source.rel, source.resize) : undefined;
}
