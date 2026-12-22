#!/usr/bin/env python3
"""Copies live sancarloslife.com pages (Divi) into the new site so they look exactly the same
on desktop and phone (owner's decision, 2026-12-22: "copy live's own layout").

    python3 scripts/migrate/96-live-snapshot.py [slug ...]      # default: every page in LIVE_SNAPSHOT_PAGES

For each page it saves:
  src/content/live/pages/<slug>.json   body classes, the page's stylesheets in order, cleaned #page-container HTML
  public/live/css/<name>-<hash>.css    every stylesheet the page uses (shared files are saved once)

The live HTML is data: scripts, inline event handlers, comments and unknown frames are dropped here,
and the HTML is sanitized again when the page renders. Photos keep pointing at the WordPress
uploads until they move to R2. Google Fonts are replaced by the self-hosted copies in
public/live/fonts (see public/live/fonts.css).
"""
import hashlib, json, os, re, sys, time, urllib.parse
from pathlib import Path

import requests
from bs4 import BeautifulSoup, Comment

ROOT = Path(__file__).resolve().parents[2]
LIVE = "https://sancarloslife.com"
OUT_PAGES = ROOT / "src/content/live/pages"
OUT_CSS = ROOT / "public/live/css"
OUT_FONTS = ROOT / "public/live/fonts"

# slug -> live path. "home" is "/".
LIVE_SNAPSHOT_PAGES = [
    "home", "about-san-carlos", "history-of-san-carlos", "restaurants-and-services", "attractions",
    "parks-of-san-carlos", "explore-the-city", "events-and-activities", "hometown-days",
    "san-carlos-centennial-2025-celebrating-100-years", "pet-costume-competition", "the-neighborhood",
    "alder-manor", "beverly-terrace", "clearfield-park", "cordes", "el-sereno", "howard-park",
    "san-carlos-life-blog", "san-carlos-ca-real-estate-and-homes-for-sale", "homes-for-sale-in-san-carlos-ca",
    "open-houses-in-san-carlos-ca", "san-carlos-ca-real-estate-market-trends", "sell-my-house",
    "buyers-and-sellers-guides", "the-san-carlos-seller-guide", "how-much-house-can-i-afford-mortgage-calculator",
    "gallery", "videos-of-san-carlos-ca", "one-of-the-best-realtor-teams-in-san-carlos-ca", "contact-us",
    "subscribe", "privacy-policy", "cookie-policy", "thank-you", "thank-you-for-sending-your-photo",
    "restaurants-and-services/all-restaurants", "restaurants-and-services/all-shops-services",
]

SKIP_STYLE_IDS = {"wp-emoji-styles-inline-css",
                  # Paid plugins whose licences don't allow republishing their files (CodeCanyon split licence).
                  # public/live/plugin-look.css redraws what the pages use (owner, 2026-12-22: repo stays public).
                  "the-grid-inline-css", "cool_timeline_1-styles", "ctl_common_style-inline-css"}
SKIP_PLUGIN_DIRS = ("/plugins/the-grid/", "/plugins/cool-timeline-pro/", "/service/resources/")  # the last is iHomefinder's CSS (WP Rocket copy)
OWN_PLUGIN_CSS = "/live/plugin-look.css"
FRAME_HOSTS = ("www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com", "www.google.com",
               "maps.google.com", "calendar.google.com", "docs.google.com", "www.facebook.com", "www.canva.com")
SESSION = requests.Session()
SESSION.headers["User-Agent"] = "Mozilla/5.0 (X11; Linux x86_64) SanCarlosLife-snapshot"
_saved: dict[str, str] = {}


CACHE = ROOT / "scripts/migrate/data/live-cache"  # gitignored; delete it (or set REFRESH=1) to fetch again


def get(url: str) -> requests.Response:
    """GET with retries: the WordPress host answers 429 when asked too quickly."""
    for attempt in range(6):
        r = SESSION.get(url, timeout=60)
        if r.status_code != 429:
            return r
        time.sleep(5 * (attempt + 1))
    return r


def fetch(url: str) -> str:
    key = CACHE / (hashlib.sha256(url.encode()).hexdigest()[:24] + ".txt")
    # Page HTML is always fetched fresh; stylesheets come from the cache when present.
    if key.exists() and not os.environ.get("REFRESH") and not url.rstrip("/").endswith(("sancarloslife.com",)) and "/wp-" in url:
        return key.read_text()
    r = get(url)
    r.raise_for_status()
    r.encoding = r.encoding or "utf-8"
    CACHE.mkdir(parents=True, exist_ok=True)
    key.write_text(r.text)
    return r.text


_fonts: dict[str, str] = {}


def local_font(url: str) -> str:
    """Icon and theme fonts the WordPress site hosts are copied to public/live/fonts (the site's CSP and
    cross-origin font rules would block them from sancarloslife.com, and that host goes away at cutover)."""
    clean_url, _, suffix = url.partition("?")
    frag = ""
    if "#" in suffix or "#" in clean_url:
        clean_url, _, frag = clean_url.partition("#")
        frag = "#" + (frag or suffix.partition("#")[2])
    if clean_url not in _fonts:
        p = urllib.parse.urlparse(clean_url).path
        name = re.sub(r"[^A-Za-z0-9._-]+", "-", "-".join(p.strip("/").split("/")[-3:]))
        if (OUT_FONTS / name).exists() and not os.environ.get("REFRESH"):
            _fonts[clean_url] = f"/live/fonts/{name}"
            return _fonts[clean_url] + frag
        r = get(clean_url)
        if r.status_code != 200:
            _fonts[clean_url] = clean_url
        else:
            (OUT_FONTS / name).write_bytes(r.content)
            _fonts[clean_url] = f"/live/fonts/{name}"
    return _fonts[clean_url] + frag


BOOK_ANTIQUA_STYLES = '\n@font-face{font-family:\'Book Antiqua\';font-weight:700;font-style:normal;font-display:swap;src:local("Book Antiqua Bold"),local("Palatino Linotype Bold"),url(/live/fonts/texgyrepagella-bold.woff2) format(\'woff2\');ascent-override:92.34%;descent-override:28.22%;line-gap-override:0%}\n@font-face{font-family:\'Book Antiqua\';font-weight:400;font-style:italic;font-display:swap;src:local("Book Antiqua Italic"),local("Palatino Linotype Italic"),url(/live/fonts/texgyrepagella-italic.woff2) format(\'woff2\');ascent-override:92.34%;descent-override:28.22%;line-gap-override:0%}\n@font-face{font-family:\'Book Antiqua\';font-weight:700;font-style:italic;font-display:swap;src:local("Book Antiqua Bold Italic"),local("Palatino Linotype Bold Italic"),url(/live/fonts/texgyrepagella-bolditalic.woff2) format(\'woff2\');ascent-override:92.34%;descent-override:28.22%;line-gap-override:0%}\n'


def absolutize_css(css: str, base: str) -> str:
    def fix(m):
        q, u = m.group(1), m.group(2).strip()
        if u.startswith(("data:", "#")):
            return f"url({q}{u}{q})"
        if u.startswith("//"):
            u = "https:" + u
        u = urllib.parse.urljoin(base, u).replace("http://sancarloslife.com", LIVE)
        if u.startswith(LIVE) and re.search(r"\.(woff2?|ttf|otf|eot|svg)(\?|#|$)", u, re.I) and "/uploads/" not in u:
            u = local_font(u)
        return f"url({q}{u}{q})"
    css = re.sub(r"url\(\s*(['\"]?)([^'\")]+)\1\s*\)", fix, css)
    css = re.sub(r"@import\s+url\([^)]*fonts\.googleapis[^)]*\)\s*;?", "", css)
    # Book Antiqua is a licensed font the WordPress site hosts itself; the new site uses the visitor's copy,
    # else TeX Gyre Pagella (a free Palatino design with the same shapes and widths, GUST Font License), with
    # Book Antiqua's vertical metrics so lines sit at the same height.
    css, faces = re.subn(r'(@font-face\s*\{[^}]*font-family:\s*"Book Antiqua"[^}]*?)src:[^;}]+;?',
                 r'\1src: local("Book Antiqua"), local("BookAntiqua"), local("Palatino Linotype"), url(/live/fonts/texgyrepagella-regular.woff2) format("woff2"); '
                 r'ascent-override: 92.34%; descent-override: 28.22%; line-gap-override: 0%;', css)
    # Only where a page declares the font: bold and italic Pagella too, so headings don't use a synthesised bold.
    # Pages that don't declare it use whatever the visitor's computer has, exactly as on the live site.
    if faces:
        css += BOOK_ANTIQUA_STYLES
    css = contrast(css)
    return css.replace("http://sancarloslife.com", LIVE)


# Owner-approved contrast fixes (WCAG 2.2 AA, 4.5:1): each colour that failed on the live site gets the nearest
# shade that passes. Backgrounds behind white text get deeper; text colours get darker.
BG_FIX = {"#30afc0": "#217a86", "#1a93a3": "#177f8d"}
TEXT_FIX = {"#e2ebe5": "#ffffff", "#999999": "#757575", "#999": "#757575", "#29bbbb": "#1c8282", "#008080": "#007373",
            "#8b93a7": "#6f7585", "#1592b4": "#117c98", "#12aa9b": "#11a697"}


def contrast(css: str) -> str:
    def bg(m):
        return m.group(1) + BG_FIX[m.group(2).lower()]

    def fg(m):
        return m.group(1) + TEXT_FIX[m.group(2).lower()]

    css = re.sub(r"(background(?:-color)?\s*:\s*)(" + "|".join(BG_FIX) + r")\b", bg, css, flags=re.I)
    return re.sub(r"((?<![-\w])color\s*:\s*)(" + "|".join(sorted(TEXT_FIX, key=len, reverse=True)) + r")\b", fg, css, flags=re.I)


def save_css(name: str, css: str) -> str:
    digest = hashlib.sha256(css.encode()).hexdigest()[:10]
    if digest in _saved:
        return _saved[digest]
    safe = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:48] or "style"
    path = f"/live/css/{safe}-{digest}.css"
    # Photos are served by this site (src/lib/photos); run scripts/photos/uses.mjs afterwards.
    css = re.sub(r"https?://(?:www\.)?sancarloslife\.com/wp-content/uploads/(\d{4}/\d{2}/)", r"/photos/\1", css)
    (OUT_CSS / f"{safe}-{digest}.css").write_text(css)
    _saved[digest] = path
    return path


def stylesheets(soup: BeautifulSoup) -> list[str]:
    out = []
    for el in soup.find_all(["link", "style"]):
        if el.name == "link":
            if "stylesheet" not in (el.get("rel") or []):
                continue
            href = el.get("href") or ""
            if "fonts.googleapis.com" in href:
                continue
            url = urllib.parse.urljoin(LIVE + "/", "https:" + href if href.startswith("//") else href)
            if urllib.parse.urlparse(url).hostname != "sancarloslife.com":
                continue  # third-party widgets (iHomefinder) the new site replaces
            if any(d in url for d in SKIP_PLUGIN_DIRS):
                continue
            name = Path(urllib.parse.urlparse(url).path).stem
            out.append(save_css(name, absolutize_css(fetch(url), url)))
        else:
            if el.get("id") in SKIP_STYLE_IDS or not el.string:
                continue
            out.append(save_css(el.get("id") or "inline", absolutize_css(el.string, LIVE + "/")))
    return out


def internal(href: str) -> str:
    if href.startswith(("http://sancarloslife.com", "https://sancarloslife.com", "//sancarloslife.com")):
        path = re.sub(r"^(https?:)?//sancarloslife\.com", "", href) or "/"
        if not path.startswith("/wp-content/"):
            return path
        return LIVE + path
    return href


def clean(container) -> None:
    for el in container.find_all(["script", "noscript", "link", "meta"]):
        el.decompose()
    for c in container.find_all(string=lambda t: isinstance(t, Comment)):
        c.extract()
    # WordPress form plumbing (Gravity Forms state, MailOptin settings): the new site's own handlers replace it.
    for hidden in container.find_all("input", attrs={"type": "hidden"}):
        hidden.decompose()
    for el in container.find_all(True):
        for a in list(el.attrs):
            if a.lower().startswith("on"):
                del el.attrs[a]
        if el.name == "img":
            for a in ("data-src", "data-lazy-src"):
                if el.get(a) and (not el.get("src") or el["src"].startswith("data:")):
                    el["src"] = el[a]
            if el.get("data-srcset") and not el.get("srcset"):
                el["srcset"] = el["data-srcset"]
            el["loading"] = el.get("loading") or "lazy"
        if el.name == "iframe":
            src = el.get("src") or el.get("data-src") or ""
            if src.startswith("//"):
                src = "https:" + src
            host = urllib.parse.urlparse(src).hostname or ""
            if host not in FRAME_HOSTS:
                el.decompose()
                continue
            el["src"] = src
            el["loading"] = "lazy"
        if el.name == "a" and el.get("href"):
            el["href"] = internal(el["href"])
        if el.name == "form" and el.get("action"):
            el["action"] = internal(el["action"])


# Menu items the new site adds to the live menu (owner's decision, 2026-11-30): parent href -> [(label, href, after)]
MENU_EXTRAS = {
    "/about-san-carlos/": [("Living in San Carlos", "/living-in-san-carlos-ca-the-complete-guide/", "/about-san-carlos/"),
                           ("City Projects", "/city-projects/", None)],
    "/events-and-activities/": [("Submit an Event", "/events/submit/", None)],
    "/san-carlos-ca-real-estate-and-homes-for-sale/": [("What's My Home Worth?", "/sell-my-house/", None),
                                                       ("Buyer and Seller Guides", "/buyers-and-sellers-guides/", None),
                                                       ("Mortgage Calculator", "/how-much-house-can-i-afford-mortgage-calculator/", None)],
}


def add_menu_extras(container) -> None:
    for top in container.select("header.et-l--header nav > ul > li"):
        a = top.find("a", recursive=False)
        sub = top.find("ul", recursive=False)
        extras = MENU_EXTRAS.get(a.get("href") if a else "")
        if not extras or not sub:
            continue
        items = sub.find_all("li", recursive=False)
        have = {li.a.get("href") for li in items if li.a}
        for n, (label, href, after) in enumerate(extras):
            if href in have and after is None:
                continue
            li = BeautifulSoup(str(items[0]), "html.parser").li
            li["id"] = f"menu-item-scl-{int(hashlib.sha256(href.encode()).hexdigest()[:6], 16)}"
            li["class"] = [c for c in li.get("class", []) if not c.startswith(("current", "menu-item-") ) or c in ("menu-item-type-custom", "menu-item-object-custom")] + ["menu-item-scl"]
            li.a["href"] = href
            li.a.string = label
            ref = next((x for x in sub.find_all("li", recursive=False) if x.a and x.a.get("href") == after), None)
            if ref is not None:
                ref.insert_after(li)
            else:
                sub.append(li)


def module_data(soup, name):
    """Divi 5 keeps some module settings in a script (var <name> = [...]); return the parsed value."""
    for sc in soup.find_all("script"):
        m = re.search(rf"var {name}\s*=\s*(\[.*?\]|\{{.*?\}});\s*(?://|$)", sc.string or "", re.S)
        if m:
            return json.loads(m.group(1))
    return None


def apply_module_data(soup, container) -> None:
    # Number counters show their final value (Divi counts up with a script).
    for item in module_data(soup, "diviModuleNumberCounterData") or []:
        el = container.select_one(item["selector"])
        val = ((item.get("data") or {}).get("numberValue") or {}).get("desktop", {}).get("value")
        if el is not None and val is not None:
            span = el.select_one(".percent-value")
            if span is not None:
                span.string = str(val)
            el["class"] = el.get("class", []) + ["active"]
    # Whole-module links (Divi makes these clickable with a script); LiveRuntime handles the click.
    for item in module_data(soup, "diviElementLinkData") or []:
        el = container.select_one("." + item["class"])
        if el is not None:
            el["data-scl-href"] = internal(item["url"])
    # Sticky sections (the header): LiveRuntime pins them.
    for item in (module_data(soup, "diviElementStickyData") or {}).values():
        el = container.select_one(item["selector"])
        if el is not None and item.get("position") == "top":
            el["data-scl-sticky"] = "top"


def fix_color_variables() -> None:
    """Divi 5 global colours are CSS variables (--gcid-…); where one holds a colour from BG_FIX or TEXT_FIX,
    its uses as a background or text colour get the fixed shade (its other uses, like borders, stay)."""
    files = list(OUT_CSS.glob("*.css"))
    defs = {}
    for f in files:
        for name, value in re.findall(r"(--gcid-[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b", f.read_text()):
            defs[name] = value.lower()
    bg = {n: BG_FIX[v] for n, v in defs.items() if v in BG_FIX}
    fg = {n: TEXT_FIX[v] for n, v in defs.items() if v in TEXT_FIX}
    if not bg and not fg:
        return
    for f in files:
        css = f.read_text()
        out = css
        if bg:
            out = re.sub(r"(background(?:-color)?\s*:\s*)var\((" + "|".join(map(re.escape, bg)) + r")\)", lambda m: m.group(1) + bg[m.group(2)], out)
        if fg:
            out = re.sub(r"((?<![-\w])color\s*:\s*)var\((" + "|".join(map(re.escape, fg)) + r")\)", lambda m: m.group(1) + fg[m.group(2)], out)
        if out != css:
            f.write_text(out)


def fitvids(container) -> None:
    """Video frames scale with their column at their own aspect ratio, as Divi's FitVids script made them:
    each YouTube/Vimeo frame in the content gets the same .fluid-width-video-wrapper box."""
    main = container.find(id="et-main-area") or container
    for frame in main.find_all("iframe"):
        src = frame.get("src") or ""
        if not re.search(r"youtube\.com|youtube-nocookie\.com|vimeo\.com", src):
            continue
        if frame.find_parent(class_="fluid-width-video-wrapper") or frame.find_parent(class_="fitvidsignore"):
            continue
        try:
            ratio = float(frame.get("height")) / float(frame.get("width"))
        except (TypeError, ValueError, ZeroDivisionError):
            ratio = 0.5625
        wrap = BeautifulSoup("", "html.parser").new_tag("div")
        wrap["class"] = ["fluid-width-video-wrapper"]
        wrap["style"] = f"padding-top: {ratio * 100:.4f}%;"
        frame.wrap(wrap)
        for a in ("width", "height"):
            frame.attrs.pop(a, None)
        style = frame.get("style", "")
        if "position" not in style:
            frame["style"] = "position:absolute;top:0;left:0;width:100%;height:100%;" + style


HOODS = ["alder-manor", "beverly-terrace", "clearfield-park", "cordes", "el-sereno", "howard-park"]


def idx_slots(slug: str, container) -> None:
    """iHomefinder listing widgets (live MLS data, which must not be copied) become slots the new site fills
    with Buying Buddy (src/components/live/LiveSlots.tsx). Which widget goes where follows the live page."""
    tops = [t for t in container.select(".ihf-container") if not t.find_parent(class_="ihf-container")]
    for extra in container.select(".ihf-link-back, .ihf-powered-by"):
        extra.decompose()
    if slug == "homes-for-sale-in-san-carlos-ca":
        plan = [("search,map", None), ("results", None)] + [("results", h) for h in HOODS]
    elif slug in HOODS:
        plan = [("map", slug), ("results", slug)]
    else:
        plan = [("results", None)] * len(tops)
    for t, (widgets, hood) in zip(tops, plan):
        slot = BeautifulSoup("", "html.parser").new_tag("div")
        slot["data-scl-slot"] = "idx"
        slot["data-widgets"] = widgets
        if hood:
            slot["data-hood"] = hood
        t.replace_with(slot)


SOCIAL = {"instagram.com": "Instagram", "facebook.com": "Facebook", "tiktok.com": "TikTok", "youtube.com": "YouTube",
          "linkedin.com": "LinkedIn", "twitter.com": "X", "x.com": "X", "pinterest.com": "Pinterest", "yelp.com": "Yelp"}


def accessibility(container) -> None:
    """Owner-approved accessibility fixes (2026-12-22) that don't change how the page looks: names for
    icon-only links, empty alt text on decorative images, and teal text a shade darker where it was
    too light to read (WCAG 2.2 AA)."""
    for img in container.find_all("img"):
        if img.get("alt") is None:
            img["alt"] = ""
    for a in container.find_all("a"):
        if a.get_text(strip=True) or a.get("aria-label") or any(i.get("alt") for i in a.find_all("img")):
            continue
        href = a.get("href") or ""
        host = (urllib.parse.urlparse(href).hostname or "").removeprefix("www.")
        if href == "/":
            a["aria-label"] = "San Carlos Life home"
        elif host in SOCIAL:
            a["aria-label"] = f"San Carlos Life on {SOCIAL[host]}"
        elif "et_pb_video_play" in a.get("class", []):
            a["aria-label"] = "Play video"
        elif href.startswith("mailto:"):
            a["aria-label"] = "Email us"
        elif href.startswith("tel:"):
            a["aria-label"] = "Call us"
    # Links with nothing inside: The Grid's card overlays repeat the card's title link, so they leave the tab
    # order; image links get a name from where they go.
    for a in container.find_all("a"):
        if a.get_text(strip=True) or a.get("aria-label") or any(i.get("alt") for i in a.find_all("img")):
            continue
        href = a.get("href") or ""
        if "tg-element-absolute" in a.get("class", []):
            a["tabindex"] = "-1"
            a["aria-hidden"] = "true"
        elif re.search(r"\.(jpe?g|png|webp|gif)$", href, re.I):
            a["aria-label"] = "View larger photo"
        elif href.startswith("http"):
            a["aria-label"] = (urllib.parse.urlparse(href).hostname or "").removeprefix("www.")
    for el in container.find_all(style=True):
        el["style"] = contrast(el["style"])


def text_of(el) -> str:
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()


def headings(slug: str, container, name: str) -> None:
    """One main heading per page for search engines and screen readers, without changing the look.
    Pages with none get a visually hidden h1 naming the page. Repeated h1s with the same words are the
    desktop and phone copies of one heading (only one shows at a time) and stay; any other extra h1 is
    announced as a level-2 heading."""
    h1s = container.find_all("h1")
    if not h1s:
        main = container.find(id="main-content") or container
        h1 = BeautifulSoup("", "html.parser").new_tag("h1", attrs={"class": "scl-sr-only"})
        h1.string = name
        main.insert(0, h1)
        return
    first = text_of(h1s[0]).lower()
    for h in h1s[1:]:
        if text_of(h).lower() != first:
            h["role"] = "heading"
            h["aria-level"] = "2"


AGENT_RE = re.compile(r"License \| CA DRE Lic\. # (\d+)(?: \| GC Lic\. # (\d+))? Call \| ([\d.() -]+?) Email \| (\S+@\S+)")


def agents_on(container) -> list[dict]:
    """The agent profiles on the Viv & Mark page: a name heading, a "Broker…" title line, then the licence
    number, phone and email further down."""
    found = []
    full = text_of(container)
    for p in container.find_all("p"):
        title = text_of(p)
        if not title.startswith("Broker"):
            continue
        h = p.find_previous("h3")
        start = full.find(title)
        m = AGENT_RE.search(full, start) if h and start >= 0 else None
        if m:
            found.append({"name": text_of(h).title(), "jobTitle": re.sub(r"\s*/\s*", " / ", title),
                          "dre": m.group(1), **({"gc": m.group(2)} if m.group(2) else {}),
                          "telephone": m.group(3).strip(), "email": m.group(4)})
    return found


def page_meta(soup, container, slug: str, name: str) -> dict:
    """Facts for the page's structured data, all taken from the live page: its dates, description and
    share image (Rank Math's schema), questions it answers in toggles, the agents it profiles, the logo
    and the social links in its footer. src/lib/live/schema.ts turns them into JSON-LD."""
    meta: dict = {"name": name}
    nodes = []
    for sc in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(sc.string or "")
        except ValueError:
            continue
        nodes += data.get("@graph", [data]) if isinstance(data, dict) else data
    types = lambda n: n.get("@type") if isinstance(n.get("@type"), list) else [n.get("@type")]
    page = next((n for n in nodes if "WebPage" in types(n)), {})
    article = next((n for n in nodes if {"Article", "BlogPosting", "NewsArticle"} & set(types(n))), None)
    for k in ("datePublished", "dateModified"):
        if page.get(k):
            meta[k] = page[k]
    desc = soup.find("meta", attrs={"name": "description"})
    meta["description"] = (desc.get("content") if desc else None) or (article or {}).get("description") or ""
    img_id = (page.get("primaryImageOfPage") or {}).get("@id")
    img = next((n for n in nodes if n.get("@id") == img_id and n.get("url")), None)
    if img:
        meta["image"] = {"url": img["url"], "width": int(img.get("width") or 0), "height": int(img.get("height") or 0)}
    meta["article"] = bool(article)
    if article and article.get("keywords"):
        meta["keywords"] = article["keywords"]
    faq = []
    for t in container.select(".et_pb_toggle, .et_pb_accordion_item"):
        q, a = t.select_one(".et_pb_toggle_title"), t.select_one(".et_pb_toggle_content")
        if q and a and text_of(q).endswith("?") and text_of(a):
            faq.append({"q": text_of(q), "a": text_of(a)})
    if len(faq) >= 2:
        meta["faq"] = faq
    agents = agents_on(container)
    if agents:
        meta["agents"] = agents
    logo = container.find("img", src=re.compile(r"/logo\.(png|jpe?g|svg|webp)$"))
    if logo:
        meta["logo"] = logo["src"]
    social = []
    for a in container.find_all("a", href=True):
        host = (urllib.parse.urlparse(a["href"]).hostname or "").removeprefix("www.")
        if host in SOCIAL and a["href"] not in social:
            social.append(a["href"])
    meta["sameAs"] = social
    return meta


GFORMS = {"gform_11": "guide-buyer", "gform_12": "guide-seller", "gform_6": "photo", "gform_13": "photo",
          "gform_15": "history", "gform_3": "contact", "gform_14": "story"}


# Pages whose live widget is broken ("This content is currently unavailable"): the new site's own goes there.
UNAVAILABLE_SLOTS = {
    "how-much-house-can-i-afford-mortgage-calculator": {"data-scl-slot": "calculator"},
    "sell-my-house": {"data-scl-slot": "valuation"},
    "open-houses-in-san-carlos-ca": {"data-scl-slot": "idx", "data-widgets": "open-houses"},
    "san-carlos-ca-real-estate-market-trends": {"data-scl-slot": "idx", "data-widgets": "market-report"},
}


def unavailable_slots(slug: str, container) -> None:
    attrs = UNAVAILABLE_SLOTS.get(slug)
    if not attrs:
        return
    for text in container.find_all(string=re.compile("This content is currently unavailable")):
        inner = text.find_parent(class_="et_pb_code_inner") or text.parent
        slot = BeautifulSoup("", "html.parser").new_tag("div", attrs=attrs)
        inner.clear()
        inner.append(slot)


def mark_forms(container) -> None:
    """The live forms keep their look; LiveForms (src/components/live/LiveForms.tsx) sends them to the new
    site's form handlers instead of WordPress. Each gets data-scl-form naming what it is."""
    for form in container.find_all("form"):
        kind = GFORMS.get(form.get("id", ""))
        if not kind and "mo-optin-form" in form.get("class", []):
            kind = "subscribe"
        if not kind:
            continue
        form["data-scl-form"] = kind
        for a in ("action", "target", "enctype"):
            form.attrs.pop(a, None)
        form["method"] = "post"


def fix_search(container) -> None:
    """WordPress search (/?s=) becomes the new site's search page (/search/?q=)."""
    for form in container.find_all("form"):
        inp = form.find("input", attrs={"name": "s"})
        if inp is not None:
            form["action"] = "/search/"
            inp["name"] = "q"
            for hidden in form.find_all("input", attrs={"type": "hidden"}):
                hidden.decompose()


def snapshot(slug: str) -> dict:
    path = "/" if slug == "home" else f"/{slug}/"
    soup = BeautifulSoup(fetch(LIVE + path), "html.parser")
    css = stylesheets(soup)
    container = soup.find(id="page-container")
    apply_module_data(soup, container)
    # <style> blocks inside the content (The Grid's per-grid styles) become page stylesheets too.
    for st in container.find_all("style"):
        if st.find_parent(class_="tg-grid-wrapper") or "tg-grid-styles" in (st.get("class") or []):
            st.decompose()  # The Grid's generated styles: see OWN_PLUGIN_CSS
            continue
        if st.string and st.string.strip():
            css.append(save_css(st.get("class", ["inline"])[0] if st.get("class") else "inline", absolutize_css(st.string, LIVE + "/")))
        st.decompose()
    if container.select_one(".tg-grid-wrapper, .cool-timeline-wrapper, [class*='ctl-']"):
        css.append(OWN_PLUGIN_CSS)
    # A stylesheet listed twice keeps its last place (where it last took effect on the live page).
    css = [c for i, c in enumerate(css) if c not in css[i + 1:]]
    clean(container)
    add_menu_extras(container)
    fitvids(container)
    idx_slots(slug, container)
    unavailable_slots(slug, container)
    accessibility(container)
    mark_forms(container)
    fix_search(container)
    title = soup.title.get_text(strip=True) if soup.title else ""
    first_h1 = container.find("h1")
    name = text_of(first_h1) if first_h1 else re.sub(r"\s*[|–-]\s*San Carlos Life\s*$", "", title, flags=re.I)
    meta = page_meta(soup, container, slug, name)
    headings(slug, container, name)
    return {
        "slug": slug,
        "path": path,
        "title": title,
        "bodyClass": " ".join(soup.body.get("class", [])),
        "css": css,
        "meta": meta,
        "html": str(container),
    }


def main() -> None:
    OUT_PAGES.mkdir(parents=True, exist_ok=True)
    OUT_CSS.mkdir(parents=True, exist_ok=True)
    OUT_FONTS.mkdir(parents=True, exist_ok=True)
    slugs = sys.argv[1:] or LIVE_SNAPSHOT_PAGES
    for slug in slugs:
        data = snapshot(slug)
        (OUT_PAGES / f"{slug.replace('/', '__')}.json").write_text(json.dumps(data, ensure_ascii=False))
        print(f"{slug}: {len(data['html']) // 1024} KB html, {len(data['css'])} stylesheets")
    index = sorted(p.stem for p in OUT_PAGES.glob("*.json"))
    (OUT_PAGES.parent / "index.json").write_text(json.dumps(index, indent=1) + "\n")
    fix_color_variables()
    # Remove stylesheets no page uses any more (a page's styles changed on the live site).
    used = {Path(c).name for p in OUT_PAGES.glob("*.json") for c in json.loads(p.read_text())["css"]}
    for f in OUT_CSS.glob("*.css"):
        if f.name not in used:
            f.unlink()


if __name__ == "__main__":
    main()
