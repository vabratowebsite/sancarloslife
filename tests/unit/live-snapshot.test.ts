import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { LIVE_SLUGS, liveSlugForPath } from "@/lib/live/snapshot-index";
import { sanitizeSnapshot } from "@/lib/sanitize";

describe("liveSlugForPath", () => {
  it("maps public paths to snapshot slugs", () => {
    expect(liveSlugForPath("/")).toBe("home");
    expect(liveSlugForPath("/about-san-carlos/")).toBe("about-san-carlos");
    expect(liveSlugForPath("/restaurants-and-services/all-restaurants/")).toBe("restaurants-and-services__all-restaurants");
  });

  it("leaves other pages to the rest of the site", () => {
    expect(liveSlugForPath("/events/")).toBeNull();
    expect(liveSlugForPath("/restaurant/pho-vinh/")).toBeNull();
    expect(liveSlugForPath("/live/home/")).toBeNull();
  });
});

describe("snapshot files", () => {
  const dir = path.join(process.cwd(), "src/content/live/pages");
  it.each(LIVE_SLUGS)("%s has its stylesheets and no copied MLS listings", (slug) => {
    const page = JSON.parse(readFileSync(path.join(dir, `${slug}.json`), "utf8")) as { css: string[]; html: string };
    expect(page.css.length).toBeGreaterThan(0);
    // Copied stylesheets, plus our own stand-in for The Grid and Cool Timeline Pro (their CSS isn't ours to publish).
    for (const href of page.css) expect(href).toMatch(/^\/live\/(?:css\/[\w.-]+|plugin-look)\.css$/);
    expect(page.css.some((href) => /the-grid|cool-timeline|ctl[_-]common|ctl-compact/i.test(href))).toBe(false);
    if (/class="[^"]*\b(?:tg-grid-wrapper|cool-timeline-wrapper)\b/.test(page.html)) expect(page.css).toContain("/live/plugin-look.css");
    // iHomefinder's listing markup (live MLS data) is replaced by slots.
    expect(page.html).not.toMatch(/class="[^"]*ihf-(?:results|gallery|listing)/);
    expect(page.html).not.toMatch(/<script/i);
  });
});

describe("sanitizeSnapshot", () => {
  it("keeps Divi markup, classes, inline styles and data attributes", () => {
    const html = '<div class="et_pb_section_1 et_pb_section" style="padding-top:10px" data-scl-href="/x/"><h1>Hi</h1></div>';
    expect(sanitizeSnapshot(html)).toBe(html);
  });

  it("removes scripts, event handlers and javascript: links", () => {
    const out = sanitizeSnapshot('<div onclick="steal()"><script>alert(1)</script><a href="javascript:alert(1)">x</a></div>');
    expect(out).not.toMatch(/onclick|<script|javascript:/i);
  });

  it("keeps empty boolean attributes the pages rely on", () => {
    expect(sanitizeSnapshot('<div hidden="" id="more-1">full text</div>')).toContain('hidden=""');
  });

  it("only keeps frames from known video and map hosts", () => {
    expect(sanitizeSnapshot('<iframe src="https://evil.example/x"></iframe>')).not.toContain("evil.example");
    expect(sanitizeSnapshot('<iframe src="https://www.youtube.com/embed/abc"></iframe>')).toContain("youtube.com/embed/abc");
  });
});
