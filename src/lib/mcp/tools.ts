import "server-only";

import type { Payload, TypedUser, Where } from "payload";
import { z } from "zod";

import { isStaffUser } from "@/access/roles";
import { STATIC_PAGES, staticPage } from "@/content/pages";
import { loadPageHtml } from "@/content/pages/load";
import { buildDraft } from "@/lib/ai/draft";
import { FORMATS, type FormatKey } from "@/lib/ai/formats";
import { lexicalToText } from "@/lib/ai/lexical";
import { linkKey, OPPORTUNITY_KINDS, opportunityInput } from "@/lib/links/opportunity";
import { attachPhoto, AttachError } from "@/lib/media/attach";
import { importPhotoFromUrl, PhotoError } from "@/lib/media/fromUrl";
import { fromPexels, fromSourcePages, searchQuery } from "@/lib/media/suggest";
import { siteSearch } from "@/lib/queries/search";

/**
 * Tools the website connector offers to AI assistants (Claude, ChatGPT and
 * other MCP clients). Read tools are open to any signed-in staff account;
 * write tools only create or change DRAFTS and send them to the Approval
 * queue. Nothing here approves or publishes: that stays with people in
 * /admin/desk.
 */

export type ToolContext = { payload: Payload; user: TypedUser };
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  run: (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>;
};

export class ToolError extends Error {}

const COLLECTIONS = ["posts", "desk-pages", "events", "places", "city-projects"] as const;
type Coll = (typeof COLLECTIONS)[number];
const TITLE: Record<Coll, string> = { posts: "title", "desk-pages": "title", events: "title", places: "name", "city-projects": "title" };
const DRAFTS: Record<Coll, boolean> = { posts: true, "desk-pages": true, events: false, places: true, "city-projects": true };
const FORMAT_OF: Record<Coll, FormatKey> = { posts: "blog", "desk-pages": "desk-page", events: "event", places: "place", "city-projects": "city-project" };

const collEnum = { type: "string", enum: [...COLLECTIONS], description: "posts = blog posts; desk-pages = guide pages made through the desk" };
const parse = <T extends z.ZodTypeAny>(schema: T, args: unknown): z.infer<T> => {
  const r = schema.safeParse(args ?? {});
  if (!r.success) throw new ToolError(r.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "));
  return r.data;
};
const needStaff = (user: TypedUser) => {
  if (!isStaffUser(user)) throw new ToolError("This account can't change content. Ask an admin for an editor role.");
};

/** Rich-text fields become readable text for the AI. */
function readable(doc: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) {
    if (v && typeof v === "object" && "root" in (v as object)) out[`${k}_text`] = lexicalToText(v);
    else if (Array.isArray(v)) out[k] = v.map((x) => (x && typeof x === "object" ? readable(x as Record<string, unknown>) : x));
    else out[k] = v;
  }
  return out;
}

export const TOOLS: Tool[] = [
  {
    name: "search_site",
    title: "Search the site",
    description: "Search published San Carlos Life content (events, places, neighborhoods, parks, blog posts, pages) by keywords.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Words to search for" } }, required: ["query"] },
    annotations: { readOnlyHint: true },
    run: async (args) => {
      const { query } = parse(z.object({ query: z.string().min(2).max(80) }), args);
      return siteSearch(query);
    },
  },
  {
    name: "list_items",
    title: "List items",
    description: "List blog posts, desk pages, events, places or city projects, newest edits first, optionally only those in a desk review state.",
    inputSchema: {
      type: "object",
      properties: {
        collection: collEnum,
        reviewState: { type: "string", enum: ["none", "in-review", "approved", "rejected"] },
        limit: { type: "number", minimum: 1, maximum: 50 },
      },
      required: ["collection"],
    },
    annotations: { readOnlyHint: true },
    run: async (args, { payload, user }) => {
      const a = parse(z.object({ collection: z.enum(COLLECTIONS), reviewState: z.enum(["none", "in-review", "approved", "rejected"]).optional(), limit: z.number().int().min(1).max(50).default(20) }), args);
      const res = await payload.find({
        collection: a.collection,
        where: (a.reviewState ? { "review.state": { equals: a.reviewState } } : {}) as Where,
        draft: DRAFTS[a.collection],
        sort: "-updatedAt",
        limit: a.limit,
        depth: 0,
        user,
        overrideAccess: false,
      });
      return res.docs.map((d) => {
        const doc = d as unknown as Record<string, unknown> & { review?: { state?: string } };
        return { id: doc.id, title: doc[TITLE[a.collection]], slug: doc.slug, status: doc._status ?? doc.status, reviewState: doc.review?.state ?? "none", updatedAt: doc.updatedAt };
      });
    },
  },
  {
    name: "get_item",
    title: "Read an item",
    description: "Read one blog post, desk page, event, place or city project in full (latest draft), with rich text as plain text ('## ' headings, '- ' bullets).",
    inputSchema: { type: "object", properties: { collection: collEnum, id: { type: ["string", "number"] } }, required: ["collection", "id"] },
    annotations: { readOnlyHint: true },
    run: async (args, { payload, user }) => {
      const a = parse(z.object({ collection: z.enum(COLLECTIONS), id: z.union([z.string(), z.number()]) }), args);
      const doc = await payload.findByID({ collection: a.collection, id: a.id, draft: DRAFTS[a.collection], depth: 1, user, overrideAccess: false }).catch(() => null);
      if (!doc) throw new ToolError("Not found, or this account can't read it.");
      return readable(doc as unknown as Record<string, unknown>);
    },
  },
  {
    name: "get_page",
    title: "Read a site page",
    description: "Read one of the site's fixed pages (About, Hometown Days, Privacy and others) as HTML, by its address slug. Lists the slugs when called without one.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } } },
    annotations: { readOnlyHint: true },
    run: async (args) => {
      const { slug } = parse(z.object({ slug: z.string().max(120).optional() }), args);
      if (!slug) return Object.entries(STATIC_PAGES).map(([s, p]) => ({ slug: s, title: p.title }));
      const page = staticPage(slug);
      if (!page) throw new ToolError("No fixed page with that slug. Blog posts and desk pages are read with get_item.");
      return { slug, title: page.title, heading: page.heading, subheading: page.subheading, html: (await loadPageHtml(slug)) ?? "" };
    },
  },
  {
    name: "get_prompt",
    title: "Get a writing prompt",
    description:
      "Get the site's current prompt for a format (blog, desk-page = guide page, event, place = restaurant or business profile, city-project): instructions, rules, example and the exact JSON shape submit_draft expects. Use it before writing, so every AI writes the same way.",
    inputSchema: { type: "object", properties: { format: { type: "string", enum: Object.keys(FORMATS) } }, required: ["format"] },
    annotations: { readOnlyHint: true },
    run: async (args, { payload, user }) => {
      const { format } = parse(z.object({ format: z.enum(Object.keys(FORMATS) as [FormatKey, ...FormatKey[]]) }), args);
      const p = (await payload.find({ collection: "ai-prompts", where: { and: [{ format: { equals: format } }, { active: { equals: true } }] }, sort: "-updatedAt", limit: 1, depth: 0, user, overrideAccess: false })).docs[0];
      return { format, prompt: p ? { name: p.name, instructions: p.instructions, rules: p.rules, example: p.example } : null, shape: FORMATS[format].shape };
    },
  },
  {
    name: "submit_draft",
    title: "Submit a draft for approval",
    description:
      "Create a new blog post, guide page, event, restaurant/business profile or city project as a DRAFT and send it to the Approval queue. 'data' must match the shape from get_prompt. Events get their venue and organizer matched by name (created if new). Returns the draft's id and any format problems to fix with update_draft (a missing photo is expected; an editor adds it). Never publishes.",
    inputSchema: {
      type: "object",
      properties: {
        format: { type: "string", enum: Object.keys(FORMATS) },
        data: { type: "object", description: "The draft, shaped as get_prompt describes" },
        note: { type: "string", description: "Optional note for the reviewer (sources checked, open questions)" },
      },
      required: ["format", "data"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(z.object({ format: z.enum(Object.keys(FORMATS) as [FormatKey, ...FormatKey[]]), data: z.record(z.string(), z.unknown()), note: z.string().max(2000).optional() }), args);
      const out = FORMATS[a.format].schema.safeParse(a.data);
      if (!out.success) throw new ToolError(`The draft doesn't match the ${FORMATS[a.format].label} shape: ${out.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      const { data } = await buildDraft(payload, user, a.format, out.data, { source: "claude", note: a.note });
      const doc = (await payload.create({ collection: FORMATS[a.format].collection, data: data as never, draft: true, user, overrideAccess: false })) as unknown as {
        id: number | string;
        review?: { check?: { ok?: boolean; problems?: string[] } };
      };
      return { id: doc.id, collection: FORMATS[a.format].collection, passesFormatCheck: Boolean(doc.review?.check?.ok), problems: doc.review?.check?.problems ?? [] };
    },
  },
  {
    name: "update_draft",
    title: "Revise a draft",
    description:
      "Revise an existing item as a new DRAFT version and send it back to the Approval queue. For posts, guide pages, places and city projects this works on published items too (the live version stays until a person approves). Events have no draft versions, so only unpublished (draft or pending) events can be revised. 'data' is the full item in the get_prompt shape.",
    inputSchema: {
      type: "object",
      properties: { collection: collEnum, id: { type: ["string", "number"] }, data: { type: "object" }, note: { type: "string" } },
      required: ["collection", "id", "data"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(z.object({ collection: z.enum(COLLECTIONS), id: z.union([z.string(), z.number()]), data: z.record(z.string(), z.unknown()), note: z.string().max(2000).optional() }), args);
      const format = FORMAT_OF[a.collection];
      const out = FORMATS[format].schema.safeParse(a.data);
      if (!out.success) throw new ToolError(`The draft doesn't match the ${FORMATS[format].label} shape: ${out.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      const existing = (await payload.findByID({ collection: a.collection, id: a.id, draft: DRAFTS[a.collection], depth: 0, user, overrideAccess: false }).catch(() => null)) as { status?: string } | null;
      if (!existing) throw new ToolError("Not found, or this account can't edit it.");
      if (a.collection === "events" && !["draft", "pending"].includes(String(existing.status))) {
        throw new ToolError("This event is already on the calendar. Events have no draft versions, so the connector can't revise it; describe the change in a note for an editor instead.");
      }
      const { data } = await buildDraft(payload, user, format, out.data, { source: "claude", note: a.note });
      // Keep what the AI doesn't manage (photos, categories, the address of a published item, the event's status).
      delete data.categories;
      delete data.slug;
      delete data.generateSlug;
      delete data.status;
      if (a.collection === "city-projects") data.status = (out.data as { status?: string }).status;
      const doc = (await payload.update({ collection: a.collection, id: a.id, data: data as never, draft: DRAFTS[a.collection], user, overrideAccess: false })) as unknown as {
        id: number | string;
        review?: { check?: { ok?: boolean; problems?: string[] } };
      };
      return { id: doc.id, collection: a.collection, passesFormatCheck: Boolean(doc.review?.check?.ok), problems: doc.review?.check?.problems ?? [] };
    },
  },
  {
    name: "attach_photo",
    title: "Attach a photo to a draft",
    description:
      "Download a photo from a public https address into the media library and set it as an item's photo (posts, events, places and city projects: cover; desk-pages: hero; places can also add it to their gallery). Saved as a new DRAFT version in the Approval queue; the live item doesn't change until a person approves. Only use photos the site may publish: the business's or organizer's own press photos, City of San Carlos images, or the team's own photos. Give the photographer or owner as credit. Alt text describes what's in the photo. Published events can't be changed.",
    inputSchema: {
      type: "object",
      properties: {
        collection: collEnum,
        id: { type: ["string", "number"] },
        imageUrl: { type: "string", description: "https:// address of a JPEG, PNG, WebP, AVIF or GIF photo, at least 400 px on its short side, up to 15 MB" },
        alt: { type: "string", description: "What the photo shows, for screen readers (5 to 200 characters)" },
        credit: { type: "string", description: "Photographer or owner, e.g. 'Photo: City of San Carlos'" },
        caption: { type: "string" },
        role: { type: "string", enum: ["cover", "gallery"], description: "gallery is for places only; default cover" },
        note: { type: "string", description: "Optional note for the reviewer (where the photo came from, permission)" },
      },
      required: ["collection", "id", "imageUrl", "alt", "credit"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(
        z.object({
          collection: z.enum(COLLECTIONS),
          id: z.union([z.string(), z.number()]),
          imageUrl: z.string().trim().url().max(1000),
          alt: z.string().trim().min(5).max(200),
          credit: z.string().trim().min(2).max(120),
          caption: z.string().trim().max(300).optional(),
          role: z.enum(["cover", "gallery"]).default("cover"),
          note: z.string().max(1000).optional(),
        }),
        args,
      );
      if (a.role === "gallery" && a.collection !== "places") throw new ToolError("Only places have a photo gallery; use role cover.");
      // Check the item first, so a photo isn't downloaded for something that can't take it.
      const existing = (await payload.findByID({ collection: a.collection, id: a.id, draft: DRAFTS[a.collection], depth: 0, user, overrideAccess: false }).catch(() => null)) as
        | { status?: string }
        | null;
      if (!existing) throw new ToolError("Not found, or this account can't edit it.");
      if (a.collection === "events" && !["draft", "pending"].includes(String(existing.status))) {
        throw new ToolError("This event is already on the calendar; an editor has to change its photo.");
      }
      let media;
      try {
        media = await importPhotoFromUrl(payload, user, { url: a.imageUrl, alt: a.alt, credit: a.credit, caption: a.caption });
      } catch (e) {
        if (e instanceof PhotoError) throw new ToolError(e.message);
        throw e;
      }
      try {
        const r = await attachPhoto(payload, user, {
          collection: a.collection,
          id: a.id,
          mediaId: media.id,
          role: a.role,
          note: `Photo added through the connector from ${a.imageUrl} (credit: ${a.credit}).${a.note ? ` ${a.note}` : ""}`,
        });
        return { id: r.id, collection: a.collection, field: r.field, media: { id: media.id, width: media.width, height: media.height }, passesFormatCheck: r.passesFormatCheck, problems: r.problems };
      } catch (e) {
        if (e instanceof AttachError) throw new ToolError(e.message);
        throw e;
      }
    },
  },
  {
    name: "suggest_photos",
    title: "Suggest photos for a draft",
    description:
      "List candidate photos for an item in review: images found on its own source pages (its website and the sources in its review note; credited to that site and flagged to check rights), and free Pexels stock photos when the site has a Pexels key (credit the photographer). Read-only: nothing is attached. To use one, call attach_photo with its url, an alt text and its credit. Never use a source image unless the site may publish it (the business's or organizer's own photos, City images, the team's own).",
    inputSchema: {
      type: "object",
      properties: {
        collection: collEnum,
        id: { type: ["string", "number"] },
        query: { type: "string", description: "Optional stock photo search words (default: the item's title or categories)" },
      },
      required: ["collection", "id"],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(z.object({ collection: z.enum(COLLECTIONS), id: z.union([z.string(), z.number()]), query: z.string().trim().max(100).optional() }), args);
      const doc = (await payload.findByID({ collection: a.collection, id: a.id, draft: DRAFTS[a.collection], depth: 0, user, overrideAccess: false }).catch(() => null)) as Record<string, unknown> | null;
      if (!doc) throw new ToolError("Not found, or this account can't see it.");
      const src = await fromSourcePages(doc);
      let stock: Awaited<ReturnType<typeof fromPexels>> = [];
      let stockNote = process.env.PEXELS_API_KEY ? "" : "Stock photos are off: the site has no PEXELS_API_KEY.";
      try {
        stock = await fromPexels(a.query || searchQuery(doc));
      } catch (e) {
        stockNote = (e as Error).message;
      }
      return {
        sourcePagesChecked: src.checked,
        fromSources: src.suggestions,
        stock,
        notes: [...src.errors, stockNote].filter(Boolean),
      };
    },
  },
  {
    name: "list_link_opportunities",
    title: "List link opportunities",
    description:
      "List backlink opportunities already recorded (newest first), so a link run doesn't add the same page twice or pitch a site that already declined. Filter by kind, status or site.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: [...OPPORTUNITY_KINDS] },
        status: { type: "string", enum: ["new", "sent", "won", "lost", "skip"] },
        site: { type: "string", description: "Part of the site name or address" },
        limit: { type: "number", description: "Up to 200 (default 100)" },
      },
    },
    annotations: { readOnlyHint: true },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(
        z.object({
          kind: z.enum(OPPORTUNITY_KINDS).optional(),
          status: z.enum(["new", "sent", "won", "lost", "skip"]).optional(),
          site: z.string().max(200).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        }),
        args,
      );
      const and: Where[] = [];
      if (a.kind) and.push({ kind: { equals: a.kind } });
      if (a.status) and.push({ status: { equals: a.status } });
      if (a.site) and.push({ or: [{ site: { like: a.site } }, { url: { like: a.site } }] });
      const res = await payload.find({
        collection: "link-opportunities",
        where: and.length ? { and } : undefined,
        limit: a.limit ?? 100,
        sort: "-foundAt",
        depth: 0,
        user,
        overrideAccess: false,
      });
      return {
        total: res.totalDocs,
        items: res.docs.map((d) => ({ id: d.id, kind: d.kind, status: d.status, site: d.site, url: d.url, ourPage: d.ourPage, foundAt: d.foundAt })),
      };
    },
  },
  {
    name: "submit_link_opportunity",
    title: "Record a link opportunity",
    description:
      "Record one place that could link to San Carlos Life, with a drafted message for a person to send. Kinds: unlinked-mention (names San Carlos Life, Viv & Mark or our guides without linking), broken-link (a local page's dead link where one of our pages fits), listing (a business or community directory), featured-business (a business we feature that could link to its page), press-request (a reporter looking for a local source), resource-page (a local useful-links page). Only public, relevant, local or real-estate sites: never link farms, paid links, comment spam, forums or sites that sell links. Quote what you found in `evidence`. Write the draft as Viv & Mark of San Carlos Life: short, friendly, specific to the page, no pressure, nothing offered in return for a link. Nothing is sent: a person reviews it in the admin. The same page and kind is only recorded once.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: [...OPPORTUNITY_KINDS] },
        url: { type: "string", description: "The page where the link would go (https)" },
        site: { type: "string", description: "Who runs it" },
        ourPage: { type: "string", description: "Our page to link to, as a path: /hometown-days/" },
        evidence: { type: "string", description: "What you found there, quoted" },
        contact: { type: "object", properties: { name: { type: "string" }, email: { type: "string" }, formUrl: { type: "string" } } },
        draftSubject: { type: "string" },
        draftBody: { type: "string" },
        deadline: { type: "string", description: "Reporter requests: ISO date-time to answer by" },
      },
      required: ["kind", "url", "site", "evidence"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(opportunityInput, args);
      const key = linkKey(a.kind, a.url);
      const existing = await payload.find({ collection: "link-opportunities", where: { key: { equals: key } }, limit: 1, depth: 0, user, overrideAccess: false });
      if (existing.docs[0]) return { id: existing.docs[0].id, duplicate: true, status: existing.docs[0].status };
      const doc = await payload.create({
        collection: "link-opportunities",
        data: { ...a, key, status: "new", foundAt: new Date().toISOString(), foundBy: "claude" },
        user,
        overrideAccess: false,
      });
      return { id: doc.id, duplicate: false };
    },
  },
  {
    name: "log_run",
    title: "Record a research run",
    description:
      "Record a scheduled research run in the desk's run log. Call it at the end of every run: it is also the heartbeat that tells the website's backup runner not to take over.",
    inputSchema: {
      type: "object",
      properties: {
        job: { type: "string", description: "e.g. local-news-scan, events-scan, newsletter-draft" },
        status: { type: "string", enum: ["ok", "partial", "failed"] },
        startedAt: { type: "string", description: "ISO date-time" },
        summary: { type: "string" },
        checked: { type: "number" },
        drafted: { type: "number" },
        notes: { type: "array", items: { type: "array", items: { type: "string" } }, description: '[["ok"|"bad", "what happened"], ...]' },
      },
      required: ["job", "status", "startedAt", "summary"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async (args, { payload, user }) => {
      needStaff(user);
      const a = parse(
        z.object({
          job: z.string().regex(/^[a-z0-9:-]{2,60}$/),
          status: z.enum(["ok", "partial", "failed"]),
          startedAt: z.string().datetime({ offset: true }),
          summary: z.string().max(250),
          checked: z.number().int().min(0).optional(),
          drafted: z.number().int().min(0).optional(),
          notes: z.array(z.tuple([z.enum(["ok", "bad"]), z.string().max(300)])).max(50).optional(),
        }),
        args,
      );
      const doc = await payload.create({ collection: "desk-runs", data: { ...a, runner: "claude", finishedAt: new Date().toISOString() }, user, overrideAccess: false });
      return { id: doc.id };
    },
  },
];
