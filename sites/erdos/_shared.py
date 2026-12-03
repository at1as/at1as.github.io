"""Shared navigation and page header for the two explorer views."""
from html import escape
from hashlib import sha256
from pathlib import Path
import re
from string import Template

HERE = Path(__file__).parent


def version_assets(html):
    """Refresh first-party styles and controls when generated pages change."""
    def version(match):
        url = match[1]
        digest = sha256((HERE / Path(url).name).read_bytes()).hexdigest()[:12]
        return f'"{url}?v={digest}"'
    return re.sub(r'"((?:\.\./)?(?:styles\.css|trends\.css|analytics\.js|timeline\.js|sankey\.js|trends\.js|trends-data\.js|trends-charts\.js|source-comparison\.js|source-picker\.js|problem-grid\.js))"', version, html)


def chrome(site_home, view):
    root = './' if view == 'snapshot' else '../'
    values = dict(site_home=escape(site_home, quote=True), snapshot_href=root,
                  trends_href=root + 'trends/',
                  methodology_href='#methodology' if view == 'trends' else root + 'trends/#methodology',
                  snapshot_current=' aria-current="page"' if view == 'snapshot' else '',
                  trends_current=' aria-current="page"' if view == 'trends' else '',
                  source_select_id='snapshot-source' if view == 'snapshot' else 'problem-source',
                  source_control_attributes=' id="snapshot-source-control" hidden' if view == 'snapshot' else '')
    return dict(trends_href=values['trends_href'], methodology_href=values['methodology_href'],
                social_image=site_home + 'sites/erdos/share-card.png?v=' + sha256((HERE / 'share-card.png').read_bytes()).hexdigest()[:12],
                social_alt='Erdős problems in the AI era: recorded resolutions, proofs checked in Lean, and changes over time.',
                visualization_source='https://github.com/at1as/at1as.github.io/tree/master/sites/erdos',
                **{key: Template((HERE / filename).read_text()).substitute(values)
            for key, filename in [('site_navigation', '_navigation.html'), ('source_picker', '_source_picker.html'),
                                  ('explorer_header', '_explorer_header.html')]})
