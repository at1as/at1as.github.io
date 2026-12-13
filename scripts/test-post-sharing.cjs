// Run against a production Jekyll build. No network, clipboard or share requests leave the test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const build = path.resolve(process.argv[2] || '_site');
const origin = 'https://www.jasonwillems.com';
const article = '/technology/2026/12/12/USB-C-Is-A-Mess/';

test('article sharing records one GA4 event per link activation or successful copy', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (![origin, 'http://localhost:4000'].includes(url.origin)) return route.abort();
    const file = path.join(build, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text) {
        if (window.denyCopy) throw new Error('Permission denied');
        window.copied = text;
      }
    } });
    document.addEventListener('click', event => {
      if (event.target.closest('a')) event.preventDefault();
    });
  });

  await page.goto(origin + article + '?campaign=example#section');
  const shares = () => page.evaluate(() => window.dataLayer
    .filter(call => call[0] === 'event' && call[1] === 'share')
    .map(call => call[2]));
  await page.locator('#post-follow-x').click();
  await page.locator('.post-share a svg').first().click();
  await page.getByRole('link', { name: 'Share on LinkedIn' }).press('Enter');
  await page.getByRole('link', { name: 'Share by email' }).click();
  const copy = page.getByRole('button', { name: 'Copy link' });
  await copy.click();
  await page.waitForSelector('[data-feedback="Link copied"]');
  assert.equal(await page.evaluate(() => window.copied), origin + article);
  const expected = ['X', 'LinkedIn', 'email', 'copy_link'].map(method => ({
    method, content_type: 'article', item_id: article
  }));
  assert.deepEqual(await shares(), expected);

  await page.evaluate(() => { window.denyCopy = true; });
  await copy.click();
  await page.waitForSelector('[data-feedback="Copy failed"]');
  assert.deepEqual(await shares(), expected);

  await page.goto('http://localhost:4000' + article);
  await page.locator('.post-share a').first().click();
  await copy.click();
  await page.waitForSelector('[data-feedback="Link copied"]');
  assert.equal(await page.evaluate(() => window.dataLayer), undefined);
});
