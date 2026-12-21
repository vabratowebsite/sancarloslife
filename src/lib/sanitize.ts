import sanitizeHtml from "sanitize-html";

/** Hosts whose iframes may appear in posts (video and maps). */
const IFRAME_HOSTS = [
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
  "www.google.com",
  "maps.google.com",
  "calendar.google.com",
  "docs.google.com",
  "www.facebook.com",
  "www.instagram.com",
  "www.canva.com",
];

const options: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "sup", "sub", "small",
    "a", "ul", "ol", "li", "blockquote", "figure", "figcaption", "img", "picture", "source",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
    "div", "span", "iframe", "video", "audio", "code", "pre", "mark", "abbr", "cite", "dl", "dt", "dd", "time",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel", "id"],
    img: ["src", "srcset", "sizes", "alt", "title", "width", "height", "loading"],
    source: ["src", "srcset", "type", "media"],
    iframe: ["src", "title", "width", "height", "allow", "allowfullscreen", "loading", "frameborder"],
    video: ["src", "controls", "poster", "width", "height", "preload"],
    audio: ["src", "controls", "preload"],
    table: ["tabindex"],
    th: ["colspan", "rowspan", "scope"],
    time: ["datetime"],
    td: ["colspan", "rowspan"],
    "*": ["id", "class"],
  },
  allowedClasses: {
    // Only our own styling hooks survive; Divi/WordPress classes are dropped. scl-* and the
    // few plain words inside them are the Operations Desk's classes (desk-content.css).
    "*": [
      "align-center", "align-left", "align-right", "lead", "note", "wp-caption",
      "scl-*", "navy", "m", "num", "new", "newtag", "pos", "done", "now", "pro", "con", "k", "stat", "attribution",
      "oppose", "support", "mixed", "question", "suggestion", "row", "ph", "cat", "stage", "soft",
    ],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedIframeHostnames: IFRAME_HOSTS,
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const external = /^https?:\/\//.test(attribs.href ?? "") && !/^https?:\/\/(www\.)?sancarloslife\.com/.test(attribs.href ?? "");
      return {
        tagName,
        attribs: external ? { ...attribs, rel: "noopener noreferrer", target: "_blank" } : attribs,
      };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: attribs.loading ?? "lazy" } }),
    iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
    // Wide tables scroll sideways; tabindex lets keyboard users scroll them too.
    table: (tagName, attribs) => ({ tagName, attribs: { ...attribs, tabindex: "0" } }),
  },
};

/** Removes elements with nothing inside (page-builder leftovers), innermost first. */
function dropEmpty(html: string): string {
  let out = html;
  for (let i = 0; i < 8; i++) {
    const next = out.replace(/<(span|div|p|h[1-6]|strong|em|b|i|li|figure)(?:\s[^>]*)?>(?:\s|&nbsp;|\u00a0|<br\s*\/?>)*<\/\1>/gi, "");
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Sanitize editor or migrated HTML before rendering it. */
export function sanitize(html: string): string {
  return dropEmpty(sanitizeHtml(html, options));
}

/**
 * Migration-time cleanup of WordPress/Divi output: unwraps builder wrappers,
 * removes leftover shortcodes and inline styles, then sanitizes.
 */
export function cleanWordPressHtml(html: string): string {
  let out = html
    // Icon-font glyphs (Divi/Font Awesome use Unicode private-use characters).
    .replace(/[\uE000-\uF8FF]/g, "")
    .replace(/&#x(?:e|f)[0-9a-f]{3};/gi, "")
    // Leftover shortcodes like [et_pb_text] or [caption id="..."] (keep the caption text).
    .replace(/\[caption[^\]]*\]([\s\S]*?)\[\/caption\]/g, "$1")
    .replace(/\[\/?[a-z_][\w-]*(?:\s[^\]]*)?\]/gi, "")
    // Text alignment is the one inline style worth keeping, as a class.
    .replace(/style="[^"]*text-align:\s*center[^"]*"/gi, 'class="align-center"')
    .replace(/style="[^"]*text-align:\s*right[^"]*"/gi, 'class="align-right"');
  out = dropEmpty(
    sanitizeHtml(out, {
      ...options,
      nonTextTags: ["style", "script", "textarea", "option", "noscript"],
      // Widgets the new site rebuilds: iHomefinder listings, WP Google Maps,
      // Gravity Forms, Divi maps/forms/sliders and MailOptin popups.
      exclusiveFilter: (frame) =>
        /(^|\s)(ihf-|ihf_|wpgmza|gform_|et_pb_map|et_pb_contact_form|et_pb_signup|mo-optin|mailoptin|et_pb_slider)/.test(
          frame.attribs?.class ?? "",
        ) || /^(ihf|wpgmza|gform)/.test(frame.attribs?.id ?? ""),
      allowedClasses: undefined,
      allowedAttributes: { ...options.allowedAttributes, "*": ["id", "class"] },
    }),
  );
  // Class attributes were kept only so the filter above could see them; drop all but ours.
  out = sanitizeHtml(out, options);
  // Unwrap class-less divs and spans (builder wrappers); their content stays.
  out = out.replace(/<\/?div>/g, "").replace(/<span>([\s\S]*?)<\/span>/g, "$1");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * HTML of pages rebuilt from the WordPress layouts (src/content/divi). Same rules as
 * posts, plus what those layouts need to look like the live site: h1, details/summary
 * (FAQ blocks), and only two inline styles, text alignment and a plain color.
 */
const layoutOptions: sanitizeHtml.IOptions = {
  ...options,
  allowedTags: [...(options.allowedTags as string[]), "h1", "details", "summary"],
  allowedAttributes: { ...(options.allowedAttributes as Record<string, string[]>), "*": ["id", "class", "style"] },
  allowedStyles: {
    "*": {
      "text-align": [/^(left|right|center|justify)$/],
      color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i],
    },
  },
  allowedClasses: { "*": [...((options.allowedClasses as Record<string, string[]>)["*"] ?? []), "blue", "navy", "teal", "as-h1", "as-h2", "as-h3", "as-h4"] },
};

export function sanitizeLayout(html: string): string {
  return sanitizeHtml(html, layoutOptions);
}

/**
 * HTML of pages copied from the live WordPress site (src/content/live): the Divi markup is kept
 * whole (classes, inline styles, data attributes) so the live stylesheets apply, but scripts,
 * event handlers, unknown frames and javascript: links are still removed.
 */
// sanitize-html supports allowedEmptyAttributes, but its type definitions don't list it.
const snapshotOptions: sanitizeHtml.IOptions & { allowedEmptyAttributes: string[] } = {
  allowedTags: [
    ...(options.allowedTags as string[]),
    "h1", "header", "footer", "nav", "section", "article", "aside", "main", "details", "summary",
    "form", "input", "button", "label", "select", "option", "textarea", "fieldset", "legend",
    "svg", "path", "g", "circle", "rect", "line", "polyline", "polygon", "use", "defs", "symbol", "title",
  ],
  allowedAttributes: {
    ...(options.allowedAttributes as Record<string, string[]>),
    a: ["href", "title", "target", "rel", "id", "aria-*", "role", "data-*", "class", "style", "tabindex"],
    form: ["action", "method", "role", "class", "id", "aria-*", "data-*"],
    input: ["type", "name", "value", "placeholder", "id", "class", "required", "aria-*", "autocomplete", "title", "data-*", "checked"],
    button: ["type", "class", "id", "aria-*", "data-*", "title", "name", "value"],
    label: ["for", "class", "id"],
    select: ["name", "id", "class", "aria-*"],
    option: ["value", "selected"],
    textarea: ["name", "id", "class", "placeholder", "rows", "cols", "aria-*"],
    svg: ["viewbox", "viewBox", "width", "height", "fill", "xmlns", "class", "aria-hidden", "role", "focusable", "style"],
    path: ["d", "fill", "stroke", "stroke-width", "class", "fill-rule", "clip-rule"],
    g: ["fill", "stroke", "class", "transform"],
    circle: ["cx", "cy", "r", "fill", "stroke", "class"],
    rect: ["x", "y", "width", "height", "rx", "ry", "fill", "class"],
    line: ["x1", "y1", "x2", "y2", "stroke", "class"],
    polyline: ["points", "fill", "stroke", "class"],
    polygon: ["points", "fill", "stroke", "class"],
    use: ["href", "xlink:href"],
    "*": ["id", "class", "style", "role", "aria-*", "data-*", "tabindex", "title", "hidden", "lang", "dir"],
  },
  allowedClasses: undefined,
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedIframeHostnames: IFRAME_HOSTS,
  allowProtocolRelative: false,
  allowedEmptyAttributes: ["alt", "hidden", "allowfullscreen", "required", "checked", "selected", "open", "value"],
  parser: { lowerCaseAttributeNames: false },
};

export function sanitizeSnapshot(html: string): string {
  return sanitizeHtml(html, snapshotOptions);
}
