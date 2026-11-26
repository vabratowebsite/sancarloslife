"""Reads a page's Divi stylesheet (et-cache "unified" CSS saved in data/divi-css/<slug>.css) and
returns the look of each module: fonts, sizes, colors, alignment, left borders and backgrounds,
mapped to the site's design tokens. Used by 95-divi-layouts.py; the CSS is data, never executed.

Fonts: Book Antiqua -> heading (Playfair Display), Bebas Neue / Oswald -> label (Oswald),
everything else -> sans (Lato). Colors snap to the nearest token family.
"""
import colorsys
import re

GCID = {
    "00616bee": "#666666", "7bd3d264": "#008080", "39f79205": "#1a93a3", "a4bc79a9": "#d7e9e9",
    "9e34f3a0": "#f7f7ef", "4e9ddfa3": "#f7f7ef", "7ead45bc": "#a5cfe3", "76bb4047": "#ffffff",
    "3a8627e5": "#30afc0", "45d45c1f": "#217a86", "52bc4490": "#e7f6fc", "48c6d303": "#00aeae",
    "85d64280": "#edfaf6", "fc67404b": "rgba(165,207,227,0.38)", "1a39571b": "#0b604f", "46c66f97": "#f7f7ef",
    "384b2ae5": "#f7f7ef", "1353bd34": "rgba(50,141,252,0.21)", "1a71b434": "#45b08c", "42c7d67c": "#ddffe7",
    "7dfa9a04": "#fcfcfc", "edc76cb8": "#282828", "d6c6cac6": "#0198c6",
    "link-col": "#217a86", "primary-": "#66b2b2", "heading-": "#666666", "body-col": "#666666",
}

TARGET = re.compile(r"^\.et_pb_(text|blurb|heading|number_counter|button|toggle|accordion|column|row|section|cta|testimonial|blog|image|divider)_(\d+)(?:\.et_pb_[a-z_]+)*(?:\s+(.*))?$")


def _rgb(v):
    v = v.strip().lower().replace("!important", "").strip()
    m = re.match(r"var\(--gcid-([a-z0-9]{8})", v.replace("-color", "-col"))
    if m:
        v = GCID.get(m.group(1), "")
    if v in ("white",):
        return (255, 255, 255, 1)
    if v in ("black",):
        return (0, 0, 0, 1)
    m = re.match(r"#([0-9a-f]{3,8})$", v)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
    m = re.match(r"rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)", v)
    if m:
        return (float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4) or 1))
    return None


# The WordPress site's palette (tokens --color-wp-* in globals.css). Colors snap to the nearest one.
PALETTE = {
    "white": (255, 255, 255), "wp-sand": (247, 247, 239), "wp-pale": (231, 246, 252), "wp-sky": (215, 233, 233),
    "wp-blue": (165, 207, 227), "wp-mint": (102, 178, 178), "wp-sea": (48, 175, 192), "wp-aqua": (0, 174, 174),
    "wp-cyan": (26, 147, 163), "wp-teal": (33, 122, 134), "wp-link": (0, 128, 128), "wp-ink": (51, 51, 51),
    "wp-gray": (102, 102, 102), "wp-black": (17, 17, 17),
    "wp-foam": (237, 250, 246), "wp-ice": (212, 231, 254), "wp-haze": (221, 237, 244), "wp-mintpale": (221, 255, 231),
    "wp-jade": (69, 176, 140), "wp-ocean": (1, 152, 198), "wp-charcoal": (40, 40, 40), "wp-snow": (252, 252, 252),
    "wp-forest": (11, 96, 79),
}
# Text colors that fail WCAG AA on white become the nearest one that passes.
DARKER = {"wp-mint": "wp-link", "wp-sea": "wp-link", "wp-aqua": "wp-link", "wp-cyan": "wp-link", "wp-blue": "wp-teal",
          "wp-sky": "wp-gray", "wp-pale": "wp-gray", "wp-sand": "wp-gray", "wp-jade": "wp-forest", "wp-ocean": "wp-teal",
          "wp-foam": "wp-gray", "wp-ice": "wp-gray", "wp-haze": "wp-gray", "wp-mintpale": "wp-gray"}


def _lum(rgb):
    c = [x / 255 for x in rgb]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def color_token(v, bg=False):
    """Nearest WordPress palette color for a text (or background) color; None when it can't be read."""
    rgb = _rgb(v)
    if not rgb or rgb[3] < 0.15:
        return None
    r, g, b, a = rgb
    if a < 1:  # blend over white
        r, g, b = (x * a + 255 * (1 - a) for x in (r, g, b))
    name = min(PALETTE, key=lambda k: sum((p - q) ** 2 for p, q in zip(PALETTE[k], (r, g, b))))
    if bg or name == "white":
        return name
    if 1.05 / (_lum(PALETTE[name]) + 0.05) < 4.5:
        name = DARKER.get(name, name)
    return name


def family(v):
    """Font token for a CSS font-family (DiviPage turns it into var(--font-<token>))."""
    v = v.lower()
    if "antiqua" in v or "playfair" in v or "georgia" in v or "baskerville" in v:
        return "heading"
    if "bebas" in v:
        return "label"
    if "oswald" in v:
        return "oswald-real"
    if "raleway" in v:
        return "raleway-real"
    return "sans"


def px(v):
    m = re.match(r"\s*([\d.]+)px", v)
    return round(float(m.group(1))) if m else None


def strip_media(css):
    """Returns (desktop_css, phone_css): rules outside @media, and rules in max-width:767px."""
    desk, phone, i = [], [], 0
    while True:
        j = css.find("@media", i)
        if j < 0:
            desk.append(css[i:])
            break
        desk.append(css[i:j])
        k = css.find("{", j)
        depth, p = 1, k + 1
        while depth and p < len(css):
            depth += {"{": 1, "}": -1}.get(css[p], 0)
            p += 1
        if "max-width:767px" in css[j:k].replace(" ", ""):
            phone.append(css[k + 1 : p - 1])
        i = p
    return "".join(desk), "".join(phone)


def part(rest):
    rest = (rest or "").strip()
    if ":" in rest or "a" == rest.split(" ")[-1] or rest.endswith(" a"):
        return None
    if rest in ("", ".et_pb_text_inner", ".et_pb_heading_container", ".et_pb_blurb_content"):
        return "m" if rest == "" else "b"
    m = re.search(r"\b(h[1-6])\b", rest)
    if m:
        return "t" if "module_header" in rest else m.group(1)
    if "module_header" in rest:
        return "t"
    if rest.endswith(" p") or rest == "p":
        return "p"
    if "blurb_description" in rest:
        return "b"
    return None


def rules(css):
    for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
        props = {}
        for decl in body.split(";"):
            if ":" in decl:
                k, v = decl.split(":", 1)
                props[k.strip().lower()] = v.strip()
        for s in sel.split(","):
            # Divi prefixes some rules with the layout scope (".et-l--post>.et_builder_inner_content
            # .et_pb_section.et_pb_section_7"); reduce those to the module's own class.
            s = re.sub(r"^\.et-l--post\s*>\s*\.et_builder_inner_content\s+", "", s.strip())
            s = re.sub(r"^\.et_pb_(section|row|column)\.(et_pb_\1_\d+)", r".\2", s)
            m = TARGET.match(s.strip())
            if m:
                p = part(m.group(3))
                if p:
                    yield f"et_pb_{m.group(1)}_{m.group(2)}", p, props


def looks(css):
    desk, phone = strip_media(css)
    out = {}
    for key, p, props in rules(desk):
        d = out.setdefault(key, {}).setdefault(p, {})
        for k, v in props.items():
            if k == "font-family":
                d["f"] = family(v)
            elif k == "font-size" and px(v):
                d["s"] = px(v)
            elif k == "font-weight":
                d["w"] = v.replace("!important", "")
            elif k == "color" and color_token(v):
                d["c"] = color_token(v)
            elif k == "line-height" and re.match(r"\s*[\d.]+(em|px)?\s*(!important)?\s*$", v):
                d["lh"] = v.replace("!important", "").strip()
            elif k == "text-transform":
                d["tt"] = v.replace("!important", "")
            elif k == "text-align" and v.replace("!important", "") in ("center", "right", "left"):
                d["ta"] = v.replace("!important", "")
            elif k == "letter-spacing" and px(v):
                d["ls"] = px(v)
            elif k in ("border-left-width",) and px(v):
                d["bl"] = 1
            elif k == "border-left-color" and color_token(v):
                d["blc"] = color_token(v)
            elif k in ("background-color",) and color_token(v, bg=True):
                d["bg"] = color_token(v, bg=True)
            elif k == "background" and v.strip().startswith(("#", "rgb", "var(")) and color_token(v.split()[0], bg=True):
                d["bg"] = color_token(v.split()[0], bg=True)
            elif k == "background-image" and "linear-gradient" in v and "bg" not in d:
                stop = re.search(r"(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|var\(--gcid-[a-z0-9-]+\))", v)
                if stop and color_token(stop.group(1), bg=True):
                    d["bg"] = color_token(stop.group(1), bg=True)
            elif k in ("padding-top", "padding-bottom", "padding-left", "padding-right") and p == "m" and px(v) is not None:
                d.setdefault("pad", {})[k[8]] = px(v)
            elif k == "margin-top" and p == "m" and re.match(r"\s*-\d", v):
                d["mt"] = -round(float(re.match(r"\s*-([\d.]+)", v).group(1)))
            elif k in ("width", "max-width") and p == "m" and px(v) and key.startswith("et_pb_image_"):
                d["wpx"] = px(v)
            elif k == "width" and p == "m" and key.startswith("et_pb_divider_") and re.match(r"\s*[\d.]+%", v):
                d["dw"] = float(re.match(r"\s*([\d.]+)%", v).group(1))
            elif k in ("height", "min-height") and p == "m" and px(v) and key.startswith("et_pb_row_"):
                d["minh"] = max(d.get("minh", 0), px(v))  # fixed-height rows (photo bands)
            elif k == "background-blend-mode" and p == "m" and v.replace("!important", "").strip() != "normal":
                d["blend"] = v.replace("!important", "").strip()
            elif k == "border-radius" and px(v):
                d["r"] = px(v)
            elif k == "box-shadow" and "none" not in v:
                d["sh"] = 1
    # Section shape masks (Divi "background mask"): an SVG drawn over the section's photo.
    for key, q, url in re.findall(r"\.(et_pb_section_\d+)\s*>\s*\.et_pb_background_mask\{background-image:url\((\"|')(data:image/svg\+xml;utf8,.*?)\2\)", desk):
        out.setdefault(key, {}).setdefault("m", {})["mask"] = url
    # Paragraph rules: their color becomes "pc" (the theme colors <p> itself); the rest joins "b".
    for parts in out.values():
        pp = parts.pop("p", None)
        if pp:
            b = parts.setdefault("b", {})
            for k, v in pp.items():
                if k == "c":
                    b["pc"] = v
                else:
                    b.setdefault(k, v)
    for key, p, props in rules(phone):
        if "font-size" in props and px(props["font-size"]) and key in out and p in out[key]:
            out[key][p]["ps"] = px(props["font-size"])
    # drop empty and default-only entries
    return {k: {p: d for p, d in v.items() if d} for k, v in out.items() if any(v.values())}
