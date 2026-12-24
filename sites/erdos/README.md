# Erdős problems Sankey and history

Subsite at `/sites/erdos/`, published by the repository's existing Jekyll / GitHub Pages workflow. It includes a compact date slider, date picker, play/pause, and 1× / 2× / 4× / 8× / 16× / 32× playback. Every selection updates the diagram, problem count, browser title, attribute cards, text table, source revision, and SVG download. In the table, problem counts show their percentage of all problems; Lean columns show their percentage within that status. Percentages are rounded to one decimal place; an empty status has no within-status percentage.

The **Changes over time** view at `/sites/erdos/trends/` adds a D3 rate chart with model-release references, monthly change decomposition, problem-level evidence, the Lean formalization backlog, and equal-window comparisons around releases. Its default charts, monthly totals, and recent problem records are generated as HTML/SVG so they remain available without browser JavaScript. Charts precede the detailed problem records; the recent-changes link and chart controls jump directly to those records.

Both views have a **Source** selector. Bloom–Tao is the default and supplies the detailed Sankey breakdown and catalog attributes. Other selections build the Snapshot chart, playback, and table from the resolution and Lean histories in `problems.json`. On Trends, the selection also controls the metrics, release comparisons, historical problem records, and current lookup. Combined counts a problem once if any selected source marks it resolved and includes a Lean solution if any selected source records one.

When fresh data loads, the Trends summary, history dates, reconciliation, and month selector update from the same dataset as the charts. Selecting a model-release marker moves keyboard focus to the comparison selector.

The visible **What changed** section defaults to the latest rate window and reports both transition counts and distinct problem counts. Clicking/tapping a rate point, pressing Enter after inspecting with the arrow keys, or using **View these changes** shows the exact gains behind that point, with links to current problem pages and immutable revision comparisons. Monthly selections include gains, losses, additions, and removals. **Methodology** opens the readable counting explanation at `/sites/erdos/trends/#methodology`; raw JSON and the visualization source have separate links.

Both views share the page container, header, tabs, source link, and responsive spacing. `_shared.py` renders `_navigation.html` and `_explorer_header.html` for both routes; their common layout lives in `styles.css`. Navigation uses the canonical page paths, and first-party assets carry content versions. Old page links with a version parameter still open the destination. The shared source picker removes that parameter from the address while preserving the source selection and fragment.

The problem grid below the Sankey shows the resolved share for each range of 100 problem numbers. Select a range to see its exact count and open individual problem pages. **View as of** offers the first snapshot, the last recorded snapshot in each month, and the latest snapshot. It follows the source selector, date slider, and playback. The grid checks that its counts match the selected Sankey. On dates with duplicate catalog entries, a number can appear more than once. The latest grid is included in the generated HTML, followed by the status table.

The snapshot begins with total problems, resolved problems, and Lean solutions, all synchronized with the selected date. Short definitions, supplementary attributes, and source notes use native expandable sections. The AI-attribution caveat stays visible. The header and footer have dark links back to Jason’s site. On smaller screens, the diagram and tables scroll inside their own keyboard-focusable regions; the surrounding page fits the viewport.

**Include percentages**, on by default, adds each Sankey count’s share of all problems in the selected snapshot. Percentages follow date changes and playback, and the SVG download preserves the selected display. The toggle also works on the saved chart if history cannot load.

A compact bar keeps Play/Pause, the current snapshot date, and speed visible whenever the original controls scroll above the viewport and the chart is in view. It is available before playback starts and after pausing, and hides outside the chart. Playback defaults to 16×. The diagram keeps its full size.

[D3 Sankey](https://github.com/d3/d3-sankey) computes all layouts at generation time using one shared count-to-pixel scale. Browser JavaScript animates those precomputed layouts. All chart assets and historical data are served locally; the visualization needs no CDN, live GitHub requests, API credentials, or application server. The production page also loads Google Analytics. Without JavaScript, the latest diagram, cards, table, and SVG download remain available.

## Update the data

The generator requires Git, Python 3, PyYAML, and Node.js (20.19+ on 20.x, 22.12+ on 22.x, or 24+). Install the generator and test dependencies once from the repository root. Use a Python virtual environment if needed.

```sh
python3 -m pip install -r sites/erdos/_requirements.txt
npm ci --ignore-scripts --prefix sites/erdos/_chart
```

Refresh all historical snapshots and the latest page together:

```sh
python3 sites/erdos/_generate.py --refresh
```

The first run clones the public data repositories into the ignored `sites/erdos/_cache/upstream.git` and `sites/erdos/_cache/plasma.git`. Subsequent runs fetch their history. The generator reads data only and never executes upstream scripts. Review and publish the generated files through the normal GitHub Pages workflow. No scheduled task is enabled.

To rebuild from the saved history without network access:

```sh
python3 sites/erdos/_generate.py
```

To import from an existing local bare clone:

```sh
python3 sites/erdos/_generate.py --history-repo /path/to/erdosproblems.git
```

An offline import reuses the saved secondary-source records. To refresh Plasma from an already-fetched bare clone, pass `--plasma-repo /path/to/plasma.git` alongside `--history-repo`. Secondary-source adapters are registered in `SECONDARY_SOURCES` in `_problem_sources.py`. Each returns source metadata and records keyed by problem number. Add or remove an adapter and run an import to update the options in the browser.

`history.json`, `snapshot.json`, `index.html`, `diagram.svg`, `insights.json`, `problems.json`, `trends/index.html`, and the local D3 scripts and licenses are generated. Edit `_template.html` and `styles.css` for the Snapshot page, `timeline.js` for its controls, and `_history.py` for extraction. `sankey.js` provides the shared Sankey renderer for the browser and the build. Trends uses `_trends_template.html`, `trends.css`, `trends.js`, `trends-charts.js`, and `source-comparison.js`. Jekyll ignores the underscore-prefixed tools and dependency directory. Git ignores cached source data and `node_modules`.

Both refresh commands write the source histories and current per-problem records to `problems.json`. Trends recalculates from that file in the browser, so replacing it updates the interactive view. Offline generation uses the same file to rebuild the static Bloom–Tao charts and the `insights.json` compatibility export. The refresh pipeline also updates the separate Bloom–Tao Sankey snapshots and validates its selected commits before replacing output files.

On each refresh, the latest YAML counts must match the generated summary at the fetched branch head. The importer reads `STATISTICS.md` when present and falls back to the inline summary in older `README.md` revisions. A missing, malformed, or mismatched summary stops the refresh before replacing output files. `history.json` records the immutable `summary_source` used for this check. Standalone imports without an existing history accept `--summary FILE` (`--readme FILE` remains an alias) for either summary format.

The importer also replays each catalog’s history and checks the last revision and flags against the lookup records by problem number. In Trends, **Resolved by one** includes the two single-catalog groups. **Opposite answers** lists problems both catalogs count as resolved where one records a proof and the other a disproof. Status links open the pinned row or problem page. Compare the exact statements before interpreting a difference as a mathematical conflict.

## What the trend charts measure

`trends-data.js` matches problem numbers across each pair of selected observations. For resolved status, Lean solutions, and Lean statements, it separates four types of change: an existing entry gains or loses the property, and a qualifying entry is added or removed. A switch from proved to disproved remains within the resolved group and is not a gain. Lean status can change independently of informal resolution. Duplicate IDs in either snapshot are excluded from identity matching; any residual count change is shown as an unmatched-row adjustment. All five components reconcile to the aggregate change for every interval and every monthly total.

Each catalog's first usable observation is its opening balance. Combined starts at the earliest baseline and carries each catalog's most recent state forward. A later catalog's first snapshot contributes to totals. Any additional qualifying problems appear as “From catalog baseline” in the monthly chart and table. That contribution is excluded from pace and release counts. Release comparisons that span a new catalog's baseline show counts without rates. A complete release comparison also requires data from each catalog that reports the metric through the end of the window. Plasma does not report a catalog-wide count of Lean statements. Combined gets that metric from Bloom–Tao.

- **Pace:** existing-entry gains divided by elapsed calendar days. For a selected trailing window, the baseline is the last saved snapshot on or before the intended start; the readout and evidence section show the actual boundaries, duration, and event count. Initial points without a full trailing window are omitted. No interpolation invents extra events. Widely spaced snapshots are shaded; these can include unchanged days as well as skipped revisions, rather than necessarily missing observations.
- **Monthly composition:** events are assigned to the first saved snapshot observing them. The first and last months are marked partial. Selecting a bar exposes the underlying problem numbers, observation intervals, and source revision comparisons. Counts are transition events, so a problem can contribute more than once after losing and regaining a status.
- **Formalization backlog:** resolved total minus Lean solutions within the resolved group. Coverage uses the resolved total as denominator; it excludes Lean solutions whose informal status is unresolved.
- **Release windows:** the 30 UTC dates in `[release − 30 days, release)` and `[release, release + 30 days)`, using release dates rather than launch times. Gains count definitely inside a window only if their entire snapshot interval is contained in it (`interval.start >= start` and `interval.end < end`). A boundary-spanning interval contributes only to the possible upper count; a snapshot on a boundary date is still ambiguous because dates do not locate a transition within that day. The UI links the uncertain intervals to source revisions. A complete window requires a snapshot before its starting date and one on or after its ending date. Incomplete or uncertain windows have no exact rate; a multiplier requires two complete, unambiguous windows and a nonzero preceding count. Bounds cover captured transitions only: they neither estimate missed changes nor imply model attribution. An uncertain transition can contribute to both upper counts, so those counts must not be added. Different releases’ windows overlap.

These are rates of **recorded database changes**, not verified discovery dates or model contributions. Additions, corrections, missing snapshots, and transitions that appear and disappear between snapshots limit interpretation. Model release dates provide context; the status data does not consistently record which model helped. `trends-data.js` contains the calculations shared by the browser, the static renderer, and tests.

`problems.json` stores each source's `status`, `lean_statement`, `lean_solution`, and `evidence` per problem. A `null` Lean flag means the source does not supply it. Plasma's accepted outcomes use the shared status names, such as `proved`, `disproved`, `solved`, and `independent`.

Each evidence entry has a `kind`, `url`, and claim `scope`. Kinds include `lean_proof`, `formalization`, `paper`, `preprint`, `verification_record`, and `claim`. A GitHub permalink carries its commit in `revision`. When available, `record_url` links to the pinned catalog claim, `date` comes from the artifact citation or claim, and `verification` records the upstream labels applicable to the entry. A `lean` label reflects catalog-reported verification. Plasma can list a formalization link on a claim it accepted on other grounds. Only accepted claims with the `formalized` tag contribute to Lean coverage, and they must jointly cover the problem. Bloom–Tao's reproduction notes carry an `unspecified` scope when there is no structured scope. An empty array means the importer found no proof citation in that source's data.

The top-level `sources` array stores each catalog's website, repository, UTC GitHub creation timestamp, review policy, dataset license and SPDX identifier, pinned snapshot URL and revision, available metrics, and resolved statuses. A new adapter can supply the same metadata, per-problem records, and observations to join by number.

Each source also has a `history` of dated, commit-pinned observations. The first lists every problem present at import. Later `changes` replace the metric flags for the affected problem number, with `null` for removals. For example, `{"32":[["statements"]]}` means one row with a Lean statement, and `{"32":[[]]}` means one row without any tracked flags. Separate row lists preserve historical duplicates. State observations support Lean additions, reversals, and membership changes alongside terminal dates.

`terminal_by` is the first snapshot date for entries already terminal at the baseline. `terminal_on` is the first observation of the current terminal period for later entries. `terminal_commit` pins that catalog observation. Terminal statuses include `proved`, `disproved`, `solved`, `not_provable`, `not_disprovable`, and `independent`. Bloom–Tao uses the saved snapshots and Plasma uses public main-branch commits.

## Model release annotations

`model-releases.json` stores public Claude, OpenAI, and Google Gemini releases with official sources, provider tags, and a `featured` flag. By default, the Snapshot rail and Trends pace chart highlight `featured` frontier releases (including recent contributing Gemini 4 releases, Claude Fable 5.2, and GPT-6.2) to keep markers readable; every release remains selectable in the release dropdown and via the Trends **Releases: Major / All** toggle. When a release is within 30 days of the last Trends snapshot, the pace chart can mark its date beyond the recorded series and shades the selected release's 30-day before/after windows.

Hover or keyboard-focus a marker for its model and date. Select a marker or use the release picker to pause playback and show the first recorded snapshot on or after release. If there is a gap, the annotation identifies the actual snapshot shown. The markers use two compact rows, with stems connecting them to their positions on the slider.

The slider steps through recorded snapshots. Marker positions interpolate between the surrounding snapshot indices. To add or correct a release, edit `model-releases.json`, include an official date source, and rerun `_generate.py`. The generator embeds the list in both pages.

## Discovery and analytics

Both generated pages include descriptive titles, descriptions, canonical URLs, Open Graph and Twitter large-image card metadata, and WebPage JSON-LD with author and upstream source attribution. The charts and data tables are present in the initial HTML. `_data/static_sitemaps.json` registers both routes for the root sitemap and its SEO checks; `robots.txt` allows them and advertises that sitemap.

The shared 1200 × 630 `share-card.png` uses evergreen copy and a schematic flow without numeric claims. Edit `share-card.svg`, render it with `rsvg-convert --output sites/erdos/share-card.png sites/erdos/share-card.svg`, then run the generator. The image URL includes a content hash to refresh cached artwork. The production SEO check verifies crawler-visible metadata, image dimensions, file format, size, alt text, and crawler access for all four featured sites.

The generator reads the production URL and GA4 measurement ID from the root `_config.yml`. Rerun it after changing those settings. `analytics.js` loads the [Google tag](https://developers.google.com/tag-platform/gtagjs) on the HTTPS production hostname (with or without `www`) only, so localhost and preview hosts do not affect reporting. It sends the [default pageview](https://developers.google.com/analytics/devguides/collection/ga4/views) once, retains campaign parameters, and uses a stable page title. Moving the slider or playing the timeline does not send additional pageviews.

The shared [project link tracker](../../assets/js/project-links.js) sends `site_visit` for marked links back to Jason’s site, including the breadcrumb, blog, footer credit and calls to action. It preserves `link_location` and `link_url` and adds `source_project`, `link_placement` and `link_text`. Navigation does not wait on analytics. Automated tests simulate the tag queue without sending test traffic to Google.

## Source consistency and historical coverage

The Sankey uses [`teorth/erdosproblems`](https://github.com/teorth/erdosproblems). Its history comes from `data/problems.yaml` on the `main` branch's first-parent history. Each slider step is the latest valid data revision on a recorded UTC date, with an immutable commit URL and its timestamp. The slider advances through **recorded snapshots**, not uniformly spaced calendar days. It does not invent values for missing dates. Playback interpolates chart geometry between snapshots; displayed counts remain actual recorded integers.

On October 6, 2026, upstream [moved its summary counts to `STATISTICS.md`](https://github.com/teorth/erdosproblems/blob/main/STATISTICS.md) and [froze its displayed progress chart](https://github.com/teorth/erdosproblems#progress), following erdosproblems.com's change in how it presents problem statuses. The underlying YAML, per-problem table, and statistics CSV remain active. This independent visualization continues to use the YAML history and verifies its latest counts against the relocated summary; it does not use the frozen chart as a data source.

Coverage begins **September 3, 2025**, after the initial import and broad “solved” category were replaced by the more detailed status categories. The preceding two days also contain the invalid status `solprovedved`. Read the current Bloom–Tao totals from `snapshot.json` and each catalog’s cutoff from `problems.json`. Combined carries the earlier source forward when the two end dates differ. Historical counts reflect additions and corrections as well as mathematical progress.

Counting follows the current upstream `scripts/generate_readme.py` and `primitive_states` logic from `scripts/derive_status.py`:

- Prefer `informal_status.state` and `formal_status.state`; fall back to splitting historical combined states such as `proved (Lean)`.
- Keep proved, disproved, otherwise solved, and the seven unresolved categories separate. In particular, **independent is not added to otherwise solved**. The upstream `statistics_history.csv` uses a different grouping and lacks some required breakdowns, so it is not used.
- Count Lean solutions by formal status and statement formalization by `formalized.state == yes`. In YAML snapshots, the three counts in `lean` and the seven counts in `unresolved_lean` must sum to `attributes.solutions`. Summary-only imports lack the seven-way breakdown.
- Use the same prize, OEIS, comment, multiplicity, and A387000 threshold rules as the current upstream summary generator. Count every source row as that generator does; historical duplicate problem IDs are disclosed in `duplicate_problem_numbers`, not silently deduplicated.
- Reject unknown status labels and malformed YAML. Try an earlier valid data revision from the same date, otherwise omit the date. `omitted_revisions` records every rejection. For example, some January/February 2026 revisions use the invalid state `proven`; it is not silently mapped to `proved`.
- Require each displayed status partition to sum to its total and each Lean subdivision to fit its parent. If the newest upstream data cannot be validated, stop without replacing the saved history.

`history.json` records the source branch head, retrieval time, sampling rule, omitted revisions, per-snapshot source commits, and all raw aggregate counts. “Source revision” opens the historical YAML. Category links intentionally open today's interactive database and may show different counts.

## Validation

```sh
python3 -B sites/erdos/_history_test.py
python3 -B sites/erdos/_insights_test.py
python3 -B sites/erdos/_problem_sources_test.py
npm test --prefix sites/erdos/_chart
bundle exec ruby -E UTF-8 -S jekyll build
```

Tests cover both summary formats and rejection of missing or mismatched summaries, historical counting rules, legacy/primitive status migration, overlaps, invalid states, duplicate rows, conservation and common scale across every saved date, controls, pause/replay/end behavior, reduced motion, selected-date export, failed-load recovery, release placement across date gaps, release selection, marker hit-target separation, SEO metadata, analytics initialization, preview exclusion, and links back to the main site.

Trend checks also reconcile every interval/month to the Sankey source, distinguish imports from state changes, exercise duplicate IDs, verify elapsed-time rates and release-window boundaries, and run the actual D3 renderer and interactive controls in JSDOM. Regression checks cover fresh data with cached HTML, month rollover, and keyboard focus after release selection. D3 is pinned to 7.9.0 and its ISC license is copied alongside the local browser bundle.

## Attribution

The [Bloom–Tao catalog](https://github.com/teorth/erdosproblems) credits the Erdős problems database contributors and maintainers Thomas Bloom and Terence Tao under [Apache 2.0](https://github.com/teorth/erdosproblems/blob/main/LICENSE). The [Plasma catalog](https://github.com/plasma-ai/erdos) provides its problem pages and claims under [CC BY 4.0](https://github.com/plasma-ai/erdos/blob/main/LICENSE-CC-BY-4.0). This explorer normalizes the status labels and aggregates the two histories by problem number.

Visualization by Jason Willems; composition based on the reference image he supplied. This is an independent visualization, not an official project page. D3 Sankey and its dependencies retain their licenses through their pinned npm packages. Attribution and the selected source/date are also embedded in downloaded SVG metadata.
