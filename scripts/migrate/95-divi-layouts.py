#!/usr/bin/env python3
"""Turns the WordPress (Divi) pages in data/pages.json into layout files the site renders
section by section (src/content/divi/<slug>.json), so these pages keep the live site's exact
sections, order, headings, text and photos.

    python3 scripts/migrate/95-divi-layouts.py [slug ...]

The WordPress HTML is data: only known Divi modules are kept, scripts/styles/forms are
dropped, and module HTML is sanitized again when the page renders (sanitizeHtml).
Photos point at the WordPress originals; the renderer swaps in the media library copy.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import divi_styles  # noqa: E402
from bs4 import BeautifulSoup, Comment, Tag

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "scripts/migrate/data"
OUT = ROOT / "src/content/divi"

PAGES = ("about-san-carlos history-of-san-carlos restaurants-and-services attractions parks-of-san-carlos "
         "events-and-activities hometown-days san-carlos-centennial-2025-celebrating-100-years "
         "alder-manor beverly-terrace clearfield-park cordes el-sereno howard-park").split()
# Menu pages converted from the live page's HTML (data/divi-live/<slug>.full.html, saved with curl) instead of
# the REST API, so module numbers already match the live stylesheet. Hidden modules and background photos for
# these come from data/divi-harvest.json (read from the live page in a browser at 1366 and 390 px).
LIVE_PAGES = ("home the-neighborhood san-carlos-life-blog san-carlos-ca-real-estate-and-homes-for-sale "
              "homes-for-sale-in-san-carlos-ca open-houses-in-san-carlos-ca san-carlos-ca-real-estate-market-trends sell-my-house "
              "buyers-and-sellers-guides how-much-house-can-i-afford-mortgage-calculator gallery videos-of-san-carlos-ca "
              "one-of-the-best-realtor-teams-in-san-carlos-ca").split() + PAGES

def cls(el):
    return el.get("class", []) if isinstance(el, Tag) else []

def has(el, c):
    return c in cls(el)

def text(el):
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)) if el else ""

def clean_url(u):
    return (u or "").strip()

def img_src(img):
    if not img:
        return ""
    for a in ("data-src", "data-lazy-src", "src"):
        v = img.get(a)
        if v and not v.startswith("data:"):
            return re.sub(r"-\d+x\d+(?=\.\w+$)", "", v)  # full-size original, not a WP thumbnail
    return ""

def inner_html(el):
    if not el:
        return ""
    for bad in el.find_all(["script", "style", "form", "noscript", "input", "button"]):
        bad.decompose()
    for c in el.find_all(string=lambda t: isinstance(t, Comment)):
        c.extract()
    for ihf in el.find_all(attrs={"data-ihf-client-id": True}):
        ihf.decompose()
    return "".join(str(c) for c in el.contents).strip()

def youtube_id(src):
    m = re.search(r"(?:embed/|v=|youtu\.be/)([\w-]{11})", src or "")
    return m.group(1) if m else ""

HIDDEN = {}  # slug -> {"desktop": [keys], "phone": [keys]} read from the live site (data/divi-hidden.json)
CUR = {"hidden": {}, "bg": {}}
BG = {}  # background photos set by the live site's stylesheets (data/divi-bg.json)

def bg_of(el):
    f = CUR["bg"].get(live_key(el))
    return f"https://sancarloslife.com/wp-content/uploads/{f}" if f else ""

def veil_of(el):
    """The gradient laid over a background photo on the live page, as {c: black|white|sand, a: alpha}; None
    when the photo shows as is. Only known for pages read from the live HTML (CUR["grad"])."""
    g = (CUR.get("grad") or {}).get(live_key(el))
    if not g:
        return None
    m = re.search(r"rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)", g)
    if not m:
        return None
    r, gg, b, a = float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4) or 1)
    c = "black" if r + gg + b < 200 else ("sand" if b < r - 4 else "white")
    return {"c": c, "a": round(a, 2)}

def metric(el):
    """Live layout metrics read at 1366px (data/divi-metrics.json): x, w, h, p [t r b l], mw, bs, bp."""
    return (CUR.get("metrics") or {}).get(live_key(el))

def key(el):
    return next((k for k in cls(el) if re.fullmatch(r"et_pb_[a-z_]+_\d+(_tb_body)?", k) and not k.startswith("et_pb_column_inner_") or re.fullmatch(r"et_pb_column_\d+", k)), "")

def live_key(el):
    """The element's class as the live page numbers it. The REST API numbers modules across every
    page it renders in one response, so indexes are shifted to start where the live page starts."""
    k = key(el)
    m = re.fullmatch(r"et_pb_([a-z_]+?)_(\d+)", k)
    if not m:
        return k
    t, n = m.group(1), int(m.group(2))
    return f"et_pb_{t}_{n - CUR['restbase'].get(t, 0) + CUR['livebase'].get(t, 0)}"

def bases(html):
    out = {}
    for t, n in re.findall(r"(?<=[\"\s])et_pb_([a-z_]+?)_(\d+)(?=[\"\s])", html):
        out[t] = min(out.get(t, 10**9), int(n))
    return out

def hidden(el):
    out = [d for d in ("phone", "tablet", "desktop") if f"et_pb_hidden_{d}" in cls(el)]
    if has(el, "popup"):
        return out  # a Divi popup: shown when its link is followed (see "popup" in convert)
    k = live_key(el)
    if k in CUR.get("dupkeys", ()):
        return out  # two elements share this class (a popup reuses section_0): the harvest can't tell them apart
    for dev, keys in CUR["hidden"].items():
        if k and k in keys and dev not in out:
            out.append(dev)
    return out

def grid_cards(html):
    """The Grid plugin listings (restaurants, shops) become plain cards: photo, name, tags, link."""
    soup = BeautifulSoup(html, "html.parser")
    cards = []
    for a in soup.find_all("article", class_="tg-item"):
        img = a.find("img")
        bgimg = a.find(class_="tg-item-image", style=True)
        src = img_src(img) if img else ""
        if not src and bgimg:
            m = re.search(r"url\(([^)]+)\)", bgimg["style"])
            src = m.group(1).strip("'\"") if m else ""
        link = a.find("a", href=True, class_="tg-element-absolute")
        name = a.find(class_="tg-item-meta-data") or a.find(class_="tg-item-title")
        excerpt = a.find(class_="tg-item-excerpt")
        groups = [[t.get_text(" ", strip=True) for t in h.find_all(class_="tg-item-term")] for h in a.find_all(class_="tg-cats-holder")]
        title = name.get_text(" ", strip=True) if name else ""
        cards.append({"title": title, "href": link.get("href", "") if link else "",
                      "img": src, "alt": (img.get("alt", "") if img else "") or title,
                      "tags": [g for g in groups if g], "more": bool(a.find(class_="tg-element-4")),
                      "html": inner_html(excerpt) if excerpt else ""})
    return cards

def timeline(html):
    """Cool Timeline stories (history page) become entries: year, title, photo, text."""
    soup = BeautifulSoup(html, "html.parser")
    head = soup.find(class_="timeline-main-title")
    stories = []
    for st in soup.find_all(class_="ctl-story"):
        title = st.find(class_="ctl-title")
        img = st.find("img")
        desc = st.find(class_="ctl-description")
        stories.append({"year": text(st.find(class_="story-date") or st.find(class_="ctl-label-big")), "when": text(st.find(class_="ctl-label-small")), "title": title.get_text(" ", strip=True) if title else "",
                        "img": img_src(img) if img else "", "alt": img.get("alt", "") if img else "",
                        "html": inner_html(desc) if desc else "", "side": "left" if "ctl-story-left" in cls(st) else "right"})
    out = {"t": "timeline", "title": head.get_text(" ", strip=True) if head else "", "items": stories}
    if soup.find(class_="ctl-horizontal"):
        out["horizontal"] = True
    return out

HOODS = {"alder-manor": "alder-manor", "beverley-terrace": "beverly-terrace", "beverly-terrace": "beverly-terrace",
         "clearfield-park": "clearfield-park", "cordes": "cordes", "el-sereno": "el-sereno", "howard-park": "howard-park"}

def special(m):
    """Modules whose live content comes from a plugin (iHomefinder, MailOptin, a YouTube gallery, a contact
    form, a hand-written FAQ). They become slots our own components fill: IDX widgets, forms, videos."""
    h = str(m)
    low = h.lower()
    slug = CUR["slug"]
    f = m.find("iframe")
    src = (f.get("src") or f.get("data-src") or "") if f else ""
    hood = re.search(r"iframe-map-([a-z-]+)", src)
    if hood:
        CUR["hood"] = HOODS.get(hood.group(1), hood.group(1))
        return {"t": "skip"}  # the neighborhood map frame; its listings follow
    if "scl-faq" in h or (m.find("details") and m.find("summary")):
        box = m.find(class_="scl-faq") or m
        label = box.find(class_="scl-label")
        items = [{"q": text(d.find("summary")), "html": inner_html(BeautifulSoup("".join(str(c) for c in d.contents if getattr(c, "name", None) != "summary"), "html.parser"))}
                 for d in box.find_all("details")]
        return {"t": "faq", "label": inner_html(label) if label else "", "items": items}
    if "ihf-map-canvas" in h:
        return {"t": "idx", "w": "map"}
    if "ihf-gallery-slider" in h or "ihf-grid-result" in h or "ihf-slideshow" in h:
        out = {"t": "idx", "w": "results"}
        if CUR.get("hood"):
            out["hood"] = CUR.pop("hood")
        return out
    if "ihf" in low and "per month" in low:
        return {"t": "calculator"}
    if "currently unavailable" in low:
        kind = {"open-houses-in-san-carlos-ca": {"t": "idx", "w": "open-houses"},
                "san-carlos-ca-real-estate-market-trends": {"t": "idx", "w": "market-report"},
                "sell-my-house": {"t": "valuation"}}.get(slug)
        return kind or {"t": "skip"}
    if slug == "homes-for-sale-in-san-carlos-ca" and "et_pb_text_1" in cls(m):
        return {"t": "idx", "w": "search"}
    if "moOptinForm" in h and "et_pb_fullwidth_header" not in cls(m):
        return {"t": "signup"}
    if "upload photo" in low and "<form" in low:
        return {"t": "photoform"}
    if m.find(class_="gform_wrapper") and slug == "buyers-and-sellers-guides":
        # Two Gravity Forms side by side: the buyer's guide on the left, the seller's on the right.
        CUR["gforms"] = CUR.get("gforms", 0) + 1
        return {"t": "guideform", "guide": "buyer" if CUR["gforms"] == 1 else "seller"}
    if m.find(class_="gform_wrapper"):
        # Any other Gravity Form (contact, memories, milestones) becomes the site's contact form.
        return {"t": "contactform"}
    if m.find(class_="wpmtst-testimonial"):
        items = []
        for t in m.find_all(class_="wpmtst-testimonial"):
            head = t.find(class_="testimonial-heading")
            img = t.find("img")
            fields = [text(f) for f in t.find_all(class_="testimonial-field")]
            items.append({"title": text(head), "img": img_src(img) if img else "",
                          "short": text(t.find(class_="readmore-excerpt")).rstrip("… ").strip(),
                          "full": text(t.find(class_="readmore-content")) or text(t.find(class_="testimonial-content")),
                          "author": fields[0] if fields else "", "where": fields[1] if len(fields) > 1 else ""})
        return {"t": "testimonials", "items": items}
    ids = []
    for fr in m.find_all("iframe"):
        v = youtube_id(fr.get("src") or fr.get("data-src") or "")
        if v and v not in ids:
            ids.append(v)
    titles = {}
    for a in m.find_all(attrs={"data-videoid": True}):  # YouTube Embed Plus gallery thumbnails
        if a["data-videoid"] not in ids:
            ids.append(a["data-videoid"])
        t = a.find(class_=re.compile("title"))
        if t:
            titles[a["data-videoid"]] = text(t)
    if len(ids) == 1 and m.find("iframe") and len(text(m)) < 40 and ("et_pb_text" in cls(m) or "et_pb_code" in cls(m)):
        return {"t": "video", "id": ids[0]}  # a YouTube embed (YouTube Embed Plus) inside a text module
    if len(ids) > 1 and "et_pb_code" in cls(m):
        return {"t": "videos", "ids": ids, "titles": [titles.get(i, "") for i in ids], "grid": bool(titles)}
    if "tg-grid-wrapper" in h and slug == "san-carlos-life-blog":
        filters = [{"name": x.get_text(" ", strip=True), "cat": x.get("data-filter")} for x in m.find_all(class_="tg-filter")]
        return {"t": "postgrid", "filters": [fl["name"] for fl in filters if fl["cat"] and fl["cat"] != "*"]}
    if "et_pb_testimonial" in cls(m):
        pos = m.find(class_="et_pb_testimonial_position")
        return {"t": "testimonial", "html": inner_html(m.find(class_="et_pb_testimonial_content")),
                "author": text(m.find(class_="et_pb_testimonial_author")), "where": text(pos)}
    if "et_pb_blog" in cls(m):
        arts = m.find_all("article")
        sets = [{c[9:] for c in a.get("class", []) if c.startswith("category-")} for a in arts]
        common = set.intersection(*sets) if sets else set()
        cat = next(iter(sorted(common - {"headliner"})), None) or ("headliner" if "headliner" in common else None)
        grid = bool(m.find(class_="et_grid_module")) or "et_pb_blog_grid" in h
        return {"t": "posts", "layout": "grid" if grid else "list", "count": len(arts) or 3, "category": cat,
                "meta": bool(m.find(class_="post-meta") and text(m.find(class_="post-meta"))), "excerpt": bool(m.find(class_="post-content"))}
    return None

def module(m):
    sp = special(m)
    if sp:
        if sp["t"] == "skip":
            return None
        if hidden(m):
            sp["hide"] = hidden(m)
        return sp
    out = module_body(m)
    if out and out["t"] in ("text", "embed") and "ctl-story" in str(m):
        out = timeline(str(m))
    elif not out and "ctl-story" in str(m):
        out = timeline(str(m))
    if out and out["t"] == "text" and "tg-grid-wrapper" in str(m):
        out = {"t": "cards", "items": grid_cards(str(m))}
    if out and hidden(m):
        out["hide"] = hidden(m)
    if out and bg_of(m):
        out["bg"] = bg_of(m)
    look = CUR.get("looks", {}).get(live_key(m))
    if out and look and out["t"] in ("text", "blurb", "heading", "counter", "toggle", "button", "cta", "testimonial", "image", "divider"):
        out["look"] = look
    if out and out["t"] == "cta" and not out.get("bg"):
        name = re.sub(r"\s+", " ", BeautifulSoup(out.get("html") or "", "html.parser").get_text(" ", strip=True)).lower()
        f = BG.get("_neighborhoods", {}).get(name)
        if f:
            out["bg"] = f"https://sancarloslife.com/wp-content/uploads/{f}"
    if out and out["t"] == "counter":
        c = BG.get("_counters", {}).get(CUR["slug"], {}).get(live_key(m))
        if c:
            out["number"], out["prefix"] = c
    if out and out["t"] == "hero":
        out["poster"] = f"https://sancarloslife.com/wp-content/uploads/{BG.get('_hero', '')}"
    return out

def module_body(m):
    c = cls(m)
    if "et_pb_number_counter" in c:
        num = m.find(class_="percent-value") or m.find(class_="percent")
        value = m.get("data-number-value") or (num.get("data-number-value") if num else "") or text(num)
        return {"t": "counter", "title": text(m.find(re.compile(r"^h[1-6]$"))), "number": value, "sep": m.get("data-number-separator", ""),
                "suffix": "%" if "et_pb_with_title" in c and m.find(class_="percent") and "%" in text(m.find(class_="percent")) else ""}
    if "et_pb_social_media_follow" in c:
        return None
    if "et_pb_heading" in c:
        h = m.find(re.compile(r"^h[1-6]$"))
        return {"t": "heading", "level": int(h.name[1]) if h else 2, "text": text(h or m)}
    if "et_pb_text" in c:
        body = m.find(class_="et_pb_text_inner") or m
        html = inner_html(body)
        return {"t": "text", "html": html} if text(body) or "<img" in html else None
    if "et_pb_image" in c:
        img = m.find("img"); a = m.find("a")
        return {"t": "image", "src": img_src(img), "alt": (img.get("alt") or "") if img else "",
                "href": clean_url(a.get("href")) if a and not has(a, "et_pb_lightbox_image") else ""}
    if "et_pb_button_module_wrapper" in c or "et_pb_button" in c:
        a = m if m.name == "a" else m.find("a")
        return {"t": "button", "text": text(a), "href": clean_url(a.get("href") if a else "")}
    if "et_pb_blurb" in c:
        img = m.find("img"); a = m.find("a")
        title = m.find(class_="et_pb_module_header")
        return {"t": "blurb", "img": img_src(img), "alt": (img.get("alt") or "") if img else "",
                "title": text(title), "href": clean_url(a.get("href")) if a else "",
                "html": inner_html(m.find(class_="et_pb_blurb_description"))}
    if "et_pb_gallery" in c:
        imgs = [{"src": img_src(i), "alt": i.get("alt") or ""} for i in m.find_all("img")]
        return {"t": "gallery", "images": [i for i in imgs if i["src"]], "slider": "et_pb_gallery_fullwidth" in c}
    if "et_pb_video_slider" in c:
        vids = []
        for s in m.find_all(class_="et_pb_slide"):
            f = s.find("iframe")
            vid = youtube_id(f.get("src") or f.get("data-src") if f else "")
            if vid and vid not in vids:
                vids.append(vid)
        return {"t": "videos", "ids": vids}
    if "et_pb_video" in c:
        f = m.find("iframe")
        vid = youtube_id((f.get("src") or f.get("data-src")) if f else "")
        return {"t": "video", "id": vid} if vid else None
    if "et_pb_accordion" in c:
        return {"t": "accordion", "items": [toggle(i) for i in m.find_all(class_="et_pb_toggle")]}
    if "et_pb_toggle" in c:
        return toggle(m)
    if "et_pb_promo" in c:
        title = m.find(re.compile(r"^h[1-6]$")); a = m.find("a", class_="et_pb_promo_button")
        return {"t": "cta", "title": text(title), "html": inner_html(m.find(class_="et_pb_promo_description") and m.find(class_="et_pb_promo_description").find("div")),
                "button": {"text": text(a), "href": clean_url(a.get("href"))} if a else None}
    if "et_pb_divider" in c:
        return {"t": "divider"}
    if "et_pb_space" in c:
        return None
    if "et_pb_fullwidth_header" in c:
        title = m.find(class_="et_pb_module_header"); sub = m.find(class_="et_pb_fullwidth_header_subhead")
        btns = [{"text": text(a), "href": clean_url(a.get("href"))} for a in m.find_all("a", class_="et_pb_button")]
        hero = {"t": "hero", "title": text(title), "subtitle": text(sub), "buttons": btns}
        wrap = m.find(class_="et_pb_header_content_wrapper")
        if wrap and wrap.find(class_="moOptinForm"):
            h1 = wrap.find(re.compile(r"^h[1-6]$"))
            hero["lead"] = text(h1)
            hero["signup"] = True
        else:
            hero["html"] = inner_html(wrap)
        return hero
    if "et_pb_slider" in c:
        slides = []
        for s in m.find_all(class_="et_pb_slide"):
            t = s.find(class_="et_pb_slide_title"); a = s.find("a", class_="et_pb_more_button")
            slides.append({"title": text(t), "html": inner_html(s.find(class_="et_pb_slide_content")),
                           "button": {"text": text(a), "href": clean_url(a.get("href"))} if a else None})
        return {"t": "slider", "slides": slides}
    if "et_pb_code" in c or "et_pb_fullwidth_code" in c:
        h = str(m)
        if "wpgmza" in h:
            mid = re.search(r'data-map-id="(\d+)"', h)
            return {"t": "map", "id": mid.group(1) if mid else ""}
        if re.search(r"ihf|ihomefinder|buyingbuddy|mbb2", h, re.I):
            return {"t": "listings"}
        f = m.find("iframe")
        if f:
            src = f.get("src") or f.get("data-src") or ""
            vid = youtube_id(src) if "youtu" in src else ""
            return {"t": "video", "id": vid} if vid else {"t": "embed", "src": clean_url(src), "title": f.get("title") or ""}
        body = m.find(class_=re.compile("et_pb_code_inner")) or m
        html = inner_html(body)
        return {"t": "text", "html": html} if text(body) else None
    if "et_pb_blog" in c or "et_pb_post" in c:
        return {"t": "posts"}
    return {"t": "unknown", "cls": " ".join(k for k in c if not re.search(r"_\d", k))[:80]}

def toggle(m):
    return {"t": "toggle", "title": text(m.find(class_="et_pb_toggle_title")),
            "html": inner_html(m.find(class_="et_pb_toggle_content")), "open": "et_pb_toggle_open" in cls(m)}

WIDTH = re.compile(r"^et_pb_column_(\d)_(\d)$")

def column(col):
    w = next((f"{m.group(1)}/{m.group(2)}" for k in cls(col) for m in [WIDTH.match(k)] if m), "1/1")
    items = []
    look = CUR.get("looks", {}).get(live_key(col), {}).get("m")
    for child in col.find_all(recursive=False):
        if has(child, "et_pb_row_inner") or has(child, "et_pb_row"):
            r = {"t": "row", "cols": [column(c) for c in child.find_all(class_="et_pb_column", recursive=False)]}
            if hidden(child): r["hide"] = hidden(child)
            items.append(r)
            continue
        if has(child, "et_pb_module") or has(child, "et_pb_button_module_wrapper"):
            mod = module(child)
            if mod:
                items.append(mod)
    out = {"w": w, "items": items}
    if has(col, "de-inline-buttons") or has(col, "leftside-inline-buttons"):
        out["inline"] = True
    if look:
        out["look"] = look
    mc = metric(col)
    if mc and mc["w"]:
        out["px"] = mc["w"]  # live width in px at 1366; the row turns it into a share of its width
        if any(mc["p"]):
            out["pad"] = mc["p"]
    if bg_of(col):
        out["bg"] = bg_of(col)
    return out

def section(sec):
    if has(sec, "et_pb_fullwidth_section"):
        mods = [module(m) for m in sec.find_all(class_="et_pb_module", recursive=False)]
        return {"full": True, "rows": [{"cols": [{"w": "1/1", "items": [m for m in mods if m]}]}]}
    rows = []
    for row in sec.find_all(class_="et_pb_row", recursive=False):
        cols = [column(c) for c in row.find_all(class_="et_pb_column", recursive=False)]
        if any(c["items"] for c in cols) or bg_of(row):
            r = {"cols": cols}
            if bg_of(row):
                r["bg"] = bg_of(row)
                v = veil_of(row)
                if v: r["veil"] = v
                bx = (CUR.get("box") or {}).get(live_key(row))
                if bx and bx[0]:
                    r["ratio"] = round(bx[0] / bx[1], 3)
                    r["h"] = bx[1]
                    r["vw"] = round(bx[0] / 13.66, 1)  # width as a share of the 1366px window it was read at
            if hidden(row): r["hide"] = hidden(row)
            rl = CUR.get("looks", {}).get(live_key(row), {}).get("m")
            if rl: r["look"] = rl
            mr = metric(row)
            if mr and mr["w"]:
                inner = mr["w"] - mr["p"][1] - mr["p"][3]
                r["rw"] = round(mr["w"] / 13.66, 2)  # share of the window, in vw
                if mr["mw"]: r["mw"] = mr["mw"]
                r["pad"] = mr["p"]
                for c in cols:
                    if c.get("px") and inner > 0:
                        c["pct"] = round(c.pop("px") / inner * 100, 3)
            for c in cols:
                c.pop("px", None)
            rows.append(r)
    # specialty sections hold columns directly under one row
    if rows:
        return {"rows": rows}
    ms = metric(sec)
    if ms and ms["w"] and ms["h"] and not hidden(sec):
        return {"rows": [], "gap": ms["h"]}  # an empty section the live page keeps as spacing
    return None

def items_in_order(doc):
    def walk(items):
        for it in items:
            if it.get("t") == "row":
                for c in it["cols"]:
                    yield from walk(c["items"])
            else:
                yield it
    for sec in doc["sections"]:
        for r in sec["rows"]:
            for c in r["cols"]:
                yield from walk(c["items"])

def one_h1(doc):
    """Every page gets exactly one h1, as the live pages' SEO intends: the banner or hero title when
    there is one, else the first level-1 heading. Later h1s become h2 with the h1 look (as-h1); a page
    with none gets its first heading promoted, keeping its look (as-h2...as-h4)."""
    items = list(items_in_order(doc))
    has = bool(doc.get("banner")) or any(it.get("t") == "hero" and (it.get("title") or it.get("lead")) for it in items)
    def fix_html(h):
        nonlocal has
        def rep(m):
            nonlocal has
            if not has:
                has = True
                return m.group(0)
            return m.group(0).replace("<h1", '<h2 class="as-h1"', 1).replace("</h1>", "</h2>")
        return re.sub(r"<h1\b[^>]*>[\s\S]*?</h1>", rep, h)
    for it in items:
        if it.get("t") == "heading" and it.get("level") == 1:
            if has:
                it["level"], it["as"] = 2, 1
            has = True
        elif isinstance(it.get("html"), str) and "<h1" in it["html"]:
            it["html"] = fix_html(it["html"])
    if has:
        return
    for it in items:
        if it.get("t") == "heading":
            it["as"], it["level"] = it.get("level", 2), 1
            return
        h = it.get("html")
        if isinstance(h, str):
            m = re.search(r"<(h[2-4])\b([^>]*)>([\s\S]*?)</\1>", h)
            if m:
                it["html"] = h[: m.start()] + f'<h1 class="as-{m.group(1)}"{m.group(2)}>{m.group(3)}</h1>' + h[m.end():]
                return

def convert(html):
    soup = BeautifulSoup(html, "html.parser")
    secs = [s for s in soup.find_all(class_="et_pb_section") if not s.find_parent(class_="et_pb_section")]
    seen, dup = set(), set()
    for el in soup.find_all(class_=re.compile(r"^et_pb_(section|row|column)_\d+$")):
        k = live_key(el)
        (dup if k in seen else seen).add(k)
    CUR["dupkeys"] = dup
    out = []
    for s in secs:
        sec = section(s)
        if sec:
            anchor = s.get("id")
            if anchor:
                sec["id"] = anchor
            if hidden(s):
                sec["hide"] = hidden(s)
            if has(s, "popup"):
                sec["popup"] = True
            sl = CUR.get("looks", {}).get(live_key(s), {}).get("m")
            if sl:
                sec["look"] = sl
            ms = metric(s)
            if ms and ms["w"]:
                sec["pad"] = [ms["p"][0], ms["p"][2]]
                if sec.get("full") and ms["h"]:
                    sec["h"] = ms["h"]  # fullwidth headers keep the live height
                if ms["bs"] not in ("auto", "cover", "cover, cover") or ms["bp"] not in ("50% 50%", "50% 50%, 50% 50%"):
                    sec["bgfit"] = [ms["bs"].split(",")[-1].strip(), ms["bp"].split(",")[-1].strip()]
            if bg_of(s):
                sec["bg"] = bg_of(s)
                if CUR.get("grad") is not None:
                    sec["veil"] = veil_of(s) or "none"
            par = s.find(class_="et-pb-parallax-background", recursive=True)
            if par and par.find_parent(class_="et_pb_section") is s and not sec.get("bg"):
                m = re.search(r"url\(([^)]+)\)", par.get("style", ""))
                if m:
                    sec["bg"] = m.group(1).strip("'\"")
                    style = par.get("style", "") + " ".join(g.get("style", "") for g in s.find_all(class_="et_parallax_gradient"))
                    sec["veil"] = "sand" if "247,247,239" in style.replace(" ", "") or "#f7f7ef" in style.lower() else "white"
            col = BG.get("_collage", {}).get(CUR["slug"], {}).get(live_key(s))
            if col:
                imgs = []
                for im in s.find_all(class_="et_pb_image"):
                    box = col["items"].get(live_key(im))
                    tag = im.find("img")
                    if box and tag:
                        x, y, w, h = box
                        imgs.append({"src": img_src(tag), "alt": tag.get("alt", ""),
                                     "box": [round(x / col["w"] * 100, 2), round(y / col["h"] * 100, 2), round(w / col["w"] * 100, 2), round(h / col["h"] * 100, 2)]})
                sec["rows"] = [{"cols": [{"w": "1/1", "items": [{"t": "collage", "ratio": round(col["w"] / col["h"], 3), "images": imgs}]}]}]
            out.append(sec)
    return out

def main():
    pages = {p["slug"]: p for p in json.load(open(DATA / "pages.json"))}
    bp = DATA / "divi-bg.json"
    if bp.exists():
        BG.update(json.load(open(bp)))
    hp = DATA / "divi-hidden.json"
    if hp.exists():
        HIDDEN.update(json.load(open(hp)))
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = sys.argv[1:] or list(dict.fromkeys(PAGES + LIVE_PAGES))
    harvest = json.load(open(DATA / "divi-harvest.json")) if (DATA / "divi-harvest.json").exists() else {}
    metrics = json.load(open(DATA / "divi-metrics.json")) if (DATA / "divi-metrics.json").exists() else {}
    pages["home"] = next(p for p in pages.values() if p["id"] == 2)
    summary = {}
    for slug in wanted:
        p = pages[slug]
        CUR["slug"] = slug
        CUR.pop("hood", None)
        CUR.pop("gforms", None)
        CUR["metrics"] = metrics.get(slug, {})
        css = DATA / "divi-css" / f"{slug}.css"
        CUR["looks"] = divi_styles.looks(css.read_text()) if css.exists() else {}
        live = DATA / "divi-live" / f"{slug}.full.html"
        if slug in LIVE_PAGES and live.exists():
            full = live.read_text()
            html = str(BeautifulSoup(full, "html.parser").find(class_="et-l--post"))
            h = harvest.get(slug, {})
            CUR["hidden"] = {k: v for k, v in h.get("hidden", {}).items() if v}
            CUR["bg"] = h.get("bg", {})
            CUR["grad"] = h.get("grad", {})
            CUR["box"] = h.get("box", {})
            CUR["restbase"] = CUR["livebase"] = {}
            banner = bool(re.search(r"class=\"[^\"]*\bet_pb_post_title_0_tb_header\b", full))
            body = re.search(r"<body[^>]*>", full)
            bare = bool(body and "page-template-page-template-blank" in body.group(0))
        else:
            html = p["content"]["rendered"]
            CUR["grad"] = CUR["box"] = None
            CUR["hidden"] = HIDDEN.get(slug, {})
            CUR["bg"] = BG.get(slug, {})
            CUR["restbase"] = bases(html)
            CUR["livebase"] = BG.get("_livebase", {}).get(slug, {})
            banner = slug in BG.get("_banner", [])
            bare = False
        secs = convert(html)
        title = "San Carlos Life" if slug == "home" else BeautifulSoup(p["title"]["rendered"], "html.parser").get_text()
        doc = {"slug": slug, "title": title, "wpId": p["id"], "modified": p["modified"], "sections": secs}
        if bare:
            doc["bare"] = True  # WordPress "blank page" template: no site header or footer
        if banner:
            doc["banner"] = "https://sancarloslife.com/wp-content/uploads/san-carlos-ca-bay-area.png"
        one_h1(doc)
        (OUT / f"{slug}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1))
        kinds = {}
        def walk(items):
            for it in items:
                if it["t"] == "row":
                    for c in it["cols"]:
                        walk(c["items"])
                else:
                    kinds[it["t"]] = kinds.get(it["t"], 0) + 1
                    if it["t"] == "unknown":
                        kinds.setdefault("_unknown", []).append(it["cls"])
        for s in secs:
            for r in s["rows"]:
                for c in r["cols"]:
                    walk(c["items"])
        summary[slug] = (len(secs), kinds)
    for k, v in summary.items():
        print(k, v[0], "sections", {a: b for a, b in v[1].items() if a != "_unknown"}, v[1].get("_unknown", [])[:3])

if __name__ == "__main__":
    main()
