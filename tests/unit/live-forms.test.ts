// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { mapLiveForm } from "@/components/live/liveFormMap";
import { contactSchema, guideRequestSchema, subscribeSchema } from "@/lib/forms/schemas";

/** The live form of a kind, from its snapshot page, in a document of its own. */
function liveForm(slug: string, kind: string) {
  const page = JSON.parse(readFileSync(path.join(process.cwd(), "src/content/live/pages", `${slug}.json`), "utf8")) as { html: string };
  document.body.innerHTML = page.html;
  const form = document.querySelector<HTMLFormElement>(`form[data-scl-form="${kind}"]`);
  if (!form) throw new Error(`no ${kind} form on ${slug}`);
  return form;
}
function fill(form: HTMLFormElement, values: Record<string, string | boolean>) {
  for (const [name, v] of Object.entries(values)) {
    const el = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
    if (typeof v === "boolean") (el as HTMLInputElement).checked = v;
    else el.value = v;
  }
}

describe("live forms map to the new site's form handlers", () => {
  it("buyer's guide: name, email, phone and a printed copy's address", () => {
    const form = liveForm("buyers-and-sellers-guides", "guide-buyer");
    fill(form, { "input_1.3": "Ana", "input_1.6": "Lee", input_5: "ana@example.com", input_3: "650 555 0100", "input_4.1": "1 Elm St", "input_4.3": "San Carlos", "input_11.2": true });
    const m = mapLiveForm("guide-buyer", form)!;
    expect(m.handler).toBe("guide");
    const parsed = guideRequestSchema.parse(m.data);
    expect(parsed).toMatchObject({ name: "Ana Lee", email: "ana@example.com", guide: "buyer", delivery: "print" });
    expect(parsed.address).toContain("1 Elm St");
  });

  it("realtor contact form: message to Viv & Mark", () => {
    const form = liveForm("one-of-the-best-realtor-teams-in-san-carlos-ca", "contact");
    fill(form, { "input_1.3": "Ana", "input_1.6": "Lee", input_3: "ana@example.com", input_5: "We'd like to talk about selling in Cordes." });
    const m = mapLiveForm("contact", form)!;
    expect(m.handler).toBe("contact");
    expect(contactSchema.parse(m.data)).toMatchObject({ name: "Ana Lee", topic: "real-estate" });
  });

  it("history milestone becomes a message with its title and source", () => {
    const form = liveForm("history-of-san-carlos", "history");
    fill(form, { "input_1.3": "Ana", input_4: "ana@example.com", input_6: "First library opens", input_7: "https://example.org", input_5: "In 1925 the first library opened." });
    const parsed = contactSchema.parse(mapLiveForm("history", form)!.data);
    expect(parsed.message).toContain("First library opens");
    expect(parsed.message).toContain("https://example.org");
  });

  it("newsletter sign-up on the home page", () => {
    const form = liveForm("home", "subscribe");
    fill(form, { "mo-name": "Ana", "mo-email": "ana@example.com" });
    const m = mapLiveForm("subscribe", form)!;
    expect(subscribeSchema.parse(m.data)).toMatchObject({ email: "ana@example.com", firstName: "Ana", list: "newsletter" });
  });

  it("the honeypot field a bot fills is passed on as 'website'", () => {
    const form = liveForm("one-of-the-best-realtor-teams-in-san-carlos-ca", "contact");
    fill(form, { input_6: "spam" });
    expect(mapLiveForm("contact", form)!.data.website).toBe("spam");
  });
});
