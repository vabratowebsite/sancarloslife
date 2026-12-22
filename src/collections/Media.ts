import type { CollectionConfig } from "payload";

import { anyone, isStaffUser, staffOnly } from "../access/roles";

export const Media: CollectionConfig = {
  slug: "media",
  admin: {
    group: "Content",
    defaultColumns: ["filename", "alt", "updatedAt"],
    components: { beforeListTable: ["/components/admin/CopyPhotos#CopyPhotos"] },
  },
  access: {
    read: anyone,
    create: staffOnly,
    update: staffOnly,
    delete: staffOnly,
  },
  endpoints: [
    {
      // One slice of the photo copy; the "Copy photos" button calls it until nothing is left.
      path: "/copy-photos",
      method: "post",
      handler: async (req) => {
        if (!isStaffUser(req.user)) return Response.json({ error: "Sign in as staff first." }, { status: 401 });
        const { storageReady } = await import("../lib/photos/store");
        if (!storageReady()) return Response.json({ error: "Photo storage isn't connected yet." }, { status: 409 });
        const body = (await req.json?.().catch(() => null)) as { stage?: unknown; after?: unknown; giveUp?: unknown } | null;
        const stage = body?.stage === "pages" ? "pages" : "library";
        const after = Number.isInteger(body?.after) && Number(body?.after) >= 0 ? Number(body?.after) : 0;
        const { copyPhotos } = await import("../lib/photos/copy");
        try {
          return Response.json(await copyPhotos(req.payload, { stage, after }, body?.giveUp === true));
        } catch (e) {
          req.payload.logger.error({ err: e, msg: "Photo copy stopped" });
          return Response.json({ error: "The storage refused the request. Check the five S3 settings in Vercel, then try again." }, { status: 502 });
        }
      },
    },
  ],
  upload: {
    // Photos imported from WordPress come from storage or, until copied, from the old site.
    handlers: [
      async (_req, { params }) => {
        const { serveLibraryPhoto } = await import("../lib/photos/store");
        return serveLibraryPhoto(params.filename) as Promise<Response>;
      },
    ],
    staticDir: "media",
    mimeTypes: ["image/*", "application/pdf"],
    focalPoint: true,
    imageSizes: [
      { name: "thumbnail", width: 400, height: 300, position: "centre" },
      { name: "card", width: 768, height: 512, position: "centre" },
      { name: "hero", width: 1920, height: undefined, position: "centre" },
    ],
    adminThumbnail: "thumbnail",
  },
  fields: [
    {
      name: "alt",
      type: "text",
      required: true,
      admin: { description: "Describe the image for people using screen readers." },
    },
    { name: "caption", type: "text" },
    { name: "credit", type: "text" },
    {
      name: "wpAttachmentId",
      type: "number",
      index: true,
      admin: { position: "sidebar", readOnly: true, description: "WordPress attachment id (migration)." },
    },
  ],
};
