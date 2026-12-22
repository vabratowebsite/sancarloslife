import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { RichText as LexicalRichText, type JSXConvertersFunction } from "@payloadcms/richtext-lexical/react";

import { markHtml, markRichText } from "@/lib/docEdits/render";
import { toPhotoPaths } from "@/lib/photos/paths";
import { sanitize } from "@/lib/sanitize";

const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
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
      return <div dangerouslySetInnerHTML={{ __html: node.$hk ? markHtml(html, node.$hk) : html }} />;
    },
  },
});

/**
 * Renders a Payload rich-text field with the site's prose styles. `editPath` (the field's
 * path in its document, e.g. "body" or "sections.2.body") makes it editable on the page
 * for staff in edit mode.
 */
export function RichText({ data, className = "", editPath }: { data: unknown; className?: string; editPath?: string }) {
  if (!data || typeof data !== "object") return null;
  // Content made in the Operations Desk keeps the desk's look (desk-content.css).
  const desk = JSON.stringify(data).includes("scl-");
  return (
    <LexicalRichText
      data={(editPath ? markRichText(data, editPath) : data) as SerializedEditorState}
      converters={converters}
      className={`prose ${desk ? "scl-desk" : ""} ${className}`}
    />
  );
}
