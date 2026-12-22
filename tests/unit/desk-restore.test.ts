import { describe, expect, it } from "vitest";

import { restoreDesk } from "@/lib/desk/restore";

const sec = (label: string, inner: string, wrap = "scl-wrap") => `<div><div class="${wrap}"><p class="scl-label">${label}</p>${inner}</div></div>`;

describe("restoreDesk: city project pages", () => {
  const html = restoreDesk(
    [
      `<div><div class="scl-wrap"><p class="scl-label">STREETS AND <span class="navy">SAFETY</span></p><p class="scl-answer">Answer</p><ol class="scl-track"><li class="now">In design</li></ol></div></div>`,
      sec('AT A <span class="navy">GLANCE</span>', `<h2>What</h2><div><h3>Key facts</h3><p><strong>Contact: </strong>City Hall <a href="/x/">page</a></p><p><strong>Cost: </strong>$5M</p></div>`, "scl-wrap scl-grid2"),
      sec('THE THREE <span class="navy">QUESTIONS</span>', `<div class="scl-q3"><div><p class="num">Question 1</p><h2>Q</h2></div></div>`),
      sec('WHO IS <span class="navy">AFFECTED</span>', `<table class="scl-table"><tbody><tr><td>a</td></tr></tbody></table>`),
      sec('FREQUENTLY ASKED <span class="navy">QUESTIONS</span>', `<h2>Common questions</h2><div><h3>When?</h3><p>Soon.</p></div>`),
      `<div class="scl-wrap"><div><p class="k">From the publishers</p><h3>Own a home?</h3><p>Ask.</p><a class="scl-btn" href="/a/">Go</a></div></div>`,
      `<div class="scl-wrap"></div>`,
    ].join("\n"),
  );
  it("puts the answer, stage bar and chips back in the navy band", () => {
    expect(html).toMatch(/<section class="scl-hero scl-hero-rest">/);
  });
  it("gives each section its band back", () => {
    expect(html).toMatch(/<section class="scl-sec scl-band-cream"><div class="scl-wrap"><p class="scl-label">THE THREE/);
    expect(html).toMatch(/<section class="scl-sec scl-band-mint"><div class="scl-wrap"><p class="scl-label">WHO IS/);
  });
  it("turns key facts back into a fact box with rows", () => {
    expect(html).toContain('<aside class="scl-infobox"><h3>Key facts</h3><div class="row"><strong>Contact</strong><div>City Hall <a href="/x/">page</a></div></div>');
  });
  it("turns questions back into fold-outs", () => {
    expect(html).toContain("<details><summary>When?</summary><p>Soon.</p></details>");
    expect(html).toContain("scl-faq");
  });
  it("restores the offer box and drops empty leftovers", () => {
    expect(html).toContain('<aside class="scl-cta soft"');
    expect(html).not.toContain('<div class="scl-wrap"></div>');
  });
});

describe("restoreDesk: articles", () => {
  it("restores the column, checklist, fact box and FAQ", () => {
    const html = restoreDesk(
      `<div><p>Intro <span class="scl-ev">Record</span></p><div><h3>Steps</h3><ol><li>One</li></ol></div><div><h3>Facts</h3><p><strong>Size: </strong>800</p></div>` +
        `<div><p class="scl-label">FREQUENTLY ASKED <span class="navy">QUESTIONS</span></p><div><h3>Why?</h3><p>Because.</p></div></div></div>`,
    );
    expect(html).toMatch(/^<div class="scl-post-body">/);
    expect(html).toContain('<aside class="scl-bulletbox"><h3>Steps</h3>');
    expect(html).toContain('<aside class="scl-infobox"><h3>Facts</h3><div class="row"><strong>Size</strong><div>800</div></div>');
    expect(html).toContain('<section class="scl-faq">');
    expect(html).toContain("<summary>Why?</summary>");
  });
  it("wraps a loose heading and list of a guide section, and drops the import's leftovers", () => {
    const html = restoreDesk(
      `<p>Text <sup class="scl-fn">[1]</sup></p><h3>Before you offer</h3><ul><li>One</li></ul><p class="k">From the publishers</p><h3>Buying?</h3><p>Talk.</p><p class="scl-label">SOURCES AND <span class="navy">NOTES</span></p><p class="scl-method">Numbered markers.</p>`,
      { part: "rest" },
    );
    expect(html).toContain('<aside class="scl-bulletbox"><h3>Before you offer</h3><ul>');
    expect(html).not.toContain("SOURCES");
    expect(html).not.toContain("Buying?");
  });
  it("splits a guide's opening (intro and key numbers) from its first section", () => {
    const html = `<div class="scl-lead"><p>Intro</p><div class="scl-statbox"></div></div><p>Body</p>`;
    expect(restoreDesk(html, { part: "lead" })).toBe('<div class="scl-lead"><p>Intro</p><div class="scl-statbox"></div></div>');
    expect(restoreDesk(html, { part: "rest" })).toBe("<p>Body</p>");
  });
  it("keeps the editor's word markers, with questions as plain text so they can be edited", () => {
    const html = restoreDesk(`<div><p>x</p><div><p class="scl-label"><span data-edit-key="h:b.n0">FREQUENTLY ASKED</span></p><div><h3><span data-edit-key="h:b.n1">Why?</span></h3><p>B</p></div></div></div>`);
    expect(html).toContain('<h3><span data-edit-key="h:b.n1">Why?</span></h3>');
  });
  it("leaves other content alone", () => {
    expect(restoreDesk("<p>Plain</p>")).toBe("<p>Plain</p>");
  });
});
