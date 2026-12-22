import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { RichText as LexicalRichText, type JSXConvertersFunction } from "@payloadcms/richtext-lexical/react";

import { type GuidePart, restoreDesk } from "@/lib/desk/restore";
import { markHtml, markRichText } from "@/lib/docEdits/render";
import { toPhotoPaths } from "@/lib/photos/paths";
import { sanitize } from "@/lib/sanitize";

/** True for content made in the Operations Desk (it carries the desk's scl-* classes). */
export const isDeskMade = (data: unknown) => JSON.stringify(data ?? "").includes("scl-");

const converters = (part: GuidePart): JSXConvertersFunction => ({ defaultConverters }) => ({
  ...defaultConverters,
  // In on-page edit mode each text run carries its key (see markRichText).
  text: (args) => {
    const def = defaultConverters.text;
    const out = typeof def === "function" ? def(args) : def;
    const node = args.node as { text?: string; $ek?: string };
    if (!node.$ek) return out;
    return (
      <span data-edit-key={node.$ek} data-orig={(node.text ?? "").replace(/\s+/g, " ").trim()}>
        {out}
      </span>
    );
  },
  blocks: {
    // WordPress HTML carried over by the migration, always sanitized.
    rawHtml: ({ node }: { node: { fields: unknown; $hk?: string } }) => {
      const html = toPhotoPaths(sanitize(String((node.fields as { html?: string }).html ?? "")));
      return <div dangerouslySetInnerHTML={{ __html: restoreDesk(node.$hk ? markHtml(html, node.$hk) : html, { part }) }} />;
    },
  },
});

/**
 * Renders a Payload rich-text field with the site's prose styles. `editPath` (the field's
 * path in its document, e.g. "body" or "sections.2.body") makes it editable on the page
 * for staff in edit mode. `part`: the field is one section of an Operations
 * Desk guide, and which piece of it to draw.
 */
export function RichText({ data, className = "", editPath, part = false }: { data: unknown; className?: string; editPath?: string; part?: GuidePart }) {
  if (!data || typeof data !== "object") return null;
  // Content made in the Operations Desk keeps the desk's look (desk-content.css).
  const desk = isDeskMade(data);
  return (
    <LexicalRichText
      data={(editPath ? markRichText(data, editPath) : data) as SerializedEditorState}
      converters={converters(part)}
      className={`prose ${desk ? "scl-desk" : ""} ${className}`}
    />
  );
}
