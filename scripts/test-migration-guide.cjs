// Run against a production Jekyll build. All browser requests stay local.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const build = path.resolve(process.argv[2] || '_site');
const origin = 'https://www.jasonwillems.com';
const guide = '/aws-azure-migration-guide/';

test('migration guide reading times and analytics', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://www.googletagmanager.com') {
      return route.fulfill({ contentType: 'application/javascript', body: '/* offline */' });
    }
    if (![origin, 'http://localhost:4000'].includes(url.origin)) return route.abort();
    const file = path.join(build, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });

  // Prevent navigation after the document's delegated click handlers run.
  await page.addInitScript(() => {
    for (const type of ['click', 'auxclick']) {
      window.addEventListener(type, event => event.preventDefault());
    }
  });
  const events = () => page.evaluate(() => (window.dataLayer || [])
    .filter(call => call[0] === 'event').map(call => [call[1], call[2]]));
  async function select(selector, type, placement) {
    const link = page.locator(selector).first();
    const id = await link.evaluate(a => a.getAttribute('href').startsWith('#') ? a.hash.slice(1) : a.pathname);
    const start = (await events()).length;
    await link.evaluate(a => {
      const target = a.querySelector('h3, span, svg') || a;
      for (const button of [0, 1, 2]) {
        target.dispatchEvent(new MouseEvent(button ? 'auxclick' : 'click', { button, bubbles: true, cancelable: true }));
      }
      a.addEventListener('click', event => event.preventDefault(), { once: true });
      a.click();
    });
    const expected = ['select_content', { content_type: type, content_id: id, link_placement: placement }];
    assert.deepEqual((await events()).slice(start), [expected, expected], selector);
  }

  await page.goto(origin + guide + '?q=private#fragment');
  const chapters = await page.locator('.chapter-link').evaluateAll(links =>
    links.map(a => [a.pathname, parseInt(a.querySelector('.read-time').textContent, 10)]));
  assert.equal(chapters.length, 6);
  assert.ok(chapters.every(([, minutes]) => minutes > 0));
  const total = chapters.reduce((sum, [, minutes]) => sum + minutes, 0);
  assert.equal(await page.locator('.book-info-item span').first().innerText(), total + ' min total');
  await select('.guide-start-link', 'guide_chapter', 'start');
  await select('.chapter-link', 'guide_chapter', 'chapter_list');
  await select('.migration-matrix a', 'guide_chapter', 'service_matrix');
  await select('a[href="#matrix-heading"]', 'guide_section', 'content');
  await page.locator('.guide-breadcrumb a').press('Enter');
  const [name, data] = (await events()).at(-1);
  assert.equal(name, 'site_visit');
  assert.equal(data.source_project, 'aws-azure-migration-guide');
  assert.equal(data.link_url, origin + '/sites/');

  for (const [url, minutes] of chapters) {
    await page.goto(origin + url);
    assert.equal(await page.locator('.reading-time').innerText(), minutes + ' min read');
    assert.equal(await page.locator('#chapter-newsletter input[name="metadata__source"]').inputValue(), url);
    assert.equal(await page.locator('#chapter-follow-x').getAttribute('href'), 'https://x.com/jasonwillems');
    assert.equal(await page.evaluate(() => window.dataLayer.filter(c => c[0] === 'config').length), 1);
    await select('.guide-breadcrumb a', 'guide_overview', 'breadcrumb');
    await select('#chapter-rss', 'rss', 'subscribe');
    if (url === chapters[0][0]) {
      await select('main p a[href^="' + guide + '"]', 'guide_chapter', 'content');
      await select('.next', 'guide_chapter', 'next');
    } else {
      await select('.prev', 'guide_chapter', 'previous');
    }
    assert.ok(!(await events()).some(([event]) => event === 'guide_cta_view'));
    await page.locator('.chapter-subscribe').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.dataLayer.some(call => call[1] === 'guide_cta_view'));
    await page.locator('h1').scrollIntoViewIfNeeded();
    await page.locator('.chapter-subscribe').scrollIntoViewIfNeeded();
    assert.equal((await events()).filter(([event]) => event === 'guide_cta_view').length, 1);
  }

  await page.goto('http://localhost:4000' + guide);
  await page.locator('.guide-start-link').click();
  assert.deepEqual(await events(), []);
});
