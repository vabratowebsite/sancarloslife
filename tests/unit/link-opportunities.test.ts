import { describe, expect, it } from "vitest";

import { linkKey, opportunityInput, OPPORTUNITY_KINDS } from "@/lib/links/opportunity";

const base = {
  kind: "unlinked-mention",
  url: "https://www.example-news.com/2026/12/san-carlos-parade/?utm_source=x#top",
  site: "Example News",
  ourPage: "/hometown-days/",
  evidence: "Mentions San Carlos Life's parade guide without a link.",
  contact: { email: "editor@example-news.com" },
  draftSubject: "Thanks for mentioning San Carlos Life",
  draftBody: "Hi, thanks for mentioning our Hometown Days guide…",
};

describe("link opportunities", () => {
  it("accepts a well-formed opportunity", () => {
    const o = opportunityInput.parse(base);
    expect(o.kind).toBe("unlinked-mention");
  });

  it("knows the six kinds the job looks for", () => {
    expect(OPPORTUNITY_KINDS).toEqual(["unlinked-mention", "broken-link", "listing", "featured-business", "press-request", "resource-page"]);
  });

  it("refuses pages that aren't public https addresses", () => {
    for (const url of ["http://example.com/a", "https://localhost/a", "https://192.168.1.5/x", "javascript:alert(1)", "ftp://x.com/a"]) {
      expect(opportunityInput.safeParse({ ...base, url }).success, url).toBe(false);
    }
  });

  it("only points at our own pages", () => {
    expect(opportunityInput.safeParse({ ...base, ourPage: "https://elsewhere.com/" }).success).toBe(false);
    expect(opportunityInput.safeParse({ ...base, ourPage: "/hometown-days/" }).success).toBe(true);
  });

  it("treats the same page found twice as one opportunity", () => {
    const a = linkKey("unlinked-mention", "https://www.example-news.com/2026/12/san-carlos-parade/?utm_source=x#top");
    const b = linkKey("unlinked-mention", "https://example-news.com/2026/12/san-carlos-parade");
    expect(a).toBe(b);
    expect(linkKey("broken-link", "https://example-news.com/2026/12/san-carlos-parade")).not.toBe(a);
  });

  it("keeps real query strings apart", () => {
    expect(linkKey("listing", "https://dir.example.com/biz?id=1")).not.toBe(linkKey("listing", "https://dir.example.com/biz?id=2"));
  });

  it("needs a drafted message for kinds that are sent to someone", () => {
    expect(opportunityInput.safeParse({ ...base, draftBody: "" }).success).toBe(false);
    expect(opportunityInput.safeParse({ ...base, draftBody: undefined, draftSubject: undefined, kind: "listing" }).success).toBe(true);
  });
});
