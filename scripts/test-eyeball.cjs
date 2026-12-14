// Run with node scripts/test-eyeball.cjs. The browser checks use Playwright and Chrome.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '../sites/eyeball');
const game = vm.runInNewContext(fs.readFileSync(path.join(root, 'challenges.js'), 'utf8') + '; Eyeball');
const file = pathToFileURL(path.join(root, 'index.html')).href;
const names = cards => cards.map(q => q.name);
const fingerprint = cards => JSON.stringify(cards.map(q => [q.name, q.prompt, q.target, q.draw(q.initial, true, 1, 'result')]));
const invalid = /NaN|undefined|Infinity/;

test('two-coordinate placement works without any render or size information', () => {
  const pins = [0, 1, 2].flatMap(set => game.round(0, set)).filter(q => q.input === 'xy');
  assert.deepEqual(pins.map(q => q.name).sort(), ['Intersection', 'Reflection', 'Spot memory']);
  for (const q of pins) {
    for (const y of [-72, 0, 72]) {
      const guess = q.seek(428, y);
      assert.deepEqual([...guess], [428, y], q.name);
      const result = game.grade(q, guess);
      assert.ok(Number.isFinite(result.score), q.name);
      assert.doesNotMatch(result.miss + q.draw(guess, true, 1, 'result'), invalid);
    }
    assert.deepEqual([...q.seek(428, -110, NaN)], [428, -110]);
    assert.equal(game.grade(q, [428, NaN]), null);
  }
});

test('daily sets are reproducible and every three sets cover the full library', () => {
  const combinations = new Set();
  for (let day = -30; day < 365; day++) {
    const daily = game.round(day, 0);
    assert.equal(fingerprint(daily), fingerprint(game.round(day, 0)));
    combinations.add(names(daily).sort().join());
    const all = [...daily, ...game.round(day, 1), ...game.round(day, 2)];
    assert.equal(new Set(names(all)).size, 15);
    const tomorrow = names(game.round(day + 1, 0));
    assert.ok(names(daily).every(name => !tomorrow.includes(name)));
    for (const q of all) {
      const guesses = [q.initial];
      if (q.seek) guesses.push(q.seek(-100, -200), q.seek(820, 200));
      for (const guess of guesses) {
        const result = game.grade(q, guess);
        assert.ok(Number.isInteger(result.score) && result.score >= 0 && result.score <= 100, q.name);
        assert.doesNotMatch(q.draw(guess, true, 1.7, 'result') + result.miss + result.detail, invalid);
      }
    }
  }
  assert.ok(combinations.size > 30);
});

test('known answers, units and partial credit', () => {
  const [fill, angle, , timer] = game.round(0, 0);
  assert.equal(game.grade(fill, .37).score, 100);
  assert.equal(game.grade(fill, .315).miss, '5.5 percentage points off');
  assert.equal(game.grade(fill, .37 + fill.half).score, 50);
  assert.equal(game.grade(angle, 154).score, 100);
  assert.equal(game.grade(timer, timer.target).score, 100);
  assert.equal(game.grade(timer, timer.target + 120).miss, '120 ms late');
  const split = game.round(0, 1).find(q => q.name === 'Bisection');
  assert.equal(game.grade(split, 0).miss, '50 percentage points off');
  assert.equal(game.grade(split, 1).miss, '50 percentage points off');
});

// Solve from what the player sees, independently of the scoring code.
async function readTarget(page, name) {
  return page.locator('#scene').evaluate((scene, name) => {
    const point = (x, y) => ({x, y});
    const dot = scene.querySelector('circle[fill="#ffdb66"]');
    const lines = [...scene.querySelectorAll(':scope > path')].map(p => [
      p.getPointAtLength(0), p.getPointAtLength(p.getTotalLength())
    ]);
    if (name === 'Intersection') {
      const [[a, b], [c, d]] = lines;
      const m = (b.y - a.y) / (b.x - a.x);
      const n = (d.y - c.y) / (d.x - c.x);
      const x = (c.y - a.y + m * a.x - n * c.x) / (m - n);
      return point(x, a.y + m * (x - a.x));
    }
    const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
    if (name === 'Spot memory') return point(x, y);
    const [[a, b]] = lines;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy);
    return point(2 * (a.x + t * dx) - x, 2 * (a.y + t * dy) - y);
  }, name);
}

test('pins follow both axes and score against the visible geometry on desktop and touch', async t => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 768},
      isMobile: mobile, hasTouch: mobile
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.clock.install({time: new Date('2026-12-14T16:00:00Z')});
    await page.clock.pauseAt(new Date('2026-12-14T16:00:10Z'));
    await page.goto(file);
    const board = page.locator('#scene');
    const pin = () => board.locator('circle[fill="#9684ff"]').evaluate(c =>
      ({x: c.cx.baseVal.value, y: c.cy.baseVal.value}));
    for (const name of ['Intersection', 'Reflection', 'Spot memory']) {
      await page.click('nav [data-action=library]');
      await page.locator('#choices button').filter({hasText:name}).click();
      if (name === 'Spot memory') await page.click('#submit');
      const target = await readTarget(page, name);
      if (name === 'Spot memory') await page.clock.fastForward(2000);
      const box = await board.boundingBox();
      const move = async (x, y) => {
        const sx = box.x + box.width * x / 720;
        const sy = box.y + box.height / 2 + box.width * y / 720;
        if (mobile) await page.touchscreen.tap(sx, sy);
        else {
          const start = await pin();
          await page.mouse.move(box.x + box.width * start.x / 720, box.y + box.height / 2 + box.width * start.y / 720);
          await page.mouse.down();
          await page.mouse.move(sx, sy, {steps: 3});
          await page.mouse.up();
        }
        const actual = await pin();
        assert.ok(Math.hypot(actual.x - x, actual.y - y) < 2, name + ' pin missed input');
      };
      await move(230, -75);
      await move(470, 65);
      const before = await pin();
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowLeft');
      const after = await pin();
      assert.ok(Math.abs(after.x - before.x + 2) < .001 && Math.abs(after.y - before.y + 2) < .001);
      // A 36-unit vertical miss is exactly 5% of the 720-unit board.
      await move(target.x, target.y + (target.y > 0 ? -36 : 36));
      await page.click('#submit');
      const miss = await page.locator('#feedback b').innerText();
      const match = miss.match(/^Off by ([\d.]+)% of the board width$/);
      assert.ok(match && Math.abs(Number(match[1]) - 5) < .3, miss);
      assert.doesNotMatch(await page.locator('#game').innerHTML(), invalid);
      const shown = await board.locator('circle[fill="#60efbd"]').evaluate(c =>
        ({x: c.cx.baseVal.value, y: c.cy.baseVal.value}));
      assert.ok(Math.hypot(shown.x - target.x, shown.y - target.y) < .01, name + ' wrong answer marker');
    }
    if (mobile) {
      await page.click('nav [data-action=library]');
      await page.locator('#choices button').filter({hasText:'Reflection'}).click();
      await board.tap({position:{x:220, y:32}});
      const guess = await pin();
      assert.ok(guess.y < -150);
      await page.setViewportSize({width: 1240, height: 800});
      await page.waitForFunction(() => {
        const board = document.querySelector('#scene');
        return Math.abs(board.viewBox.baseVal.height - 720 * board.clientHeight / board.clientWidth) < 1;
      });
      for (const reveal of [false, true]) {
        if (reveal) await page.click('#submit');
        assert.deepEqual(await pin(), guess);
        const area = await board.boundingBox();
        const mark = await board.locator('circle[fill="#9684ff"]').boundingBox();
        assert.ok(mark.y >= area.y && mark.y + mark.height <= area.y + area.height, 'pin remained on board');
      }
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('play three sets, practise, resume, replay and reload using only local files', async t => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1280, height: 800}, timezoneId: 'America/Toronto'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith('file:')) errors.push(request.url()); });
  await page.clock.install({time: new Date('2026-12-14T16:00:00Z')});
  await page.clock.pauseAt(new Date('2026-12-14T16:00:10Z'));
  await page.goto(file);
  const submit = page.locator('#submit');
  const prompt = page.locator('#prompt');
  const press = key => page.keyboard.press(key);
  assert.equal(await prompt.innerText(), 'Fill 37% of the rectangle');
  const board = await page.locator('#board').boundingBox();
  const x = fraction => board.x + board.width * (64 + 592 * fraction) / 720;
  await page.mouse.move(x(.56), board.y + board.height / 2);
  await page.mouse.down();
  await page.mouse.move(x(.37), board.y + board.height / 2, {steps: 4});
  await page.mouse.up();
  await page.click('nav [data-action=library]');
  assert.equal(await page.locator('#choices button').count(), 15);
  await page.click('[data-pick="3"]');
  await press('ArrowRight');
  await press('Enter');
  await submit.click();
  assert.match(await prompt.innerText(), /angle/);
  await page.click('[data-action=resume]');
  await press('Enter');
  assert.equal(await page.locator('#status .score').innerText(), '100 pts');
  await press('Enter');
  await press('ArrowLeft');
  await press('Enter');
  await press('Enter');
  await submit.click();
  assert.ok(await submit.isDisabled());
  await page.click('nav [data-action=help]');
  await press('Escape');
  await page.clock.fastForward(2500);
  assert.equal(await submit.innerText(), 'Show me');
  for (let set = 0; set < 3; set++) {
    const cards = game.round(0, set);
    for (const q of cards.slice(set === 0 ? 2 : 0)) {
      assert.equal(await prompt.innerText(), q.prompt.replace(/<\/?em>/g, ''));
      if (q.flash || q.input === 'time') {
        const before = await submit.boundingBox();
        await submit.click();
        await page.clock.fastForward(q.flash || q.target);
        const after = await submit.boundingBox();
        assert.equal(before.y, after.y);
      }
      if (q.input === 'count') {
        for (const value of ['', '0', '100', '3.5']) {
          await page.fill('input[type="number"]', value);
          assert.ok(await submit.isDisabled());
        }
        await page.fill('input[type="number"]', '22');
        assert.ok(await submit.isEnabled());
        await page.click('[data-step="1"]');
      } else if (q.input !== 'time') await press('ArrowRight');
      await submit.click();
      assert.ok(await page.locator('#feedback b').isVisible());
      assert.doesNotMatch(await page.locator('#game').innerHTML(), invalid);
      if (q.input === 'time') assert.equal(await page.locator('#feedback b').innerText(), 'Spot on!');
      if (q.input === 'count') assert.match(await page.locator('#feedback p').innerText(), /guessed 23/);
      await submit.click();
    }
    assert.equal(await page.locator('.result').count(), 5);
    assert.doesNotMatch(await page.locator('#summary').innerText(), invalid);
    const sum = await page.locator('.result .score').evaluateAll(rows => rows.reduce((sum, row) => sum + parseInt(row.innerText), 0));
    assert.equal(await page.locator('#total em').innerText(), String(sum));
    if (set < 2) await page.click('[data-action=new]');
  }
  await page.click('nav [data-action=library]');
  assert.equal(await page.locator('#choices .check').count(), 15);
  await press('Escape');
  await page.click('[data-action=retry]');
  assert.equal(await prompt.innerText(), game.round(0, 2)[0].prompt.replace(/<\/?em>/g, ''));
  await page.reload();
  assert.equal(await prompt.innerText(), 'Fill 37% of the rectangle');
  assert.equal(await page.locator('#status .score').innerText(), '0 pts');
  await page.click('nav [data-action=library]');
  assert.equal(await page.locator('#choices .check').count(), 0);
  assert.deepEqual(errors, []);
});

test('GA4 runs only in production and counts plays separately from page views', async t => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({timezoneId: 'America/Toronto', serviceWorkers: 'block'});
  const origin = 'https://www.jasonwillems.com';
  const preview = 'http://localhost:4000';
  const tags = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://www.googletagmanager.com') {
      tags.push(url.href);
      return route.fulfill({contentType: 'application/javascript', body: '/* offline */'});
    }
    if (![origin, preview].includes(url.origin)) return route.abort();
    const asset = path.join(root, '../..', url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    return fs.existsSync(asset) ? route.fulfill({path: asset}) : route.fulfill({status: 404});
  });
  await page.clock.install({time: new Date('2026-12-14T16:00:00Z')});
  await page.clock.pauseAt(new Date('2026-12-14T16:00:10Z'));
  await page.goto(preview + '/sites/eyeball/');
  await page.click('#submit');
  assert.equal(await page.evaluate(() => window.dataLayer), undefined);
  assert.deepEqual(tags, []);

  await page.goto(origin + '/sites/eyeball/');
  const events = () => page.evaluate(() => window.dataLayer
    .filter(call => call[0] === 'event').map(call => [call[1], call[2]]));
  assert.deepEqual(tags, ['https://www.googletagmanager.com/gtag/js?id=G-Q5N6H3PVG2']);
  assert.deepEqual(await page.evaluate(() => window.dataLayer
    .filter(call => call[0] === 'config').map(call => call[1])), ['G-Q5N6H3PVG2']);
  assert.deepEqual(await events(), []);
  await page.click('nav [data-action=library]');
  await page.locator('#choices button').filter({hasText:'Angles'}).click();
  await page.click('#submit');
  await page.click('[data-action=resume]');
  const expected = [['eyeball_challenge_complete', {play_mode: 'practice', challenge_name: 'Angles'}]];
  assert.deepEqual(await events(), expected);

  for (const mode of ['daily', 'replay', 'extra']) {
    const set = mode === 'extra' ? 1 : 0;
    if (mode !== 'daily') await page.click(mode === 'replay' ? '[data-action=retry]' : '[data-action=new]');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    const context = {play_mode: mode, round_number: set + 1};
    expected.push(['eyeball_round_start', context]);
    assert.deepEqual(await events(), expected);
    for (const card of game.round(0, set)) {
      if (card.flash || card.input === 'time') {
        await page.click('#submit');
        await page.clock.fastForward(card.flash || card.target);
      }
      await page.click('#submit');
      expected.push(['eyeball_challenge_complete', {...context, challenge_name: card.name}]);
      await page.click('#submit');
    }
    expected.push(['eyeball_round_complete', context]);
    assert.deepEqual(await events(), expected);
  }
  assert.equal(tags.length, 1);
});
