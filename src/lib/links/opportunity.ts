import { z } from "zod";

/**
 * Backlink opportunities found by the weekly link job (a scheduled Claude run that searches the web and
 * records what it finds through the website connector). Nothing here sends anything: each opportunity
 * carries a drafted message that a person reads, edits and sends from their own email.
 */
export const OPPORTUNITY_KINDS = [
  "unlinked-mention", // a page that names San Carlos Life (or Viv & Mark) without linking
  "broken-link", // a local page with a dead link where one of our pages fits
  "listing", // a business or community directory where the site should be listed
  "featured-business", // a business with a page on the site that could link back to it
  "press-request", // a reporter asking for a local source
  "resource-page", // a local "useful links" page our guide fits on
] as const;
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number];

/** Kinds that are pitched to someone, so they need a drafted message. */
const PITCHED = new Set<OpportunityKind>(["unlinked-mention", "broken-link", "featured-business", "press-request", "resource-page"]);

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$)|\.(local|internal|localhost)$/i;

export const publicHttpsUrl = z
  .string()
  .max(2000)
  .url()
  .refine((u) => {
    const url = new URL(u);
    return url.protocol === "https:" && !PRIVATE_HOST.test(url.hostname) && url.hostname.includes(".");
  }, "Must be a public https address");

/** A page on our own site, given as a path ("/hometown-days/"). */
const ourPath = z.string().max(300).regex(/^\/[^\s]*$/, "Must be a path on this site, like /hometown-days/");

export const opportunityInput = z
  .object({
    kind: z.enum(OPPORTUNITY_KINDS),
    url: publicHttpsUrl,
    site: z.string().min(1).max(200),
    ourPage: ourPath.optional(),
    evidence: z.string().min(1).max(2000),
    contact: z
      .object({
        name: z.string().max(200).optional(),
        email: z.string().email().max(300).optional(),
        formUrl: publicHttpsUrl.optional(),
      })
      .optional(),
    draftSubject: z.string().max(200).optional(),
    draftBody: z.string().max(5000).optional(),
    deadline: z.string().datetime({ offset: true }).optional(),
  })
  .superRefine((o, ctx) => {
    if (PITCHED.has(o.kind) && !o.draftBody?.trim()) {
      ctx.addIssue({ code: "custom", path: ["draftBody"], message: "Draft the message a person would send" });
    }
  });
export type OpportunityInput = z.infer<typeof opportunityInput>;

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$)/i;

/** One key per kind and page, however the address was written (www, tracking tags, trailing slash, #anchor). */
export function linkKey(kind: string, url: string): string {
  const u = new URL(url);
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.replace(/\/+$/, "") || "/";
  return `${kind}|${host}${path}${query}`;
}
