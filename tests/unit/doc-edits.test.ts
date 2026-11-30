import { describe, expect, it } from "vitest";

import { applyDocEdits } from "@/lib/docEdits/apply";

const noMedia = async () => null;

const doc = () => ({
  title: "Holly Street overcrossing",
  summary: "A new bridge.",
  sections: [{ heading: "Why", body: null }],
  story: "First paragraph.\n\nSecond   paragraph.\n\nThird.",
  body: {
    root: {
      type: "root",
      children: [
        { type: "paragraph", children: [{ type: "text", text: "Hello " }, { type: "text", text: "world", format: 1 }] },
        {
          type: "block",
          fields: {
            blockType: "rawHtml",
            html: '<div class="scl-wrap"><h2>What\'s new</h2><p>Kimley-Horn began work.</p><script>x()</script><p>Kimley-Horn began work.</p><img src="/a.jpg" alt=""></div>',
          },
        },
      ],
    },
  },
  cover: 4,
});

describe("applyDocEdits", () => {
  it("changes plain text fields and nested ones, and reports which top-level fields changed", async () => {
    const r = await applyDocEdits(doc(), { texts: { "f:title": { from: "Holly Street overcrossing", to: "Holly Street bridge" }, "f:sections.0.heading": { from: "Why", to: "Why it matters" } }, images: {} }, noMedia);
    expect(r.data.title).toBe("Holly Street bridge");
    expect((r.data.sections as { heading: string }[])[0].heading).toBe("Why it matters");
    expect([...r.touched].sort()).toEqual(["sections", "title"]);
    expect(r.skipped).toEqual([]);
  });

  it("skips an edit whose words changed since the editor opened the page", async () => {
    const r = await applyDocEdits(doc(), { texts: { "f:title": { from: "Old title", to: "New" } }, images: {} }, noMedia);
    expect(r.changed).toEqual([]);
    expect(r.skipped).toEqual(["f:title"]);
    expect(r.data.title).toBe("Holly Street overcrossing");
  });

  it("changes one paragraph of a text field and keeps the others", async () => {
    const r = await applyDocEdits(doc(), { texts: { "f:story~p1": { from: "Second paragraph.", to: "The second one." } }, images: {} }, noMedia);
    expect(r.data.story).toBe("First paragraph.\n\nThe second one.\n\nThird.");
  });

  it("changes a rich text run and keeps its spacing and formatting", async () => {
    const r = await applyDocEdits(doc(), { texts: { "l:body.root.children.0.children.0": { from: "Hello", to: "Hi there" } }, images: {} }, noMedia);
    const p = (r.data.body as { root: { children: { children: { text: string; format?: number }[] }[] } }).root.children[0];
    expect(p.children[0].text).toBe("Hi there ");
    expect(p.children[1]).toEqual({ type: "text", text: "world", format: 1 });
  });

  it("changes the right repeated words inside an HTML block, counted as the visitor sees them", async () => {
    // Visible text nodes: 0 "What's new", 1 first "Kimley-Horn…", 2 second "Kimley-Horn…" (the script is skipped).
    const r = await applyDocEdits(doc(), { texts: { "h:body.root.children.1.n2": { from: "Kimley-Horn began work.", to: "Work started in July." } }, images: {} }, noMedia);
    const html = (r.data.body as { root: { children: { fields?: { html: string } }[] } }).root.children[1].fields!.html;
    expect(html).toContain("<p>Kimley-Horn began work.</p><script>x()</script><p>Work started in July.</p>");
    expect(html).toContain('class="scl-wrap"');
  });

  it("swaps a photo in an HTML block and the cover by media file", async () => {
    const mediaId = async (src: string) => (src === "/api/media/file/new.jpg" ? 77 : null);
    const r = await applyDocEdits(
      doc(),
      {
        texts: {},
        images: {
          "h:body.root.children.1.i0": { src: "/api/media/file/new.jpg", alt: "The new crossing", width: 1200, height: 800, orig: "/a.jpg" },
          "m:cover": { src: "/api/media/file/new.jpg", alt: "" },
        },
      },
      mediaId,
    );
    expect(r.data.cover).toBe(77);
    const html = (r.data.body as { root: { children: { fields?: { html: string } }[] } }).root.children[1].fields!.html;
    expect(html).toContain('src="/api/media/file/new.jpg"');
    expect(html).toContain('alt="The new crossing"');
  });

  it("never changes the original document object", async () => {
    const d = doc();
    await applyDocEdits(d, { texts: { "f:title": { from: "Holly Street overcrossing", to: "X" } }, images: {} }, noMedia);
    expect(d.title).toBe("Holly Street overcrossing");
  });
});
