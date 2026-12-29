#!/usr/bin/env python3
"""Export a lightweight, curated hosted demo of Media-Database into sites/mediadatabase/.

Reads from a local Media-Database checkout (never modifying it), selects a curated
subset of titles across Movies, Series, Standup, and Live Music, transcodes only the
copied demo posters into lightweight JPEGs, strips local drive paths / <video> tags,
rewrites _resources -> resources for Jekyll compatibility, and injects the hosted
"Fork me on GitHub" ribbon, SEO metadata, JSON-LD, and production-only GA4.
"""

from __future__ import annotations

import argparse
import copy
import contextlib
import ctypes
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit


REPO_URL = "https://github.com/at1as/Media-Database"
PROJECTS_URL = "../../"
SITE_ORIGIN = "https://www.jasonwillems.com"
BASE_URL = f"{SITE_ORIGIN}/sites/mediadatabase/output/"
SHARE_CARD_URL = f"{BASE_URL}share-card.png"
GA_MEASUREMENT_ID = "G-Q5N6H3PVG2"

RIBBON_CSS = """
      /* Hosted demo double corner ribbon (Other Projects + Fork me on GitHub) */
      body {
        position: relative;
      }
      .github-fork-ribbon-wrap {
        position: absolute;
        top: 0;
        right: 0;
        width: 142px;
        height: 142px;
        overflow: hidden;
        pointer-events: none;
        z-index: 4;
      }
      .corner-ribbon {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffffff !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-weight: 700;
        letter-spacing: 0.025em;
        line-height: 1;
        text-align: center;
        text-decoration: none !important;
        white-space: nowrap;
        transform: rotate(45deg);
        pointer-events: auto;
        transition: background 0.18s ease, box-shadow 0.18s ease;
      }
      .corner-ribbon:focus-visible {
        outline: 2px solid #ffffff;
        outline-offset: -3px;
      }
      .projects-ribbon {
        top: 24px;
        right: -65px;
        width: 200px;
        height: 22px;
        background: linear-gradient(135deg, #0878a4 0%, #03658c 100%);
        font-size: 10px;
        border-top: 1px dashed rgba(255, 255, 255, 0.35);
        border-bottom: 1px solid rgba(255, 255, 255, 0.22);
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
        z-index: 2;
      }
      .projects-ribbon:hover,
      .projects-ribbon:focus-visible {
        background: linear-gradient(135deg, #0a8ec2 0%, #0578a6 100%);
        color: #ffffff !important;
      }
      .github-fork-ribbon {
        top: 40px;
        right: -63px;
        width: 230px;
        height: 24px;
        background: linear-gradient(135deg, #24292f 0%, #1b1f23 100%);
        font-size: 10.5px;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.35);
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
        z-index: 1;
      }
      .github-fork-ribbon:hover,
      .github-fork-ribbon:focus-visible {
        background: linear-gradient(135deg, #323942 0%, #24292f 100%);
        color: #ffffff !important;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      }
      .filter-prefixed-control select.filter-inline-input {
        -webkit-appearance: none !important;
        -moz-appearance: none !important;
        appearance: none !important;
        padding-right: 32px !important;
        background-image: none !important;
      }
      .filter-prefixed-control select.filter-inline-input::picker-icon {
        display: none !important;
        content: none !important;
      }
      @media (min-width: 769px) {
        nav.navbar {
          padding-right: 132px;
        }
      }
      @media (max-width: 768px) {
        .github-fork-ribbon-wrap {
          width: 114px;
          height: 114px;
        }
        .projects-ribbon {
          top: 20px;
          right: -55px;
          width: 170px;
          height: 19px;
          font-size: 8.5px;
        }
        .github-fork-ribbon {
          top: 34px;
          right: -56px;
          width: 200px;
          height: 20px;
          font-size: 8.5px;
        }
        nav.navbar {
          padding-right: 92px;
        }
      }
"""

RIBBON_HTML = (
    '<div class="github-fork-ribbon-wrap">'
    f'<a class="corner-ribbon projects-ribbon" href="{PROJECTS_URL}" data-site-link="ribbon" '
    'aria-label="View Jason Willems\'s other projects">Other Projects</a>'
    f'<a class="corner-ribbon github-fork-ribbon" href="{REPO_URL}" target="_blank" '
    'rel="noopener noreferrer" aria-label="Fork Media Database on GitHub">'
    "Fork me on GitHub</a></div>"
)

GA4_SNIPPET = f"""    <script>
      if (location.protocol === "https:" && /(^|\\.)jasonwillems\\.com$/i.test(location.hostname)) {{
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () {{ window.dataLayer.push(arguments); }};
        window.gtag("js", new Date());
        window.gtag("config", "{GA_MEASUREMENT_ID}", {{ page_title: document.title }});
        var s = document.createElement("script");
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id={GA_MEASUREMENT_ID}";
        document.head.appendChild(s);
      }}
    </script>
    <script type="module" src="/assets/js/project-links.js"></script>"""


def _votes(item: dict) -> int:
    raw = item.get("votes")
    if isinstance(raw, (int, float)):
        return int(raw)
    if isinstance(raw, str):
        digits = re.sub(r"[^\d]", "", raw)
        return int(digits) if digits else 0
    return 0


def _poster_key(item: dict, mediatype: str) -> str:
    if mediatype == "series":
        return str((item.get("directory") or {}).get("name") or "")
    return str((item.get("file_metadata") or {}).get("filename") or "")


def _has_poster(source_root: Path, subdir: str, item: dict, mediatype: str) -> Path | None:
    key = _poster_key(item, mediatype)
    if not key or Path(key).name != key:
        return None
    candidate = source_root / "_output" / "images" / subdir / f"{key}.png"
    return candidate if candidate.is_file() else None


def select_curated(
    data: dict,
    source_root: Path,
    subdir: str,
    mediatype: str,
    limit: int | None,
    renderable_fn,
) -> dict:
    """Pick top-voted renderable items with posters and rich metadata."""
    candidates = []
    seen_titles = set()
    for key, raw in data.items():
        if not renderable_fn(raw, mediatype):
            continue
        poster = _has_poster(source_root, subdir, raw, mediatype)
        if not poster:
            continue
        title = str(raw.get("title") or "").strip()
        year = str(raw.get("year") or "").strip()
        if not title or not year or Path(year).name != year:
            continue
        # Curate one edition per title and year. The generator assigns filenames.
        dedup_year = year[:4] if mediatype == "series" else year
        dedup_key = (title.lower(), dedup_year)
        if dedup_key in seen_titles:
            continue
        seen_titles.add(dedup_key)

        richness = 0
        if raw.get("description"):
            richness += 2
        if raw.get("genre"):
            richness += 1
        if raw.get("stars"):
            richness += 1
        if raw.get("rating"):
            richness += 1
        if raw.get("trailer_url"):
            richness += 1
        if mediatype == "series" and raw.get("episodes"):
            richness += 2
        if mediatype != "series" and (raw.get("media") or {}).get("resolution"):
            richness += 1

        candidates.append((richness, _votes(raw), key, raw))

    if limit is not None:
        # Prefer complete metadata first, then highest IMDb vote count
        candidates.sort(key=lambda row: (row[0] >= 5, row[1], row[0]), reverse=True)
        candidates = candidates[:limit]
    candidates.sort(key=lambda row: (float(row[3].get("rating") or 0), row[1]), reverse=True)

    result = {}
    for _, _, key, raw in candidates:
        item = copy.deepcopy(raw)
        # Strip private local filesystem paths so no local drive layout leaks
        fm = item.get("file_metadata")
        if isinstance(fm, dict):
            fm.pop("absolute_path", None)
            fm.pop("relative_path", None)
        directory = item.get("directory")
        if isinstance(directory, dict):
            directory.pop("absolute_path", None)
            directory.pop("path", None)
        result[key] = item
    return result


def transcode_posters(
    selected: dict,
    source_root: Path,
    dest_output: Path,
    render_root: Path,
    subdir: str,
    mediatype: str,
    max_width: int = 340,
) -> int:
    """Transcode only selected demo posters into lightweight JPEGs (read-only on source)."""
    dest_dir = dest_output / "images" / subdir
    dest_dir.mkdir(parents=True, exist_ok=True)
    cached = render_root / "_output" / "images" / subdir
    cached.mkdir(parents=True)
    count = 0
    for item in selected.values():
        src = _has_poster(source_root, subdir, item, mediatype)
        if not src:
            raise FileNotFoundError(f"Selected poster disappeared from {subdir}")
        key = _poster_key(item, mediatype)
        dst = dest_dir / f"{key}.jpg"
        subprocess.run(
            [
                "magick",
                str(src),
                "-auto-orient",
                "-resize",
                f"{max_width}x>",
                "-strip",
                "-interlace",
                "Plane",
                "-sampling-factor",
                "4:2:0",
                "-quality",
                "78",
                str(dst),
            ],
            check=True,
        )
        # Insights checks this cache before emitting a poster URL.
        (cached / src.name).symlink_to(dst)
        count += 1
    return count


def build_share_card(source_root: Path, dest_png: Path) -> None:
    """Compose a crisp 1200x630 PNG social share card from the catalog tiles screenshot."""
    tiles_jpg = source_root / "docs" / "images" / "movie-tiles.jpg"
    svg_overlay = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141923"/>
      <stop offset="100%" stop-color="#1f2937"/>
    </linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#141923" stop-opacity="0.98"/>
      <stop offset="52%" stop-color="#141923" stop-opacity="0.90"/>
      <stop offset="100%" stop-color="#141923" stop-opacity="0.22"/>
    </linearGradient>
    <linearGradient id="bottom-fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0.92"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#fade)"/>
  <rect x="0" y="538" width="1200" height="92" fill="#111827" fill-opacity="0.96"/>
  <line x1="0" y1="538" x2="1200" y2="538" stroke="#334155" stroke-width="1"/>
  <rect x="0" y="0" width="1200" height="6" fill="#0878a4"/>
  <text x="68" y="138" font-family="Helvetica Neue, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2.6" fill="#66b3ff">OPEN-SOURCE LOCAL CATALOG · LIVE DEMO</text>
  <text x="68" y="222" font-family="Helvetica Neue, Arial, sans-serif" font-size="66" font-weight="800" letter-spacing="-2" fill="#ffffff">Movie &amp; TV</text>
  <text x="68" y="294" font-family="Helvetica Neue, Arial, sans-serif" font-size="66" font-weight="800" letter-spacing="-2" fill="#ffffff">Database</text>
  <text x="68" y="352" font-family="Helvetica Neue, Arial, sans-serif" font-size="24" fill="#cbd5e1">Browse movies, TV series, stand-up, and live</text>
  <text x="68" y="384" font-family="Helvetica Neue, Arial, sans-serif" font-size="24" fill="#cbd5e1">concerts with IMDb metadata, tiles &amp; filters</text>
  <g transform="translate(68, 424)">
    <rect x="0" y="0" width="152" height="40" rx="20" fill="#0878a4"/>
    <text x="76" y="26" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="15" font-weight="700" fill="#ffffff">Table &amp; Tiles</text>
    <rect x="166" y="0" width="150" height="40" rx="20" fill="#2d3748" stroke="#4a5568"/>
    <text x="241" y="26" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="15" font-weight="600" fill="#e2e8f0">Dark Mode</text>
    <rect x="330" y="0" width="174" height="40" rx="20" fill="#2d3748" stroke="#4a5568"/>
    <text x="417" y="26" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="15" font-weight="600" fill="#e2e8f0">GitHub Open Source</text>
  </g>
  <text x="68" y="592" font-family="Helvetica Neue, Arial, sans-serif" font-size="20" fill="#cbd5e1">github.com/at1as/Media-Database</text>
  <text x="1132" y="592" text-anchor="end" font-family="Helvetica Neue, Arial, sans-serif" font-size="20" font-weight="700" fill="#ffffff">jasonwillems.com</text>
</svg>"""
    overlay_svg = dest_png.parent / ".share-overlay.svg"
    overlay_png = dest_png.parent / ".share-overlay.png"
    try:
        overlay_svg.write_text(svg_overlay, encoding="utf-8")
        subprocess.run(
            ["rsvg-convert", "-w", "1200", "-h", "630", str(overlay_svg), "-o", str(overlay_png)],
            check=True,
        )
        if tiles_jpg.is_file():
            subprocess.run(
                [
                    "magick",
                    str(tiles_jpg),
                    "-resize",
                    "1200x630^",
                    "-gravity",
                    "east",
                    "-extent",
                    "1200x630",
                    str(overlay_png),
                    "-compose",
                    "Over",
                    "-composite",
                    "PNG24:" + str(dest_png),
                ],
                check=True,
            )
        else:
            shutil.copy2(overlay_png, dest_png)
    finally:
        overlay_svg.unlink(missing_ok=True)
        overlay_png.unlink(missing_ok=True)


def build_seo_head(
    *,
    title: str,
    description: str,
    canonical_url: str,
    include_jsonld: bool,
) -> str:
    og_alt = (
        "Movie and TV Database: open-source static media catalog with IMDb ratings, "
        "dark mode, poster tiles, and live multi-filters."
    )
    parts = [
        f'    <meta name="description" content="{description}">',
        '    <meta name="author" content="Jason Willems">',
        f'    <link rel="canonical" href="{canonical_url}">',
        '    <meta property="og:type" content="website">',
        '    <meta property="og:site_name" content="Jason Willems">',
        f'    <meta property="og:title" content="{title}">',
        f'    <meta property="og:description" content="{description}">',
        f'    <meta property="og:url" content="{canonical_url}">',
        f'    <meta property="og:image" content="{SHARE_CARD_URL}">',
        '    <meta property="og:image:type" content="image/png">',
        '    <meta property="og:image:width" content="1200">',
        '    <meta property="og:image:height" content="630">',
        f'    <meta property="og:image:alt" content="{og_alt}">',
        '    <meta name="twitter:card" content="summary_large_image">',
        '    <meta name="twitter:site" content="@jasonwillems">',
        '    <meta name="twitter:creator" content="@jasonwillems">',
        f'    <meta name="twitter:title" content="{title}">',
        f'    <meta name="twitter:description" content="{description}">',
        f'    <meta name="twitter:image" content="{SHARE_CARD_URL}">',
        f'    <meta name="twitter:image:alt" content="{og_alt}">',
    ]
    if include_jsonld:
        graph = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "SoftwareApplication",
                    "@id": f"{BASE_URL}#app",
                    "url": BASE_URL,
                    "name": "Movie & TV Database",
                    "description": description,
                    "applicationCategory": "MultimediaApplication",
                    "operatingSystem": "Any",
                    "inLanguage": "en",
                    "author": {
                        "@type": "Person",
                        "name": "Jason Willems",
                        "url": f"{SITE_ORIGIN}/",
                    },
                    "image": SHARE_CARD_URL,
                    "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                },
                {
                    "@type": "BreadcrumbList",
                    "@id": f"{BASE_URL}#breadcrumbs",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE_ORIGIN}/"},
                        {"@type": "ListItem", "position": 2, "name": "Projects", "item": f"{SITE_ORIGIN}/sites/"},
                        {"@type": "ListItem", "position": 3, "name": "Movie & TV Database", "item": BASE_URL},
                    ],
                },
            ],
        }
        parts.append(
            '    <script type="application/ld+json">\n'
            + json.dumps(graph, indent=2)
            + "\n    </script>"
        )
    parts.append(GA4_SNIPPET)
    return "\n".join(parts)


def postprocess_html(
    html: str,
    *,
    is_detail: bool,
    page_title: str | None = None,
    sr_h1: str | None = None,
    seo_block: str | None = None,
    is_about: bool = False,
) -> str:
    # 1. Rewrite _resources -> resources so Jekyll never drops underscore directories
    html = html.replace("../_resources/", "../resources/")

    # 2. Point poster images to transcoded .jpg copies
    html = re.sub(
        r'((?:images|\.\./images)/(?:movies|series|standup|live-music)/[^"]+?)\.png"',
        r'\1.jpg"',
        html,
    )

    # 3. Strip local playback even if the generator adds another source.
    html = re.sub(r'\s*<video\b[^>]*>.*?</video>', "", html, flags=re.S | re.I)

    if is_detail:
        # Mark demo detail iframe pages noindex, follow and keep title clean
        html = html.replace(
            '<meta charset="utf-8">',
            '<meta charset="utf-8">\n    <meta name="robots" content="noindex, follow">',
            1,
        )
        return html

    # Top-level pages
    if page_title:
        html = re.sub(r"<title>.*?</title>", f"<title>{page_title}</title>", html, count=1, flags=re.S)

    if seo_block:
        html = html.replace("</title>", f"</title>\n{seo_block}", 1)

    # Inject GitHub corner ribbon CSS right before </head>
    html = html.replace("</head>", f"    <style>{RIBBON_CSS}    </style>\n  </head>", 1)

    # Inject GitHub corner ribbon (and optional visually-hidden H1 for accessibility/SEO) after <body...>
    body_injection = f"\n    {RIBBON_HTML}"
    if sr_h1:
        body_injection += f'\n    <h1 class="sr-only">{sr_h1}</h1>'
    html = re.sub(r"(<body\b[^>]*>)", r"\1" + body_injection, html, count=1)

    if is_about:
        html = html.replace(f'<a href="{SITE_ORIGIN}/"', f'<a href="{SITE_ORIGIN}/" data-site-link="content"')
        # Update old repo name IMDB-Scrape -> Media-Database and note this is a hosted sample
        html = html.replace("https://github.com/at1as/IMDB-Scrape", REPO_URL)
        html = html.replace(
            "A local movie database for your personal collection",
            "Hosted sample catalog from the open-source Media Database project",
        )
        html = html.replace(
            "Media Database creates a local movie database containing information related to your movie collection.",
            "This hosted demo showcases a curated sample catalog generated by the open-source Media Database project. "
            "When run locally against your own drives, Media Database scans your folders, fetches IMDb metadata, "
            "and builds a private searchable website for your collection.",
        )

    return html


# subdirectory, generator media type, curation limit option
CATALOGS = (
    ("movies", "movie", "movies"),
    ("series", "series", "series"),
    ("standup", "standup", "standup"),
    ("live-music", "live_music", None),
)

# Only hosted metadata belongs here. The source application renders every page.
PAGES = {
    "index.html": (
        "Movie & TV Database — Local Media Catalog Demo | Jason Willems",
        "Interactive demo of Media Database: browse a curated sample of movies, TV series, stand-up, and live concerts with IMDb ratings, poster tiles, and filters.",
        "Movie &amp; TV Database — Sample Catalog",
    ),
    "series.html": (
        "TV Series — Movie & TV Database Demo | Jason Willems",
        "Browse a curated sample of TV series in the Media Database demo, with IMDb ratings, seasons, episodes, poster tiles, and multi-field filters.",
        "TV Series — Movie &amp; TV Database Demo",
    ),
    "standup.html": (
        "Stand-Up Specials — Movie & TV Database Demo | Jason Willems",
        "Browse a curated sample of stand-up comedy specials in the Media Database demo, with IMDb ratings, trailers, poster tiles, and filters.",
        "Stand-Up Specials — Movie &amp; TV Database Demo",
    ),
    "live-music.html": (
        "Live Music Concerts — Movie & TV Database Demo | Jason Willems",
        "Browse live concert films in the Media Database demo, complete with artists, runtimes, IMDb ratings, poster tiles, and filters.",
        "Live Music Concerts — Movie &amp; TV Database Demo",
    ),
    "about.html": (
        "About — Movie & TV Database | Jason Willems",
        "About Media Database, an open-source Python tool that indexes local movie, TV, stand-up, and concert libraries into a searchable static catalog.",
        None,
    ),
    "insights.html": (
        "Collection Insights — Movie & TV Database Demo | Jason Willems",
        "Explore genres, ratings, runtimes and cast connections in the curated Media Database demo.",
        None,
    ),
}


def hosted_page(path: Path) -> str:
    title, description, heading = PAGES[path.name]
    home = path.name == "index.html"
    return postprocess_html(
        path.read_text(encoding="utf-8"),
        is_detail=False,
        page_title=title,
        sr_h1=heading,
        is_about=path.name == "about.html",
        seo_block=build_seo_head(
            title=title,
            description=description,
            canonical_url=BASE_URL if home else BASE_URL + path.name,
            include_jsonld=home,
        ),
    )


def validate_demo(stage: Path, counts: dict[str, int]) -> None:
    from lxml import html

    output = stage / "output"
    if not (output / "share-card.png").stat().st_size:
        raise ValueError("Empty share card")
    catalog_links = {}
    for category, expected in counts.items():
        details = {path.relative_to(output).as_posix() for path in (output / category).glob("*.html")}
        if len(details) != expected:
            raise ValueError(f"Unexpected number of detail pages in {category}")
        index = "index.html" if category == "movies" else f"{category}.html"
        catalog_links[index] = details

    def local_paths(links):
        return {unquote(urlsplit(link).path).removeprefix("./") for link in links}

    for path in output.rglob("*.html"):
        text = path.read_text(encoding="utf-8")
        if re.search(r"file://|/(?:Volumes|Users|home)/|<video\b", text, re.I):
            raise ValueError(f"Local media reference in {path.name}")
        page = html.fromstring(text)
        links = page.xpath("//@href | //@src")
        if path.parent == output:
            if len(page.xpath("//h1")) != 1 or not page.xpath('//link[@rel="canonical"]'):
                raise ValueError(f"Incomplete hosted page: {path.name}")
            if path.name in catalog_links:
                actual = local_paths(page.xpath("//a[@data-title-details]/@href"))
                if actual != catalog_links[path.name]:
                    raise ValueError(f"Incomplete catalog links in {path.name}")
                if page.xpath('//img[@class="catalog-list-poster" and not(normalize-space(@alt))]'):
                    raise ValueError(f"Unlabeled poster in {path.name}. Update Media-Database templates.")
        if path == output / "insights.html":
            rows = json.loads(page.get_element_by_id("catalog").text)
            expected = set().union(*catalog_links.values())
            if len(rows) != len(expected) or local_paths(row["href"] for row in rows) != expected:
                raise ValueError("Incomplete Insights catalog")
            for row in rows:
                links.extend((row["href"], row["poster"]))
        for link in links:
            if not link:
                raise ValueError(f"Empty link in {path.name}")
            url = urlsplit(link)
            if url.scheme or url.netloc or not url.path or url.path in (PROJECTS_URL, "/assets/js/project-links.js"):
                continue
            target = (path.parent / unquote(url.path)).resolve()
            if not target.is_relative_to(stage) or not target.is_file() or not target.stat().st_size:
                raise ValueError(f"Broken demo link in {path.name}: {link}")


def publish(stage: Path, dest: Path) -> None:
    """Exchange both trees in one filesystem operation, leaving the old copy in staging."""
    if not dest.exists():
        stage.rename(dest)
        return
    if any(p.name not in {"resources", "output", ".DS_Store"} for p in dest.iterdir()):
        raise ValueError(f"Refusing to replace unrelated files in {dest}")
    # Standard rename cannot replace a non-empty directory. Fail closed if the
    # filesystem cannot exchange two directory names atomically.
    libc = ctypes.CDLL(None, use_errno=True)
    if sys.platform == "darwin":
        result = libc.renamex_np(os.fsencode(stage), os.fsencode(dest), 0x2)  # RENAME_SWAP
    elif sys.platform == "linux" and hasattr(libc, "renameat2"):
        result = libc.renameat2(-100, os.fsencode(stage), -100, os.fsencode(dest), 2)  # AT_FDCWD, RENAME_EXCHANGE
    else:
        raise OSError("Atomic directory exchange unavailable. Choose a new --dest.")
    if result != 0:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), dest)


def export_demo(source: Path, dest: Path, limits: dict[str, int], generator) -> None:
    source = source.resolve()
    if dest.is_symlink() or dest.resolve().is_relative_to(source) or source.is_relative_to(dest.resolve()):
        raise ValueError("Choose a dedicated demo directory separate from the source checkout")
    dest = dest.resolve()
    dest.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".media-export-", dir=dest.parent) as tmp:
        work = Path(tmp)
        stage = work / "demo"
        output = stage / "output"
        render = work / "render"
        render.mkdir()
        (render / "_templates").symlink_to(source / "_templates", target_is_directory=True)
        shutil.copytree(source / "_resources", stage / "resources", ignore=shutil.ignore_patterns(".DS_Store"))

        catalogs = []
        counts = {}
        for subdir, media_type, option in CATALOGS:
            data = json.loads((source / "_data" / f"{media_type}_data.json").read_text(encoding="utf-8"))
            limit = limits.get(option)
            selected = select_curated(data, source, subdir, media_type, limit, generator._asset_is_renderable)
            if not selected and limit != 0 and (media_type != "live_music" or data):
                raise ValueError(f"No renderable {subdir} with posters")
            catalogs.append(selected)
            counts[subdir] = transcode_posters(selected, source, output, render, subdir, media_type)
        if not any(counts.values()):
            raise ValueError("Refusing to export an empty demo")

        # The application resolves templates, poster cache and output relative
        # to its working directory. Never run it against the user's live library.
        with contextlib.chdir(render):
            generator.build_site(*catalogs)
        generated = render / "_output"
        for name in PAGES:
            (output / name).write_text(hosted_page(generated / name), encoding="utf-8")
        for subdir in counts:
            (output / subdir).mkdir()
            for page in (generated / subdir).glob("*.html"):
                detail = postprocess_html(page.read_text(encoding="utf-8"), is_detail=True)
                (output / subdir / page.name).write_text(detail, encoding="utf-8")
        build_share_card(source, output / "share-card.png")
        validate_demo(stage, counts)
        publish(stage, dest)
    print(f"Exported curated demo to {dest}: {counts}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        type=Path,
        default=Path(__file__).resolve().parents[2] / "Media-Database",
        help="Path to local Media-Database checkout (read-only).",
    )
    parser.add_argument(
        "--dest",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "sites" / "mediadatabase",
        help="Destination directory inside at1as.github.io.",
    )
    parser.add_argument("--movies", type=int, default=100)
    parser.add_argument("--series", type=int, default=25)
    parser.add_argument("--standup", type=int, default=15)
    args = parser.parse_args()

    if sys.version_info < (3, 11):
        parser.error("Run with the Media-Database Python 3.11+ environment (see README).")
    limits = {option: getattr(args, option) for _, _, option in CATALOGS if option}
    if any(n < 0 for n in limits.values()):
        parser.error("catalog limits must be nonnegative")
    source = args.source.resolve()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(source))
    from src.site_generator import SiteGenerator

    export_demo(source, args.dest, limits, SiteGenerator)


if __name__ == "__main__":
    main()
