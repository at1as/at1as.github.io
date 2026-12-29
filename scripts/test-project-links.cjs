// Run against a production Jekyll build. Every browser request stays local.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const build = path.resolve(process.argv[2] || '_site');
const origin = 'https://www.jasonwillems.com';
const pages = {
  'amtcalculator/': 5,
  'erdos/': 5,
  'erdos/trends/': 4,
  'eyeball-it/': 1,
  'fusion/': 3,
  'math-frontiers/': 5,
  'mediadatabase/output/': 1,
  'mediadatabase/output/about.html': 2,
  'mediadatabase/output/live-music.html': 1,
  'mediadatabase/output/series.html': 1,
  'mediadatabase/output/standup.html': 1,
  'model-names/': 6,
  'what-if-i-joined/': 3,
  'what-if-i-joined/methodology/': 3,
  'what-if-i-joined/privacy/': 3,
};
const insights = 'mediadatabase/output/insights.html';
if (fs.existsSync(path.join(build, 'sites', insights))) pages[insights] = 1;

test('project return links use the existing tag exactly once per activation', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://www.googletagmanager.com') {
      return route.fulfill({ contentType: 'application/javascript', body: '/* offline */' });
    }
    if (url.origin !== origin) return route.abort();
    const file = path.join(build, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    // Some exports load the link listener asynchronously, after configuring GA.
    // Signal readiness only after the site's own module has actually run.
    if (url.pathname === '/assets/js/project-links.js') {
      return route.fulfill({
        contentType: 'application/javascript',
        body: fs.readFileSync(file, 'utf8') + '\nwindow.projectLinksTestReady = true;'
      });
    }
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });

  for (const [route, expected] of Object.entries(pages)) {
    await t.test(route, async () => {
      await page.goto(`${origin}/sites/${route}?q=private#fragment`);
      await page.waitForFunction(() => window.projectLinksTestReady && window.dataLayer?.some(call => call[0] === 'config'));
      const { links, events, configs } = await page.evaluate(() => {
        // Same-origin blob downloads aren't navigations to the main site.
        const links = Array.from(document.links).filter(link =>
          link.protocol === location.protocol && link.origin === location.origin &&
          (link.pathname === '/sites/' || !link.pathname.startsWith('/sites/')));
        // Cancel navigation only after the document listener has run.
        const stop = event => event.preventDefault();
        window.addEventListener('click', stop);
        window.addEventListener('auxclick', stop);
        for (const link of links) {
          link.click();
          for (const button of [1, 2]) {
            link.dispatchEvent(new MouseEvent('auxclick', { button, bubbles: true, cancelable: true }));
          }
        }
        return {
          links: links.map(link => link.origin + link.pathname),
          events: window.dataLayer.filter(call => call[1] === 'site_visit').map(call => call[2]),
          configs: window.dataLayer.filter(call => call[0] === 'config').length,
        };
      });
      assert.equal(configs, 1);
      assert.equal(links.length, expected);
      assert.deepEqual(events.map(event => event.link_url), links.flatMap(url => [url, url]));
      for (const event of events) {
        assert.equal(event.source_project, route.split('/')[0]);
        assert.match(event.link_placement, /^(header|footer|content|breadcrumb|ribbon)$/);
        assert.ok(event.link_text && !/[↗→]/.test(event.link_text));
      }
    });
  }
});
