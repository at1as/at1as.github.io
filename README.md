# Jason Willems - Personal Website

Personal website hosted at [jasonwillems.com](https://www.jasonwillems.com) and [at1as.github.io](https://at1as.github.io).

This site is built with [Jekyll](https://jekyllrb.com/) and hosted on GitHub Pages.

## Features

- Responsive design for all device sizes
- Interactive travel map showing places I’ve visited and called home
- Talks section for presentations and speaking engagements
- Blog with Markdown support for easy content creation

## Local Development

### Prerequisites

- Ruby (version 2.6.0 or higher recommended)
- RubyGems
- Bundler

### Installation

1. Clone the repository
   ```bash
   git clone https://github.com/at1as/at1as.github.io.git
   cd at1as.github.io
   ```

2. Install dependencies
   ```bash
   bundle config set --local path vendor/bundle
   bundle install
   ```

### Running the site locally

1. Start the Jekyll server
   ```bash
   make serve
   ```

2. Open your browser and navigate to http://localhost:4000

3. The `--livereload` option will automatically refresh the page when you make changes to the source files

### Troubleshooting

If an old local lockfile tries to load Bundler 1.17 and fails with an
`undefined method 'untaint'` error, update its Bundler version:

```bash
BUNDLE_VERSION=system bundle update --bundler
```

The Gemfile explicitly includes libraries that newer Ruby versions no longer
ship by default. Run `bundle install` after changing Ruby versions. `make serve`
also sets Ruby's external encoding to UTF-8 so non-ASCII filenames work even
when the shell's locale is not recognized.

If you encounter issues with the FFI gem, try:

```bash
# Configure FFI to use system libffi
bundle config build.ffi --enable-system-libffi
bundle update ffi
```

## Creating Content

### Blog Posts

Create new blog posts in the `_posts` directory with the format `YYYY-MM-DD-title.md`. Each post should include front matter:

```yaml
---
layout: post
title: "Your Post Title"
description: "A concise, specific summary for search results and social previews."
date: YYYY-MM-DD HH:MM:SS -0400
categories: [category1, category2]
tags: [tag1, tag2]
---

Your post content in Markdown format.
```

Only posts committed and unchanged in Git's current `HEAD` are eligible for
publication. New, staged and locally edited posts stay out of builds until
committed. Set `visible: false` to keep a committed draft off the website.
Anyone with repository access can still read the source. Omit that key or
set it to `true` when the post is ready. These checks run before
Jekyll generates pages, archives, navigation, the sitemap and RSS.

`make serve` prints direct preview URLs for these drafts. Previews are marked
`noindex`. Add `preview_in_blog: true` to list a draft on the first local blog
page during development. This flag has no effect in production. Jekyll also supports `published: false`, which requires
`--unpublished` for local previews. Files without front matter are skipped
with a warning. Run builds from a Git checkout so the commit can be verified.

For a custom social preview, add an `image` block with a local `path`, descriptive
`alt` text and optional pixel `width` and `height`. Choose a representative landscape
image at least 1200 pixels wide when available. Pages without an image use the
square profile photo and a compact X card. The fallback never supplies dimensions
or alt text for custom images.

Both post layouts include `_includes/post-subscribe.html`. Keep `twitter.username`
and `author.twitter` in `_config.yml` in sync. Buttondown receives the post path as
`metadata__source`. The RSS 2.0 feed at `/feed.xml` includes the ten most recent
public posts.

For optional **Related reading**, add an entry to `_data/related_reading.yml`
using the essay's filename without `.md`. Pick up to three links that add
something beyond the article and its Previous/Next links. Use `post` with the
destination filename (also without `.md`) so Jekyll resolves the published URL
and title. Use `project` with a URL and `title` for interactive work. A shorter
`title` can also override an essay's link text. Unavailable posts are skipped.

### Talks

Add new talks directly to the `talks.html` file or create a collection in the `_talks` directory.

## AWS to Azure migration guide

Filter GA4 by page path starting with `/aws-azure-migration-guide/`. The guide
uses the existing Google tag. For [content selections](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#select_content),
compare `link_placement` to see how readers reached the same chapter.

| Reader action | Event | Detail |
| --- | --- | --- |
| Opened a chapter, overview, section or RSS | `select_content` | `content_type` is `guide_chapter`, `guide_overview`, `guide_section` or `rss`. `content_id` is the path or section ID. |
| Saw at least half of the signup panel | `guide_cta_view` | Once per chapter page load |
| Followed a link back to the main site | `site_visit` | `source_project = aws-azure-migration-guide` |
| Opened X or another external link | `click` | `link_id = chapter-follow-x` for X |
| Started or submitted the email form | `form_start` or `form_submit` | `form_id = chapter-newsletter` |

The last two rows use [Enhanced Measurement](https://support.google.com/analytics/answer/9216061).
Use Buttondown for confirmed subscriptions. After a production build, run
`node scripts/test-migration-guide.cjs` with Chrome and Playwright to check
reading times and event payloads offline.

## Media Database demo

The exporter renders a curated catalog with the sibling [Media-Database](https://github.com/at1as/Media-Database)
checkout's `SiteGenerator.build_site`. Change shared pages, filters and detail links
there. This repo handles selection, JPEG conversion, local path removal and hosting metadata.
Use the sibling Python 3.11+ environment with its dependencies, ImageMagick
(`magick`) and `rsvg-convert`. From this repo, run the synthetic tests and then
preview an export in a separate directory.

```sh
../Media-Database/mediadb/bin/python -B scripts/test_export_mediadatabase_demo.py
../Media-Database/mediadb/bin/python -B scripts/export_mediadatabase_demo.py --dest /tmp/mediadatabase-preview
```

The second command reads local catalogs and cached posters. Review the selected
titles, file names and images before publishing. Omit `--dest` to refresh
`sites/mediadatabase/`. The exporter stages and validates both `output/` and
`resources/` before replacing the directory in a single atomic exchange.
Replacing an existing demo requires a macOS or Linux filesystem that supports
directory exchange. An unsupported filesystem leaves the existing demo in place.
The script never commits or deploys. The sitemap and project link checks
include Insights when the page exists in the snapshot.

## Kurzweil Scorecard

`sites/kurzweil/` is a generated static copy of the [Kurzweil Scorecard](https://github.com/at1as/kurzweil-scorecard). That repository is the source of truth for the application, research and export tooling; this directory is not a submodule.

To update it, commit changes in the source repository, run its `npm run export:site` and `npm run test:export`, then use `npm run export:copy -- --write` from that source checkout. Follow its [export guide](https://github.com/at1as/kurzweil-scorecard/blob/main/docs/STATIC_EXPORT.md) for the full verification and copy process. Do not edit the generated files here. The export manifest protects against replacing a locally edited copy.

Review the export and `sites/index.html` link on a dedicated branch, record the source commit SHA in the hosting commit message, and build this Jekyll site before pushing. Include only the intended site files, leaving unrelated local work out of the commit.

Jekyll generates compatibility pages for the retired v0.3 prediction URLs from the archived release data. They open the matching evidence drawer, use the surviving record for merged predictions, and carry forward the old reading selection. The redirect files live in the build output so copying a new Scorecard export does not remove them.

## Analytics

The shared Jekyll tag runs only on the production HTTPS origin. To compare
reader actions by article, use GA4's page path and these events.

| Reader action | Event | Filter or detail |
| --- | --- | --- |
| Saw at least half of the post CTA | `post_cta_view` | Once per page load |
| Clicked a share link or copied the article URL | `share` | `method` is `X`, `LinkedIn`, `email` or `copy_link`. `content_type` is `article` and `item_id` is the article path. |
| Opened the X profile from a post | `click` | `link_id = post-follow-x` |
| Started or submitted the newsletter form | `form_start` or `form_submit` | `form_id = post-newsletter` |
| Chose an essay, project or RSS feed | `select_content` | `content_type` is `post`, `project` or `rss`. `content_id` is the destination path. |

Count only `share` events when comparing methods. GA4 can also record an
outbound `click` on the same link. X, LinkedIn and email indicate intent to
share. Copy link counts only successful clipboard writes.

Keep outbound clicks and form interactions enabled in [GA4 Enhanced Measurement](https://support.google.com/analytics/answer/9216061).
Those events are automatic. Register event-scoped custom dimensions for parameters
such as `form_id` if needed in reports. The custom events never read form values.
Use Buttondown for confirmed subscriptions. A profile click measures interest only.

### Exported sites

Kurzweil Scorecard and What If I Joined include the `G-Q5N6H3PVG2` tag in their
source-app layouts. Their exports load it only at their production URLs on
`www.jasonwillems.com`; local previews remain untracked. Enhanced Measurement remains
enabled on the shared stream and handles client navigation. Calculator values are
not added to analytics or URLs. Do not inject another tag or SPA page-view handler
here: edit the corresponding source repo and re-export the generated files.

### Clicks back to the main site

Filter GA4 by `site_visit` to compare return clicks from AMT Calculator, Can You
Eyeball It?, Erdős, Fusion, Math Frontiers, Media Database, Model Names and What If I Joined.
Use `source_project` for the project slug and `link_placement` for the header,
footer, breadcrumb, ribbon or content. Register these parameters as
[event-scoped custom dimensions](https://support.google.com/analytics/answer/14239696)
if missing. Use `link_url` to separate the homepage, blog, essays and Projects
directory. `link_text` identifies the label. Erdős keeps its original
`link_location` values. For arrivals, check destination page views with the
project page as the referrer.

Mark return links with `data-site-link="header"` or the corresponding placement
in the source template. Load [project-links.js](assets/js/project-links.js)
as a module alongside the existing Google tag. It records ordinary, keyboard
and middle clicks only on the production site and omits destination queries
and fragments. Kurzweil manages its own blog clicks in the source app.

After a production build, run `node scripts/test-project-links.cjs` and
`node scripts/test-post-sharing.cjs` with Chrome and the Node `playwright`
package available. Both tests use local files and intercept external requests.
To use a separate Playwright
installation, set `NODE_PATH` to its `node_modules` directory.

### Can You Eyeball It?

The game lives at [`/sites/eyeball-it/`](sites/eyeball-it/). The original
`/sites/eyeball/` URL redirects there, preserving query parameters and fragments.
The static game uses the shared Google tag on the production origin only.
Compare `eyeball_round_start` and `eyeball_round_complete` by `play_mode` to
see how many daily rounds, extra sets, replays and category quizzes players start and finish.
The daily round starts on the first game interaction. Choosing another five
or replaying a set starts the next round. The fifth scored answer completes it.
Category quizzes use `play_mode=category` and `category_name` and finish on the
sixth scored answer. Resuming a quiz keeps its score and sends no new start event.

Use `round_number` to count distinct sets within a page load. The daily set is
1 and a replay keeps the same number. Each `eyeball_challenge_complete` event
includes `challenge_name`. Practice uses `play_mode=practice` and has no round
number or round events. The game sends no guesses or scores. Run
`node scripts/test-eyeball.cjs` to check gameplay and analytics offline.

## Sitemap and search metadata

The main site serves Inter from `assets/fonts/` and uses the small SVG icon sprite
in `assets/images/icons/ui.svg` through `_includes/icon.html`. Keep the adjacent
Inter and Font Awesome licenses when updating those assets. The homepage uses
optimized WebP copies; the original images remain available for existing links.

The root `sitemap.xml` includes Jekyll content plus canonical directory-index pages
from the static apps registered in `_data/static_sitemaps.json`. List any additional
public HTML filenames in the app's `pages` array, relative to its root. New prediction pages
are picked up on each Jekyll build, including future copied exports. Exclude redirects
and error pages in that configuration. Do not list filtered URLs, evidence JSON,
research downloads, Next route payloads or asset files. Keep generated app files intact.

Build with `JEKYLL_ENV=production bundle exec jekyll build`, then run `make check-seo`.
Python 3.9+ is the only extra requirement; the checker uses the standard library. CI runs
it on pull requests and before publishing. `make check-seo` also runs metadata parser
regression tests. The checker inspects every sitemap target, then validates the main Jekyll
pages and all registered static apps. Checks include coverage, canonical agreement,
robots, document structure, headings, distinct titles/descriptions, social metadata,
main-site internal links, RSS discovery and item URLs, post follow links, and
article/breadcrumb JSON-LD. Paginated blog archives share their description while
keeping distinct titles and self-referencing canonicals.
No build timestamps are added as `lastmod`; only actual content dates should be used.

`jekyll-seo-tag` 2.9.1 supplies both Twitter and Open Graph descriptions on one
meta element. The checker reads both its `name` and `property` attributes while
still rejecting duplicate tags. Let the plugin generate these descriptions;
adding another Twitter description in the shared header creates a duplicate.

Give each page and post an explicit `description` in its front matter. The checker
uses 180 characters as an editorial budget; Google chooses its own snippet length
and may use text from the page instead. See Google's [SEO starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide).
Use `hidden: true` for unlisted posts that should remain accessible in production,
including redirects. The shared header adds `noindex, follow`, and the sitemap
and post navigation omit them. Use `noindex: true` and `sitemap: false`
for accessible placeholders or error pages. Remove both when a chapter is ready
to appear in search. These flags leave the content accessible at its URL.

Edit app metadata in its source repo and re-export. `robots.txt` advertises both
`sitemap.xml` and `games-sitemap.xml` and permits scripts and styles needed for
rendering. Use Search Console to check which pages Google has crawled and indexed.

## Deployment

The Pages workflow builds and deploys on pushes to `master`. Push a reviewed change branch and merge it into `master` to publish; pushing the branch alone does not deploy the site.
Pull requests run the same production build and SEO checks without deploying.
