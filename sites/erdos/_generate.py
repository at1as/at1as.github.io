#!/usr/bin/env python3
"""Generate the static Erdős diagram. Requires Python 3 and the local D3 / Node renderer.

  python3 sites/erdos/_generate.py                 # render saved snapshot
  python3 sites/erdos/_generate.py --refresh       # refresh upstream history and latest counts
  python3 sites/erdos/_generate.py --summary FILE  # import saved STATISTICS.md or a legacy README
"""

import argparse
from datetime import datetime, timezone
from html import escape
import json
from pathlib import Path
import re
import subprocess
from string import Template
from urllib.parse import parse_qs, urlencode, urlparse

import yaml

HERE = Path(__file__).resolve().parent
SOURCE = "https://github.com/teorth/erdosproblems"
TABLE = "https://teorth.github.io/erdosproblems/"
RESOLVED = [("proved", "Proved", "green", "proof"),
            ("disproved", "Disproved", "orange", "disproof"),
            ("solved", "Otherwise solved", "purple", "solution")]
OPEN = [("open", "Completely open"), ("decidable", "Decidable"),
        ("falsifiable", "Falsifiable"), ("verifiable", "Verifiable"),
        ("not provable", "Not provable in ZFC"),
        ("not disprovable", "Not disprovable in ZFC"),
        ("independent", "Independent of ZFC")]


def number(pattern, text):
    match = re.search(pattern, text)
    if not match:
        raise ValueError(f"Upstream summary changed; could not find {pattern!r}")
    return int(match[1].replace(",", ""))


def parse_summary(text, source=None):
    # Summary counts moved from README.md to STATISTICS.md on October 6, 2026.
    # Read only the generated block, never counts in prose or the problem table.
    marker = 'STATS' if '<!-- STATS:START -->' in text else 'TABLE'
    match = re.search(rf'<!-- {marker}:START -->(.*?)<!-- {marker}:END -->', text, re.DOTALL)
    if not match or 'There are ' not in match[1].split('\n|', 1)[0]:
        raise ValueError('Summary counts missing; use STATISTICS.md or a legacy README with inline counts.')
    summary = match[1].split('\n|', 1)[0]
    filename = 'STATISTICS.md' if marker == 'STATS' else 'README.md'
    counts = {}
    for count, query in re.findall(r"\[([\d,]+)\]\(https://teorth\.github\.io/erdosproblems/\?([^)]*)\)", summary):
        fields = parse_qs(query.replace("\\&", "&"))
        counts[tuple(sorted((key, values[0]) for key, values in fields.items()))] = int(count.replace(",", ""))

    def get(**query):
        key = tuple(sorted(query.items()))
        if key not in counts:
            raise ValueError(f"Upstream summary changed; missing {query}")
        return counts[key]

    # Upstream omits links on some zero-valued entries.
    def special(key, phrase):
        if (("oeis", key),) in counts:
            return get(oeis=key)
        return number(phrase, summary)

    data = {
        "as_of": datetime.now(timezone.utc).date().isoformat(),
        "source": source or f"https://raw.githubusercontent.com/teorth/erdosproblems/main/{filename}",
        "total": number(r"There are ([\d,]+) problems in total", summary),
        "statuses": {key: get(status=key) for key, *_ in RESOLVED + OPEN},
        "lean": {key: get(status=key, formal="Lean") for key, *_ in RESOLVED},
        "attributes": {
            "prize": get(prize="yes"), "statements": get(formalized="yes"),
            "solutions": get(formal="Lean"), "oeis_linked": get(oeis="linked"),
            "oeis_distinct": number(r"linked to ([\d,]+) distinct", summary),
            "oeis_links": number(r"total of ([\d,]+) links created", summary),
            "oeis_new": number(r"- ([\d,]+) of these OEIS sequences were added", summary),
            "oeis_possible": get(oeis="possible"),
            "oeis_unlinked": number(r"- ([\d,]+) of these problems are not currently linked", summary),
            "oeis_inprogress": special("inprogress", r"- ([\d,]+) have a related sequence whose generation"),
            "oeis_submitted": special("submitted", r"- ([\d,]+) have a related sequence currently being submitted"),
            "ambiguous": number(r"- ([\d,]+) have ambiguous statements", summary),
            "literature": number(r"- ([\d,]+) have a literature review requested", summary),
        },
    }
    validate(data)
    return data


def validate(data):
    expected_statuses = {key for key, *_ in RESOLVED + OPEN}
    if set(data["statuses"]) != expected_statuses:
        raise ValueError("Status categories changed; update the diagram before refreshing.")
    values = [data["total"], *data["statuses"].values(), *data["lean"].values(), *data["attributes"].values()]
    if any(type(n) is not int or n < 0 for n in values):
        raise ValueError("All counts must be nonnegative integers.")
    if data["total"] <= 0 or sum(data["statuses"].values()) != data["total"]:
        raise ValueError("Status counts do not sum to the total; keeping the previous snapshot.")
    for key, *_ in RESOLVED:
        if data["lean"][key] > data["statuses"][key]:
            raise ValueError(f"Lean count exceeds {key} count.")
    if sum(data["lean"].values()) > data["attributes"]["solutions"]:
        raise ValueError("Resolved Lean solutions exceed all Lean solutions.")
    # The published summary supplies only the three resolved subdivisions.
    # YAML imports can also account for every Lean solution outside those groups.
    if "unresolved_lean" in data:
        other = data["unresolved_lean"]
        if (set(other) != {key for key, *_ in OPEN} or
                any(type(n) is not int or not 0 <= n <= data["statuses"][k] for k, n in other.items()) or
                sum(data["lean"].values()) + sum(other.values()) != data["attributes"]["solutions"]):
            raise ValueError("Lean solution counts do not reconcile across statuses.")
    for key in ("prize", "statements", "solutions", "oeis_linked", "oeis_possible", "ambiguous", "literature", "oeis_inprogress", "oeis_submitted"):
        if data["attributes"][key] > data["total"]:
            raise ValueError(f"Attribute {key} exceeds total problems.")
    datetime.strptime(data["as_of"], "%Y-%m-%d")


def link(**query):
    return TABLE + ("?" + urlencode(query) if query else "")


def diagram(data):
    try:
        result = subprocess.run(
            ['node', str(HERE / '_chart' / 'render.cjs')],
            input=json.dumps(data), text=True, capture_output=True, check=True)
    except FileNotFoundError as error:
        raise RuntimeError('Install Node.js to generate the D3 Sankey diagram.') from error
    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            'D3 rendering failed. Run: npm ci --prefix sites/erdos/_chart\n' + error.stderr
        ) from error
    return result.stdout


def cards(data):
    a = data["attributes"]
    extra = a["solutions"] - sum(data["lean"].values())
    resolved_lean = sum(data["lean"].values())
    definitions = [
        ("Monetary prize", "prize", "gold", link(prize="yes"), "problems carry a monetary prize"),
        ("Statements formalized in Lean", "statements", "blue", link(formalized="yes"),
         'problems have statements formalized in <a href="https://lean-lang.org/">Lean</a> in the <a href="https://github.com/google-deepmind/formal-conjectures">Formal Conjectures Repository</a>'),
        ("Solutions formalized in Lean", "solutions", "green", link(formal="Lean"),
         f'<span data-derived="resolved-lean">{resolved_lean:,}</span> resolved; <strong data-derived="extra-lean">{extra:,}</strong> still unresolved<p>A Lean solution may be recorded before a human reviews it and updates the status</p>'),
        ("Linked to OEIS", "oeis_linked", "purple", link(oeis="linked"),
         f'problems linked to <strong data-attribute="oeis_distinct">{a["oeis_distinct"]:,}</strong> integer sequences in <a href="https://oeis.org/">OEIS</a>, through <strong data-attribute="oeis_links">{a["oeis_links"]:,}</strong> links<p><strong data-attribute="oeis_new">{a["oeis_new"]:,}</strong> sequences added since this database began (A387000 onwards)</p>'),
        ("Possible OEIS links", "oeis_possible", "purple", link(oeis="possible"),
         f'problems with potential OEIS links not yet listed here<p><strong data-attribute="oeis_unlinked">{a["oeis_unlinked"]:,}</strong> currently have no OEIS links</p>'),
        ("Sequence generation in progress", "oeis_inprogress", "gray", link(oeis="inprogress"),
         'with a related sequence being generated'),
        ("Related sequences being submitted to OEIS", "oeis_submitted", "gray", None, ''),
        ("Literature reviews requested", "literature", "gray", None, ''),
        ("Ambiguous statements", "ambiguous", "gray", None, 'problems have ambiguous statements'),
    ]
    output = []
    for title, key, color, href, description in definitions:
        heading = f'<a href="{escape(href, quote=True)}">{title}</a>' if href else title
        output.append(f'<article class="metric {color}"><h3>{heading}</h3><div class="metric-body"><strong class="metric-value" data-attribute="{key}">{a[key]:,}</strong><div class="metric-description">{description}</div></div></article>')
    return '\n'.join(output)


def cell(value, denominator):
    percent = f'{100 * value / denominator:.1f}%' if denominator else '—'
    return f'<span class="table-count">{value:,}</span> <span class="percentage">({percent})</span>'


def table(data):
    rows = []
    for key, label, *_ in RESOLVED + OPEN:
        count = data["statuses"][key]
        lean = data["lean"].get(key, data.get("unresolved_lean", {}).get(key))
        yes, no = (cell(lean, count), cell(count - lean, count)) if lean is not None else ('—', '—')
        rows.append(f'<tr data-status="{key}"><th scope="row"><a href="{escape(link(status=key), quote=True)}">{label}</a></th><td>{cell(count, data["total"])}</td><td>{yes}</td><td>{no}</td></tr>')
    return '\n'.join(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--refresh', action='store_true')
    source.add_argument('--summary', '--readme', type=Path,
                        help='Import saved STATISTICS.md or a legacy README (without existing history)')
    source.add_argument('--history-repo', type=Path, help='Read an existing local bare upstream clone without fetching')
    parser.add_argument('--plasma-repo', type=Path, help='Read an existing local bare Plasma clone without fetching')
    args = parser.parse_args()
    if args.plasma_repo and not (args.refresh or args.history_repo):
        parser.error('--plasma-repo requires --refresh or --history-repo')
    history_path = HERE / 'history.json'
    history = None
    if args.refresh or args.history_repo:
        from _history import collect
        from _problem_sources import observe_bloom_tao_history
        bloom_tao_dates, bloom_tao_history = {}, []
        history = collect(args.history_repo, on_snapshot=observe_bloom_tao_history(bloom_tao_dates, bloom_tao_history))
        data = history['snapshots'][-1]
    elif args.summary:
        if history_path.exists():
            raise ValueError('Use --refresh to update the history and latest snapshot together.')
        data = parse_summary(args.summary.read_text(encoding='utf-8'))
    elif history_path.exists():
        history = json.loads(history_path.read_text(encoding='utf-8'))
        data = history['snapshots'][-1].copy()
        data.pop('geometry', None)
    else:
        data = json.loads((HERE / 'snapshot.json').read_text(encoding='utf-8'))
    validate(data)
    if history:
        for snapshot in history['snapshots']:
            validate(snapshot)
        # Compute all layouts with the same D3 renderer and one shared width scale.
        result = subprocess.run(['node', str(HERE / '_chart' / 'render.cjs'), '--history'],
                                input=json.dumps(history), text=True, capture_output=True, check=True)
        history = json.loads(result.stdout)
    svg = diagram(data)
    site = yaml.safe_load((HERE.parent.parent / '_config.yml').read_text(encoding='utf-8'))
    site_home = site['url'].rstrip('/') + site.get('baseurl', '').rstrip('/') + '/'
    canonical = site_home + 'sites/erdos/'
    analytics_id = site.get('google_analytics') or ''
    if analytics_id and not re.fullmatch(r'G-[A-Z0-9]+', analytics_id):
        raise ValueError('google_analytics must be a GA4 measurement ID or empty.')
    page_title = 'Erdős problems in the AI era — Sankey & History | Jason Willems'
    description = 'Explore recorded resolutions and formalized proofs over time, alongside AI model releases'
    structured_data = {
        '@context': 'https://schema.org', '@type': 'WebPage', '@id': canonical + '#webpage',
        'url': canonical, 'name': page_title, 'description': description, 'inLanguage': 'en',
        'author': {'@type': 'Person', 'name': 'Jason Willems', 'url': site_home},
        'isPartOf': {'@type': 'WebSite', 'name': 'Jason Willems', 'url': site_home},
        'about': {'@type': 'Thing', 'name': 'Erdős problems', 'url': 'https://www.erdosproblems.com/'},
        'isBasedOn': data['source'], 'citation': SOURCE,
    }
    analytics_config = {'measurementId': analytics_id, 'hostname': urlparse(site_home).hostname,
                        'pageTitle': page_title}
    def script_json(value):
        return json.dumps(value, ensure_ascii=False).replace('<', '\\u003c')
    releases = json.loads((HERE / 'model-releases.json').read_text(encoding='utf-8'))
    release_ids = set()
    for release in releases:
        datetime.strptime(release['date'], '%Y-%m-%d')
        if release['id'] in release_ids or not release['source'].startswith('https://'):
            raise ValueError('Model releases require unique IDs and HTTPS sources.')
        release_ids.add(release['id'])
    date = datetime.strptime(data['as_of'], '%Y-%m-%d').strftime('%B %d, %Y').replace(' 0', ' ')
    # Parse and validate everything before replacing any generated output.
    problems = {}
    outputs = [('diagram.svg', svg + '\n'),
               ('snapshot.json', json.dumps(data, indent=2, ensure_ascii=False) + '\n')]
    if history:
        outputs.append(('history.json', json.dumps(history, separators=(',', ':'), ensure_ascii=False) + '\n'))
        from _insights import matches
        from _problem_sources import SCHEMA_VERSION, collect as collect_problems
        from _trends import render as render_trends
        insights_path = HERE / 'insights.json'
        problems_path = HERE / 'problems.json'
        problems = json.loads(problems_path.read_text()) if problems_path.exists() else {}
        if args.refresh or args.history_repo:
            repo = args.history_repo or HERE / '_cache/upstream.git'
            problems = collect_problems(repo, data, bloom_tao_dates, bloom_tao_history, problems, refresh=args.refresh,
                                        repositories={'plasma': args.plasma_repo} if args.plasma_repo else {})
            outputs.append(('problems.json', json.dumps(problems, indent=2, ensure_ascii=False) + '\n'))
        fallback = None
        if problems.get('schema_version') != SCHEMA_VERSION:
            fallback = json.loads(insights_path.read_text()) if insights_path.exists() else None
            if fallback is None or not matches(fallback, history):
                raise ValueError('Run --refresh or --history-repo to build matching problem-level trends.')
        trends_page, insights = render_trends(fallback, releases, site_home, analytics_id, problems)
        if (args.refresh or args.history_repo) and not matches(insights, history):
            raise ValueError('Bloom–Tao trend dates do not match the Sankey snapshots')
        outputs.extend([
            ('insights.json', json.dumps(insights, separators=(',', ':')) + '\n'),
            ('trends/index.html', trends_page),
            ('d3.min.js', (HERE / '_chart/node_modules/d3/dist/d3.min.js').read_text()),
            ('D3-LICENSE.txt', (HERE / '_chart/node_modules/d3/LICENSE').read_text()),
            ('d3-sankey.min.js', (HERE / '_chart/node_modules/d3-sankey/dist/d3-sankey.min.js').read_text()),
            ('D3-SANKEY-LICENSE.txt', (HERE / '_chart/node_modules/d3-sankey/LICENSE').read_text()),
        ])
    grid_template = Template((HERE / '_problem_grid.html').read_text(encoding='utf-8')).substitute(date=date)
    grid_sources = [source for source in problems.get('sources', []) if source['id'] == 'bloom-tao' and source.get('history')]
    grid = subprocess.run(['node', str(HERE / '_chart' / 'render.cjs'), '--problem-grid'],
                          input=json.dumps(dict(html=grid_template, snapshot=data, sources=grid_sources)),
                          text=True, stdout=subprocess.PIPE, check=True).stdout
    from _shared import chrome, version_assets
    page = version_assets(Template((HERE / '_template.html').read_text(encoding='utf-8')).substitute(
        **chrome(site_home, 'snapshot'),
        total=f'{data["total"]:,}', date=date, iso_date=data['as_of'],
        resolved=f'{sum(data["statuses"][key] for key in ("proved", "disproved", "solved")):,}',
        solutions=f'{data["attributes"]["solutions"]:,}',
        resolved_lean=f'{sum(data["lean"].values()):,}',
        extra_lean=f'{data["attributes"]["solutions"] - sum(data["lean"].values()):,}',
        lean_total=cell(data["attributes"]["solutions"], data["total"]),
        other_total=cell(data["total"] - data["attributes"]["solutions"], data["total"]),
        diagram=svg, problem_grid=grid, cards=cards(data), rows=table(data),
        releases=script_json(releases), structured_data=script_json(structured_data),
        analytics_config=script_json(analytics_config), site_home=escape(site_home, quote=True),
        canonical=escape(canonical, quote=True), page_title=escape(page_title, quote=True),
        description=escape(description, quote=True),
        source_url=escape(data['source'], quote=True)))
    outputs.append(('index.html', page))
    for filename, content in outputs:
        destination = HERE / filename
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_suffix(destination.suffix + '.tmp')
        temporary.write_text(content, encoding='utf-8')
        temporary.replace(destination)
    print(f'Generated {data["total"]:,} problems, snapshot {data["as_of"]}' +
          (f', {len(history["snapshots"])} historical dates.' if history else '.'))


if __name__ == '__main__':
    main()
