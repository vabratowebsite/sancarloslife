/** The new site's form handlers a live form can go to (src/app/(site)/_actions/forms.ts). */
export type LiveFormHandler = "guide" | "photo" | "contact" | "subscribe";

const val = (f: HTMLFormElement, name: string) => {
  const el = f.elements.namedItem(name);
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el.value.trim() : "";
};
const checked = (f: HTMLFormElement, name: string) => {
  const el = f.elements.namedItem(name);
  return el instanceof HTMLInputElement && el.checked;
};
const file = (f: HTMLFormElement, name: string) => {
  const el = f.elements.namedItem(name);
  return el instanceof HTMLInputElement ? el.files?.[0] : undefined;
};
const fullName = (f: HTMLFormElement) => [val(f, "input_1.3"), val(f, "input_1.6")].filter(Boolean).join(" ");

/**
 * What each live form sends to the new site's handlers. The field names are the live forms' own
 * (Gravity Forms input_N, MailOptin mo-*); the result uses the names of src/lib/forms/schemas.ts.
 */
export function mapLiveForm(kind: string, f: HTMLFormElement): { handler: LiveFormHandler; data: Record<string, string | File | undefined> } | null {
  switch (kind) {
    case "guide-buyer":
    case "guide-seller": {
      const buyer = kind === "guide-buyer";
      const box = buyer ? "input_11" : "input_10";
      const delivery = checked(f, `${box}.3`) || (checked(f, `${box}.1`) && checked(f, `${box}.2`)) ? "both" : checked(f, `${box}.2`) ? "print" : "pdf";
      const address = ["input_4.1", "input_4.2", "input_4.3", "input_4.4", "input_4.5", "input_4.6"].map((n) => val(f, n)).filter(Boolean).join(", ");
      return {
        handler: "guide",
        data: {
          name: fullName(f),
          email: val(f, "input_5"),
          phone: val(f, "input_3"),
          guide: buyer ? "buyer" : "seller",
          delivery,
          address: delivery === "pdf" ? "" : address,
          message: val(f, buyer ? "input_6" : "input_9"),
          website: val(f, buyer ? "input_12" : "input_11"),
        },
      };
    }
    case "photo": {
      const handles = [val(f, "input_7") && `Instagram: ${val(f, "input_7")}`, val(f, "input_8") && `Facebook: ${val(f, "input_8")}`].filter(Boolean).join(" · ");
      return {
        handler: "photo",
        data: {
          name: val(f, "input_3"),
          email: val(f, "input_1"),
          caption: `Photo from ${val(f, "input_3") || "a reader"}`,
          location: handles,
          consent: checked(f, "input_5.1") ? "on" : "",
          photo: file(f, "input_4"),
          website: val(f, "input_9"),
        },
      };
    }
    case "history":
      return {
        handler: "contact",
        data: {
          name: fullName(f),
          email: val(f, "input_4"),
          topic: "general",
          message: [
            `History milestone: ${val(f, "input_6")}`,
            val(f, "input_7") && `Source: ${val(f, "input_7")}`,
            val(f, "input_5"),
            file(f, "input_8") ? "(They chose a photo too; reply to this email to ask for it.)" : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
          website: val(f, "input_9"),
        },
      };
    case "contact":
      return {
        handler: "contact",
        data: { name: fullName(f), email: val(f, "input_3"), phone: val(f, "input_4"), topic: "real-estate", message: val(f, "input_5"), website: val(f, "input_6") },
      };
    case "story":
      return {
        handler: "contact",
        data: {
          name: fullName(f),
          email: val(f, "input_4"),
          topic: "general",
          message: [val(f, "input_3") && `Centennial story, date: ${val(f, "input_3")}`, val(f, "input_5")].filter(Boolean).join("\n\n"),
        },
      };
    case "subscribe":
      return {
        handler: "subscribe",
        data: { firstName: val(f, "mo-name"), email: val(f, "mo-email"), list: "newsletter", website: val(f, "mo-hp-email") || val(f, "mo-hp-website") },
      };
    default:
      return null;
  }
}
