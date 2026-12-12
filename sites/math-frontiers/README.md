# The frontiers of mathematics

A static explorer at `/sites/math-frontiers/`, published by the repository’s Jekyll workflow. The charts and source tables work from local files. No npm packages are required.

## Edit and verify

Edit `data.json` for milestones, evidence, sources and explanatory copy. Set `updated` when content changes. Set `reviewed` after checking the collection’s sources. Only the latter appears in the header. A problem can have a separate review date.

`_template.html` holds the page structure and metadata. The generator builds the tables, embeds the data and versions the CSS and JavaScript URLs. `_render.cjs` uses the same `model.js` and `view.js` functions as the interactive explorer. Regenerate and commit `index.html` after changing any inputs, including `styles.css` or `explorer.js`.

Run from the repository root with Python 3 and a modern Node.js version (tested with Node 20).

```sh
python3 sites/math-frontiers/_generate.py
node sites/math-frontiers/_test.cjs
JEKYLL_ENV=production bundle exec ruby -E UTF-8 -S jekyll build
make check-seo
```

Preview with `make serve` and visit `/sites/math-frontiers/`. A fragment such as `#matrix` selects a question. The initial prime-gap chart and all source tables remain readable with JavaScript disabled.

## Interaction checks

- Switch **Include preprints & reports** off and on for each question. Check the overview, captions, evidence labels and chart. The source tables and JSON download always include every milestone.
- Hover or focus a chart marker. Enter and Space select it, and Escape dismisses the tooltip. Check that overlapping points remain selectable in the recent preprint inset on narrow screens. The slider advances one milestone at a time.
- Toggle **Highlight AI contributions** and reload. The choice persists under `math-frontiers:highlight-ai` when local storage is available. Purple rings identify documented AI contributions independently of evidence color.
- Try both Riemann tabs with the arrow keys, Home and End. Check the matrix zoom and select an out-of-range milestone to return to full scale. Select an order in the Hadamard grid and check the highlighted cell and status.

## Editorial conventions

Use calendar dates and steps between selected records. A point can use the manuscript or announcement date even if the paper was published later. Labels describe the evidence at review time. The odd-perfect-number chart uses publication years and a dated presentation. Keep the undated extension on Ochem’s project page in the notes.

- **Prime gaps.** Preserve the difference between an upper bound on the smallest recurring gap and a proof of the twin prime conjecture. Record assumptions left in partial Lean proofs.
- **Riemann hypothesis.** A proportion tending to 100% could allow exceptions. The certified theorem places every nontrivial zero on the line. Keep the same proof and verification sources in both views.
- **Matrix multiplication.** Keep the two sides of the exponent range distinct. The November preprint claims equality. The independent Lean audit covers division-free arithmetic programs and excludes the paper’s separate per-size gate count.
- **Ramsey numbers.** Plot the range of possible integer values. Source the lower bound separately when an upper-bound paper relies on an earlier construction.
- **Hadamard matrices.** The grid covers 500 orders through 2,000. Independent checks of the twelve constructions announced in 2026 settle those cases. The conjecture extends to all positive multiples of four.
