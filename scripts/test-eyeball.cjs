// Run with node scripts/test-eyeball.cjs [site-directory]. The browser checks use Playwright and Chrome.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'), 'sites/eyeball-it');
const game = vm.runInNewContext(fs.readFileSync(path.join(root, 'challenges.js'), 'utf8') + '; Eyeball');
const file = pathToFileURL(path.join(root, 'index.html')).href;
const names = cards => cards.map(q => q.name);
const cycle = day => Array.from({length: 8}, (_, set) => game.round(day, set)).flat().slice(0, 36);
const pickRow = async page => {
  for (let i = 0; i < 5; i++) {
    if (i) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
  }
};
const fingerprint = cards => JSON.stringify(cards.map(q => [q.name, q.prompt, q.target, q.draw(q.initial, true, 1, 'result')]));
const invalid = /NaN|undefined|Infinity/;

test('two-coordinate placement works without any render or size information', () => {
  const pins = cycle(0).filter(q => q.input === 'xy');
  assert.deepEqual(names(pins).sort(), ['Find the centre', 'Find the glow', 'Intersection', 'Mental rotation', 'Reflection', 'Spot memory']);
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

test('five categories per day, rotating the break and dealing all 36 types before repeats', () => {
  const combinations = new Set();
  assert.equal(game.library.length, 36);
  const categoryOf = new Map(game.categories.flatMap(c => c.entries.map(([name]) => [name, c.name])));
  const rests = [];
  for (let day = -30; day < 365; day++) {
    const daily = game.round(day, 0);
    const active = new Set(names(daily).map(name => categoryOf.get(name)));
    assert.equal(daily.length, 5);
    assert.equal(active.size, 5);
    rests.push(game.categories.find(c => !active.has(c.name)).name);
    if (rests.length >= 6) assert.equal(new Set(rests.slice(-6)).size, 6);
    if (day % 36 === 0) {
      const block = Array.from({length: 36}, (_, i) => game.round(day + i, 0)).flat();
      const extras = Array.from({length: 36}, (_, i) => game.round(day, i)).flat();
      for (const stream of [block, extras]) {
        for (let i = 0; i < stream.length; i += 36) {
          assert.equal(new Set(names(stream.slice(i, i + 36))).size, 36);
        }
      }
      for (const c of game.categories) {
        const turns = names(block).filter(name => categoryOf.get(name) === c.name);
        assert.equal(turns.length, 30);
        for (let i = 0; i < turns.length; i += 6) assert.equal(new Set(turns.slice(i, i + 6)).size, 6);
      }
    }
    assert.equal(fingerprint(daily), fingerprint(game.round(day, 0)));
    combinations.add(names(daily).sort().join());
    const all = Array.from({length: 8}, (_, set) => game.round(day, set)).flat();
    assert.equal(new Set(names(all.slice(0, 36))).size, 36);
    const tomorrow = names(game.round(day + 1, 0));
    assert.ok(names(daily).every(name => !tomorrow.includes(name)));
    assert.ok(names(all.slice(5, 10)).some(name => !tomorrow.includes(name)));
    for (let i = 0; i < all.length; i += 5) {
      assert.equal(new Set(names(all.slice(i, i + 5)).map(name => categoryOf.get(name))).size, 5);
    }
    for (const q of all) {
      const guesses = q.input === 'pick' ? [q.move(q.initial, 1)] :
        q.input === 'tiles' ? [{picks: [0, 1, 2, 3, 4], cursor: -1}] :
        q.input === 'sequence' ? [{picks: [0, 1, 2, 3, 0], cursor: -1}] : [q.initial];
      if (q.seek && !q.select) guesses.push(q.seek(-100, -200), q.seek(820, 200));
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
  const split = cycle(0).find(q => q.name === 'Bisection');
  assert.equal(game.grade(split, 0).miss, '50 percentage points off');
  assert.equal(game.grade(split, 1).miss, '50 percentage points off');
});

test('the yellow dot stays trackable, with the same positions in the replay', () => {
  for (let day = 0; day < 24; day++) {
    const q = cycle(day).find(card => card.name === 'Follow the dot');
    const balls = (phase, elapsed) => {
      const svg = q.draw(0, phase === 'review', 1.7, phase, elapsed);
      const dots = [...svg.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="25.5" fill="([^"]+)"/g)]
        .map(([, x, y, fill]) => ({x:Number(x), y:Number(y), fill}));
      assert.equal(dots.length, 7, `day ${day}, ${phase} at ${elapsed}ms`);
      return dots;
    };
    const initial = balls('show', 0);
    const marked = initial.findIndex(ball => ball.fill === '#ffdb66');
    assert.ok(marked >= 0);
    for (let ms = 1200; ms <= q.flash; ms += 50) {
      const positions = balls('show', ms);
      const replay = balls('review', ms);
      for (const [i, {x, y, fill}] of positions.entries()) {
        assert.equal(fill, '#9684ff');
        assert.deepEqual(replay[i], {x, y, fill: i === marked ? '#60efbd' : '#59577e'});
        assert.ok(Math.abs(y) < 130 && x > 32 && x < 688);
        for (const b of positions.slice(0, i)) assert.ok(Math.hypot(x - b.x, y - b.y) > 51);
      }
    }
    const choices = balls('guess', q.flash);
    assert.deepEqual(choices, balls('show', q.flash));
    assert.equal(game.grade(q, q.initial), null);
    for (const [i, {x, y}] of choices.entries()) {
      assert.equal(q.seek(x, y), i);
      assert.equal(game.grade(q, i).score === 100, i === marked);
    }
  }
});

test('tile memory awards 20 points per match and only accepts five different tiles', () => {
  const q = cycle(0).find(q => q.input === 'tiles');
  const cells = [...q.draw(q.initial, false, 1, 'show').matchAll(/<rect [^>]*fill="([^"]+)"/g)];
  const lit = [], blank = [];
  cells.forEach(([, fill], i) => (fill === '#ffdb66' ? lit : blank).push(i));
  assert.equal(lit.length, 5);
  assert.equal(blank.length, 15);
  assert.equal(game.grade(q, q.initial), null);
  assert.equal(game.grade(q, {picks: Array(5).fill(lit[0])}), null);
  for (let n = 0; n <= 5; n++) {
    const picks = lit.slice(0, n).concat(blank.slice(0, 5 - n));
    assert.equal(game.grade(q, {picks}).score, n * 20);
  }
});

test('the current matches the net motion, and angle controls wrap through zero', () => {
  for (let day = 0; day < 20; day++) {
    const cards = cycle(day);
    for (const q of cards.filter(q => q.input === 'dial')) {
      assert.equal(q.move(359, 2), 1);
      assert.equal(q.move(1, -2), 359);
      assert.equal(game.grade(q, -1).score, game.grade(q, 359).score);
    }
    const q = cards.find(q => q.name === 'Find the current');
    const dots = (time, k, replay = false) =>
      [...q.draw(0, replay, k, replay ? 'review' : 'show', time).matchAll(/<circle cx="([^"]+)" cy="([^"]+)" [^>]*opacity=/g)]
        .map(([, x, y]) => [Number(x), Number(y)]);
    for (const k of [1, 1.7]) {
      const a = dots(200, k), b = dots(1000, k);
      assert.equal(a.length, 100);
      assert.deepEqual(dots(200, k, true), a);
      assert.equal(dots(1000, k, true).length, 40);
      // Undo edge wrapping before summing all the displacement vectors.
      const sum = (axis, span) => b.reduce((s, p, i) => {
        const d = p[axis] - a[i][axis];
        return s + d - Math.round(d / span) * span;
      }, 0);
      const x = sum(0, 616), y = sum(1, 220 * k);
      assert.ok(Math.abs(Math.hypot(x, y) - 40 * 84) < 3);
      assert.equal(game.grade(q, q.seek(360 + x, y)).score, 100);
      assert.equal(game.grade(q, q.seek(360 - x, -y)).score, 0);
    }
  }
});

// Solve from what the player sees, independently of the scoring code.
async function readTarget(page, name) {
  return page.locator('#scene').evaluate((scene, name) => {
    const point = (x, y) => ({x, y});
    const dot = scene.querySelector('circle[fill="#ffdb66"]');
    if (name === 'Find the glow') {
      const glow = scene.querySelector('radialGradient');
      return point(glow.cx.baseVal.value, glow.cy.baseVal.value);
    }
    if (name === 'Mental rotation') {
      const tile = scene.querySelector('path[stroke="#9684ff"]').parentElement;
      const original = new DOMPoint(dot.cx.baseVal.value, dot.cy.baseVal.value);
      const matrix = scene.getScreenCTM().inverse().multiply(tile.getScreenCTM());
      const dest = original.matrixTransform(matrix);
      return point(dest.x, dest.y);
    }
    if (name === 'Find the centre') {
      // The centre lies on the perpendicular bisector of the visible chord.
      const arc = scene.querySelector(':scope > path');
      const length = arc.getTotalLength();
      const a = arc.getPointAtLength(0), b = arc.getPointAtLength(length);
      const mid = arc.getPointAtLength(length / 2);
      const dx = (a.x + b.x) / 2 - mid.x, dy = (a.y + b.y) / 2 - mid.y;
      const ratio = .5 + ((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / (8 * (dx ** 2 + dy ** 2));
      return point(mid.x + dx * ratio, mid.y + dy * ratio);
    }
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

async function launchBrowser(t) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  return browser;
}

async function freezeClock(page) {
  await page.clock.install({time: new Date('2026-12-14T16:00:00Z')});
  await page.clock.pauseAt(new Date('2026-12-14T16:00:10Z'));
}

test('pins follow both axes and score against the visible geometry on desktop and touch', async t => {
  const browser = await launchBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 768},
      isMobile: mobile, hasTouch: mobile
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await freezeClock(page);
    await page.goto(file);
    const board = page.locator('#scene');
    const pin = () => board.locator('circle[fill="#9684ff"]').evaluate(c =>
      ({x: c.cx.baseVal.value, y: c.cy.baseVal.value}));
    for (const name of ['Intersection', 'Reflection', 'Spot memory', 'Find the centre', 'Mental rotation', 'Find the glow']) {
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
      await move(name === 'Mental rotation' ? 585 : 230, -75);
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
      assert.ok(match && Math.abs(Number(match[1]) - 5) < .3, name + ' ' + miss);
      assert.doesNotMatch(await page.locator('#game').innerHTML(), invalid);
      const shown = await board.locator('circle[fill="#60efbd"]').evaluate(c =>
        ({x: c.cx.baseVal.value, y: c.cy.baseVal.value}));
      assert.ok(Math.hypot(shown.x - target.x, shown.y - target.y) < .1, name + ' wrong answer marker');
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

async function touchGame(t) {
  const browser = await launchBrowser(t);
  const page = await browser.newPage({
    viewport: {width: 375, height: 740}, isMobile: true, hasTouch: true, reducedMotion: 'reduce'
  });
  await freezeClock(page);
  await page.goto(file);
  const scene = page.locator('#scene'), submit = page.locator('#submit');
  const open = async name => {
    await page.tap('nav [data-action=library]');
    await page.locator('#choices button').filter({hasText: name}).tap();
  };
  const tap = async (x, y) => {
    const b = await scene.boundingBox();
    await page.touchscreen.tap(b.x + x * b.width / 720, b.y + b.height / 2 + y * b.width / 720);
  };
  const check = async () => {
    const before = await scene.boundingBox();
    await submit.tap();
    assert.deepEqual(await scene.boundingBox(), before, 'locking in keeps the board in place');
    const result = await page.locator('#instructions').innerText();
    const score = result.match(/(\d+) \/ 100/);
    assert.ok(score && Number(score[1]) >= 95, result);
    assert.notEqual(await page.locator('#review').textContent(), 'Stop replay');
    assert.doesNotMatch(await page.locator('#game').innerHTML(), invalid);
  };

  return {page, scene, submit, open, tap, check};
}

test('the glass, wheel, gap, tiles and current accept touch guesses matching the visible board', async t => {
  const {page, scene, submit, open, tap, check} = await touchGame(t);
  await open('Pour the water');
  const water = await scene.evaluate(svg => {
    const [base, surface, , dest] = svg.querySelectorAll('ellipse');
    const depth = base.cy.baseVal.value - surface.cy.baseVal.value;
    return dest.cy.baseVal.value - depth * (base.rx.baseVal.value / dest.rx.baseVal.value) ** 2;
  });
  await tap(514, water);
  await check();

  await open('Roll the wheel');
  const end = await scene.evaluate(svg => {
    const rim = svg.querySelector('circle[stroke-dasharray]');
    const mark = svg.querySelector('circle[fill="#ffdb66"]');
    const start = svg.getScreenCTM().inverse().multiply(mark.getScreenCTM());
    const x = rim.cx.baseVal.value, r = rim.r.baseVal.value;
    const a = Math.atan2(start.b, start.a) + (x - start.e) / r;
    return [x + r * Math.cos(a), r * Math.sin(a)];
  });
  await tap(...end);
  await check();

  await open('Fit the gap');
  const width = await scene.locator('path[fill="#ffdb66"]').evaluate(p => p.getBBox().width);
  for (const side of [-1, 1]) {
    await tap(360 + side * width / 2, 55);
    const opening = await scene.locator('rect[fill="url(#stripes)"]').evaluateAll(([a,b]) =>
      b.x.baseVal.value - a.x.baseVal.value - a.width.baseVal.value);
    assert.ok(Math.abs(opening - width) <= 4);
  }
  await check();

  await open('Tile memory');
  await submit.tap();
  const tiles = scene.locator('g rect');
  const on = await tiles.evaluateAll(nodes => nodes.flatMap((n, i) => n.getAttribute('fill') === '#ffdb66' ? [i] : []));
  await page.clock.fastForward(2000);
  for (const i of on) await tiles.nth(i).tap();
  await tiles.nth(on[0]).tap();
  assert.ok(await submit.isDisabled());
  await tiles.nth(on[0]).tap();
  await check();
  assert.equal(await page.locator('#feedback b').innerText(), 'Spot on!');

  await open('Find the current');
  await submit.tap();
  const positions = () => scene.locator('circle').evaluateAll(nodes =>
    nodes.map(n => [n.cx.baseVal.value, n.cy.baseVal.value]));
  const a = await positions();
  await page.clock.fastForward(500);
  const b = await positions();
  const moves = b.map(([x, y], i) => [Math.round(x - a[i][0]), Math.round(y - a[i][1])]);
  const support = ([x,y]) => moves.filter(([u,v]) => Math.hypot(x-u, y-v) < 2).length;
  const [dx, dy] = moves.sort((p, q) => support(q) - support(p))[0];
  await page.clock.fastForward(1900);
  await tap(360 + 3 * dx, 3 * dy);
  await check();
});

test('proportions score relative width error independently of the reference size', () => {
  for (let day = 0; day < 30; day++) {
    const q = cycle(day).find(card => card.name === 'Match the proportions');
    const svg = q.draw(q.initial, false, 1, 'guess');
    const target = Number(svg.match(/<rect [^>]*width="([\d.]+)" height="146"/)[1]);
    assert.equal(game.grade(q, target).score, 100);
    assert.equal(game.grade(q, target * .85).score, 50);
    assert.equal(game.grade(q, target * 1.14).score, 54);
    assert.ok(game.grade(q, target * .6).score < 10);
  }
});

test('touch guesses follow the visible proportions, line, mosaic, moving balls and flight arc', async t => {
  const {page, scene, submit, open, tap, check} = await touchGame(t);
  await open('Match the proportions');
  const handle = await scene.evaluate(svg => {
    const [ref, tilted] = svg.querySelectorAll(':scope > g > rect');
    const width = tilted.height.baseVal.value * ref.width.baseVal.value / ref.height.baseVal.value;
    const matrix = svg.getScreenCTM().inverse().multiply(tilted.getScreenCTM());
    const p = new DOMPoint(width, 0).matrixTransform(matrix);
    return [p.x, p.y];
  });
  await tap(...handle);
  await check();

  await open('Continue the line');
  const point = await scene.evaluate(svg => {
    const line = svg.querySelector('path[stroke="#ffdb66"]');
    const a = line.getPointAtLength(0), b = line.getPointAtLength(line.getTotalLength());
    const x = svg.querySelector('.handle').transform.baseVal.getItem(0).matrix.e;
    return [x, a.y + (x - a.x) * (b.y - a.y) / (b.x - a.x)];
  });
  await tap(...point);
  await check();

  await open('Blend the colours');
  const fraction = await scene.evaluate(svg => {
    const runs = svg.querySelector('[shape-rendering="crispEdges"]').getAttribute('d');
    return [...runs.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0) / 2400;
  });
  assert.ok(fraction >= .18 && fraction <= .82);
  await tap(104 + 512 * fraction, 150);
  await check();

  await open('Where will they meet?');
  await submit.tap();
  await page.clock.fastForward(2000);
  const [left, a, right, b] = await scene.locator(':scope > circle').evaluateAll(nodes =>
    nodes.map(node => node.cx.baseVal.value));
  const closing = (a - left) + (right - b);
  const meet = left + (right - left) * (a - left) / closing;
  await tap(meet, 0);
  await check();
  const finish = await scene.locator(':scope > circle').evaluateAll(nodes => nodes.map(n => n.cx.baseVal.value));
  assert.equal(finish[1], finish[3]);

  await open('Predict the landing');
  const landing = await scene.evaluate(svg => {
    // Extend the visible quadratic until the bottom of the ball touches the floor.
    const [ground, arc] = svg.querySelectorAll(':scope > path');
    const [x, y, , control, px, py] = arc.getAttribute('d').match(/-?[\d.]+/g).map(Number);
    const radius = svg.querySelectorAll(':scope > circle')[1].r.baseVal.value;
    const a = y - 2 * control + py, b = 2 * (control - y);
    const c = y + radius - ground.getPointAtLength(0).y;
    return x + (px - x) * (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  });
  await tap(landing, 150);
  await check();
});

test('repeated flashes can be recalled by touch, undone, scored and replayed', async t => {
  const {page, scene, submit, open, tap, check} = await touchGame(t);
  await open('Remember the sequence');
  const observe = async () => {
    const flashes = [];
    for (let i = 0; i < 5; i++) {
      await page.clock.fastForward(i ? 710 : 450);
      flashes.push(await scene.locator('circle[fill="#ffdb66"]').first().evaluate(c =>
        [c.cx.baseVal.value, c.cy.baseVal.value]));
    }
    await page.clock.fastForward(530);
    return flashes;
  };
  await submit.tap();
  const flashes = await observe();
  assert.equal(await submit.isDisabled(), true);
  await tap(...flashes[1]);
  await page.tap('#undo');
  assert.ok(await page.isDisabled('#undo'));
  for (const point of flashes) await tap(...point);
  await check();
  assert.equal(await page.innerText('#feedback b'), 'Spot on!');
  await page.tap('#review');
  assert.deepEqual(await observe(), flashes);
  assert.equal(await page.innerText('#review'), 'Replay sequence');
});

test('sequence scoring counts each position, including repeated circles', () => {
  const q = cycle(0).find(card => card.input === 'sequence');
  const picks = [];
  for (let i = 0; i < q.count; i++) {
    const svg = q.draw(q.initial, false, 1, 'show', 450 + i * 710);
    const [, x, y] = svg.match(/<circle cx="([\d.]+)" cy="([-\d.]+)" [^>]*fill="#ffdb66"/);
    picks.push(q.seek(Number(x), Number(y)).picks[0]);
  }
  assert.ok(new Set(picks).size < picks.length);
  assert.equal(game.grade(q, q.initial), null);
  for (let i = 0; i <= q.count; i++) {
    const guess = picks.map((v, j) => j < i ? v : (v + 1) % 4);
    assert.equal(game.grade(q, {picks: guess}).score, i * 20);
  }
});

test('shade ordering credits each pair and a swap never mutates a previous guess', () => {
  const q = cycle(0).find(card => card.input === 'order');
  const sorted = {order: [0, 1, 2, 3, 4]};
  const swapped = q.swap(sorted, 1, 2);
  assert.equal(game.grade(q, sorted).score, 100);
  const near = game.grade(q, swapped);
  assert.equal(near.score, 90);
  assert.equal(near.miss, 'Almost there!');
  assert.match(near.detail, /^Two shades are out of place\./);
  const partial = game.grade(q, {order: [0, 1, 3, 4, 2]});
  assert.equal(partial.score, 80);
  assert.match(partial.detail, /^Three shades are out of place\./);
  const far = game.grade(q, q.swap(sorted, 0, 4));
  assert.equal(far.score, 30);
  assert.equal(far.miss, 'Two shades out of place');
  assert.equal(game.grade(q, {order: [4, 3, 2, 1, 0]}).score, 0);
  assert.equal(game.grade(q, q.select(q.select(swapped, 1), 2)).score, 100);
});

test('the shadow ends where the ray through the post meets the ground, in either direction', () => {
  const directions = new Set();
  for (let day = 0; day < 40; day++) {
    const q = cycle(day).find(card => card.name === 'Cast the shadow');
    for (const k of [1, 1.7]) {
      const svg = q.draw(q.initial, false, k, 'guess');
      const [, x, y] = svg.match(/<circle cx="([^"]+)" cy="([^"]+)" [^>]*fill="#ffdb66"/);
      const [, post, ground, , top] = svg.match(/<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([-\d.]+)" [^>]*stroke="#faf9ff"/);
      const end = Number(x) + (post - x) * (ground - y) / (top - y);
      directions.add(Math.sign(end - post));
      assert.ok(end >= 64 && end <= 656);
      assert.equal(game.grade(q, q.seek(end)).miss, 'Spot on!');
      assert.equal(game.grade(q, q.seek(x)).miss, '100% too short');
    }
  }
  assert.equal(directions.size, 2);
});

test('swap shades, spot the change and match observed speeds with touch and keyboard controls', async t => {
  const browser = await launchBrowser(t);
  const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await freezeClock(page);
  await page.goto(file);
  const scene = page.locator('#scene'), submit = page.locator('#submit');
  const open = async name => {
    await page.tap('nav [data-action=library]');
    await page.locator('#choices button').filter({hasText: name}).tap();
  };
  await open('Order the shades');
  const swatches = scene.locator(':scope > rect');
  const colours = () => swatches.evaluateAll(nodes => nodes.map(el =>
    getComputedStyle(el).fill.match(/\d+/g).reduce((s, n) => s + Number(n), 0)));
  const initial = await colours();
  assert.equal(new Set(initial).size, 5);
  await swatches.first().dragTo(swatches.last());
  const swapped = initial.slice();
  [swapped[0], swapped[4]] = [swapped[4], swapped[0]];
  assert.deepEqual(await colours(), swapped);
  await page.keyboard.press('Space');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  assert.deepEqual(await colours(), initial);
  const sorted = initial.slice().sort((a,b) => b - a);
  for (const [i, shade] of sorted.entries()) {
    const j = (await colours()).indexOf(shade);
    if (i === j) continue;
    await swatches.nth(j).tap();
    await swatches.nth(i).tap();
  }
  assert.deepEqual(await colours(), sorted);
  await submit.tap();
  assert.equal(await page.innerText('#feedback b'), 'Spot on!');

  await open('What changed?');
  const shapes = () => scene.locator(':scope > g').evaluateAll(nodes => nodes.map(n => n.outerHTML));
  await submit.tap();
  const before = await shapes();
  assert.equal(before.length, 8);
  await page.clock.fastForward(2450);
  assert.deepEqual(await shapes(), []);
  await page.clock.fastForward(300);
  const after = await shapes();
  const changed = after.flatMap((shape, i) => shape === before[i] ? [] : [i]);
  assert.equal(changed.length, 1);
  assert.ok(await submit.isDisabled());
  const tile = await scene.locator(':scope > rect').nth(changed[0]).boundingBox();
  await page.touchscreen.tap(tile.x + tile.width / 2, tile.y + tile.height / 2);
  await submit.tap();
  assert.equal(await page.innerText('#feedback b'), 'Spot on!');
  assert.deepEqual(await shapes(), before);
  await page.clock.fastForward(2000);
  assert.deepEqual(await shapes(), after);

  await open('Match the speed');
  const positions = () => scene.locator(':scope > circle').evaluateAll(nodes => nodes.map(n => n.cx.baseVal.value));
  await submit.tap();
  const [start, purple] = await positions();
  await page.clock.fastForward(500);
  const [yellow, moving] = await positions();
  assert.ok(yellow > start && moving < purple);
  const rate = 2 * (yellow - start);
  const board = await scene.boundingBox();
  await scene.tap({position: {x: (112 + 496 * (rate - 65) / 245) * board.width / 720, y: board.height * .7}});
  assert.deepEqual(await positions(), [yellow, moving], 'adjusting speed must not jump the ball');
  await page.clock.fastForward(500);
  const [a, b] = await positions();
  // A touch can land one slider step away on a narrow screen. Fine-tune
  // that step with the keyboard and check that neither ball jumps.
  const difference = 2 * ((a - yellow) - (moving - b));
  assert.ok(Math.abs(difference) <= 1);
  if (difference) await page.keyboard.press(difference > 0 ? 'ArrowRight' : 'ArrowLeft');
  assert.deepEqual(await positions(), [a, b]);
  await submit.tap();
  const [u, v] = await positions();
  assert.equal(u, v, 'both balls start the race together');
  await page.clock.fastForward(2500);
  const [left, right] = await positions();
  assert.ok(Math.abs(left - right) < 5 && left > 620);
  assert.match(await page.innerText('#instructions'), /100 \/ 100/);
  assert.deepEqual(errors, []);
});

async function checkGlow(page, boosted) {
  assert.equal(await page.locator('#scene rect[fill="url(#glow)"]').count(), 1);
  const stops = await page.locator('#scene radialGradient#glow stop').evaluateAll(nodes =>
    nodes.map(stop => [stop.offset.baseVal, stop.getAttribute('stop-color'), Number(getComputedStyle(stop).stopOpacity)]));
  const opacity = boosted ? [1, .89, .51, .15, 0] : [.17, .1513, .0867, .0255, 0];
  assert.equal(stops.length, 5);
  for (const [i, [offset, colour, alpha]] of stops.entries()) {
    assert.equal(offset, i / 4);
    assert.equal(colour, boosted ? '#fff1a9' : '#b4bbff');
    assert.ok(Math.abs(alpha - opacity[i]) < 1e-6, `glow opacity at stop ${i}: ${alpha}`);
  }
}

test('play eight sets, practise, resume, replay and reload using only local files', async t => {
  const browser = await launchBrowser(t);
  const page = await browser.newPage({viewport: {width: 1280, height: 800}, timezoneId: 'America/Toronto'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith('file:')) errors.push(request.url()); });
  await freezeClock(page);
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
  assert.equal(await page.locator('#choices button').count(), 36);
  assert.equal(await page.locator('#choices .new').count(), 6);
  await page.locator('#choices button').filter({hasText: 'Angles'}).click();
  assert.equal(await page.innerText('#status [data-action=resume]'), 'Resume daily quiz');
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
  for (let set = 0; set < 8; set++) {
    const cards = game.round(0, set);
    for (const q of cards.slice(set === 0 ? 2 : 0)) {
      assert.equal(await prompt.innerText(), q.prompt.replace(/<\/?em>/g, ''));
      if (q.flash || q.input === 'time' || q.input === 'speed') {
        // Measure layout without the button's one-pixel hover transition.
        const before = await submit.evaluate(button => button.offsetTop);
        await submit.click();
        await page.clock.fastForward(q.flash || q.target || 1000);
        assert.equal(await submit.evaluate(button => button.offsetTop), before);
      }
      if (q.input === 'count') {
        for (const value of ['', '0', '100', '3.5']) {
          await page.fill('input[type="number"]', value);
          assert.ok(await submit.isDisabled());
        }
        await page.fill('input[type="number"]', '22');
        assert.ok(await submit.isEnabled());
        await page.click('[data-step="1"]');
      } else if (q.input === 'sequence') {
        assert.ok(await submit.isDisabled());
        await pickRow(page);
        assert.ok(await submit.isEnabled());
        await press('Backspace');
        assert.ok(await submit.isDisabled());
        await press('a');
      } else if (q.input === 'tiles') {
        assert.ok(await submit.isDisabled());
        await pickRow(page);
        assert.ok(await submit.isEnabled());
        await press('Space');
        assert.ok(await submit.isDisabled());
        await press('Space');
      } else if (q.name === 'One bounce') {
        // Extend the visible incoming line with equal angles across the rail.
        const hit = await page.locator('#scene').evaluate(svg => {
          const [contact, start] = svg.querySelectorAll(':scope > circle');
          const x = contact.cx.baseVal.value, y = contact.cy.baseVal.value;
          const dx = x - start.cx.baseVal.value;
          const boundary = svg.getBoundingClientRect();
          const target = x + dx * (-2 * y) / (start.cy.baseVal.value - y);
          return {x: boundary.x + target * boundary.width / 720, y: boundary.y + boundary.height / 2};
        });
        await page.mouse.click(hit.x, hit.y);
      } else if (q.input !== 'time') {
        if (q.input === 'pick') assert.ok(await submit.isDisabled());
        await press('ArrowRight');
      }
      const greys = () => page.locator('#scene > rect[fill^="rgb"]').evaluateAll(nodes => nodes.map(n => n.getAttribute('fill')));
      const shades = q.name === 'True grey' ? await greys() : null;
      const glow = q.name === 'Find the glow';
      if (glow) {
        assert.ok(q.review);
        await checkGlow(page, false);
      }
      await submit.click();
      assert.ok(await page.locator('#feedback b').isVisible());
      assert.doesNotMatch(await page.locator('#game').innerHTML(), invalid);
      if (q.input === 'time') assert.equal(await page.locator('#feedback b').innerText(), 'Spot on!');
      if (q.input === 'count') assert.match(await page.locator('#feedback p').innerText(), /guessed 23/);
      if (q.name === 'One bounce') assert.match(await page.locator('#instructions').innerText(), /100 \/ 100/);
      if (q.review) {
        const score = await page.locator('#status .score').innerText();
        const result = await page.locator('#feedback').innerText();
        if (q.reveal) {
          assert.equal(await page.locator('#review').innerText(), q.review[1]);
          await page.clock.fastForward(q.reveal);
        }
        if (shades) {
          assert.equal(shades.length, 2);
          assert.deepEqual(await greys(), shades);
        }
        if (glow) await checkGlow(page, true);
        await page.click('#review');
        if (q.reveal || q.flash) await page.clock.fastForward(q.reveal || q.flash);
        else {
          assert.equal(await page.locator('#review').innerText(), q.review[1]);
          if (shades) assert.deepEqual(await greys(), shades);
          if (glow) await checkGlow(page, false);
          await page.click('#review');
          if (glow) await checkGlow(page, true);
        }
        assert.equal(await page.locator('#review').innerText(), q.review[0]);
        assert.equal(await page.locator('#status .score').innerText(), score);
        assert.equal(await page.locator('#feedback').innerText(), result);
      }
      await submit.click();
    }
    assert.equal(await page.locator('.result').count(), 5);
    assert.doesNotMatch(await page.locator('#summary').innerText(), invalid);
    const sum = await page.locator('.result .score').evaluateAll(rows => rows.reduce((sum, row) => sum + parseInt(row.innerText), 0));
    assert.equal(await page.locator('#total em').innerText(), String(sum));
    if (set === 0) {
      await page.click('nav [data-action=library]');
      await page.locator('#choices button').filter({hasText: 'Angles'}).click();
      await page.getByRole('button', {name:'View daily results'}).click();
      assert.equal(await page.locator('#total em').innerText(), String(sum));
    }
    if (set < 7) await page.click('[data-action=new]');
  }
  await page.click('nav [data-action=library]');
  assert.equal(await page.locator('#choices .check').count(), 36);
  await press('Escape');
  await page.click('[data-action=retry]');
  assert.equal(await prompt.innerText(), game.round(0, 7)[0].prompt.replace(/<\/?em>/g, ''));
  await page.reload();
  assert.equal(await prompt.innerText(), 'Fill 37% of the rectangle');
  assert.equal(await page.locator('#status .score').innerText(), '0 pts');
  await page.click('nav [data-action=library]');
  assert.equal(await page.locator('#choices .check').count(), 0);
  assert.deepEqual(errors, []);
});

test('each challenge belongs to exactly one quiz, in the order shown in the library', () => {
  const entries = game.categories.flatMap(category => category.entries);
  assert.equal(entries.length, game.library.length);
  assert.deepEqual(new Set(entries), new Set(game.library));
  for (const category of game.categories) {
    assert.equal(category.entries.length, 6, category.name);
    assert.deepEqual(names(game.quiz(category)), category.entries.map(([name]) => name));
  }
});

test('category quizzes keep their own score and place across practice and daily play', async t => {
  const browser = await launchBrowser(t);
  const page = await browser.newPage({
    viewport: {width: 375, height: 812}, isMobile: true, hasTouch: true, timezoneId: 'America/Toronto'
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await freezeClock(page);
  await page.goto(file);
  const submit = page.locator('#submit');
  const library = async () => {
    await page.tap('nav [data-action=library]');
    assert.ok(await page.isVisible('#choices'));
    assert.equal(await page.getAttribute('[data-view=all]', 'aria-pressed'), 'true');
  };
  const choose = async () => {
    await page.tap('[data-view=categories]');
    assert.ok(await page.isHidden('#choices'));
    assert.equal(await page.locator('[data-quiz]').count(), game.categories.length);
    assert.ok(await page.locator('#library').evaluate(el => el.scrollWidth <= el.clientWidth));
  };
  const state = () => page.evaluate(() => ['status', 'prompt', 'scene'].map(id => document.getElementById(id).innerHTML));
  // Score the daily opener, then leave an adjusted, unsubmitted angle in place.
  await page.locator('#scene').tap({position: {x: 136, y: 125}});
  await submit.tap();
  await submit.tap();
  await page.keyboard.press('ArrowLeft');
  const daily = await state();
  await library();
  await choose();
  await page.tap('[data-view=all]');
  await choose();
  await page.tap('[data-quiz="0"]');
  await submit.tap();
  await submit.tap();
  await page.keyboard.press('ArrowRight');
  const inProgress = await state();
  await library();
  await page.locator('#choices button').filter({hasText:'Angles'}).tap();
  await submit.tap();
  await page.getByRole('button', {name:'Resume category quiz'}).tap();
  assert.deepEqual(await state(), inProgress);
  await page.getByRole('button', {name:'Resume daily quiz'}).tap();
  assert.deepEqual(await state(), daily);
  await library();
  await choose();
  assert.match(await page.innerText('[data-quiz="0"]'), /Resume · 2 of 6/);

  // Finish a second quiz before returning to the first one.
  for (const i of [1, 0, 2, 3, 4, 5]) {
    const category = game.categories[i];
    const cards = game.quiz(category);
    await page.tap(`[data-quiz="${i}"]`);
    if (i === 0) assert.deepEqual(await state(), inProgress);
    else assert.equal(await page.innerText('#status .score'), '0 pts');
    for (const card of cards.slice(i === 0 ? 1 : 0)) {
      assert.ok((await page.innerText('#status')).includes(category.name));
      if (card.flash || card.input === 'time' || card.input === 'speed') {
        await submit.tap();
        // Category quizzes are randomized in the browser, including the
        // length of the moving preview. Advance past any possible preview.
        await page.clock.fastForward(card.flash ? 5000 : 1800);
      }
      if (card.input === 'pick') await page.keyboard.press('ArrowRight');
      if (card.input === 'tiles' || card.input === 'sequence') await pickRow(page);
      await submit.tap();
      assert.ok((await page.innerText('#instructions')).startsWith(card.name + ' · '));
      await submit.tap();
    }
    assert.deepEqual(await page.locator('.result strong:first-child').allTextContents(), [...names(cards)]);
    const sum = await page.locator('.result .score').evaluateAll(rows => rows.reduce((s, row) => s + parseInt(row.innerText), 0));
    assert.equal(await page.innerText('#total em'), String(sum));
    assert.equal(await page.innerText('#total small'), '/ ' + cards.length * 100);
    if (i !== 5) await page.tap('#summary [data-action=categories]');
  }
  await page.tap('#summary [data-action=quiz-again]');
  assert.equal(await page.innerText('#status .score'), '0 pts');
  await page.tap('.quiz-back');
  assert.deepEqual(await state(), daily);
  assert.deepEqual(errors, []);
});

test('the game has a stable title and the opening screen keeps the Twitter handle visible', async t => {
  const browser = await launchBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({isMobile: mobile, hasTouch: mobile, timezoneId: 'America/Toronto'});
    await page.clock.install({time: new Date('2026-12-14T16:00:00Z')});
    await page.goto(file);
    await page.evaluate(() => document.fonts.ready);
    const metadata = JSON.parse(await page.innerText('script[type="application/ld+json"]'));
    assert.equal(metadata.url, await page.getAttribute('link[rel=canonical]', 'href'));
    assert.equal(metadata.image, await page.getAttribute('meta[property="og:image"]', 'content'));
    assert.deepEqual(await page.locator('h1').allInnerTexts(), [metadata.name]);
    const handle = page.locator('footer a[href="https://x.com/jasonwillems"]');
    assert.equal(await handle.innerText(), '@jasonwillems');
    assert.equal(await page.locator('footer a[href^="mailto:"]').count(), 0);
    assert.equal(await page.getAttribute('footer [data-site-link]', 'href'), metadata.author.url);
    const sizes = mobile ? [[320, 568], [375, 667], [390, 844]] :
      [[1280, 720], [1366, 768], [1280, 800], [1280, 801], [1440, 900], [1920, 1080]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({width, height});
      const nav = await page.locator('.nav').boundingBox();
      assert.ok(nav.height <= 64);
      const rect = await handle.evaluate(link => {
        const range = document.createRange();
        range.selectNodeContents(link);
        return range.getBoundingClientRect().toJSON();
      });
      assert.ok(rect.left >= 12 && rect.right <= width - 12 && rect.bottom <= height,
        'Twitter handle outside the opening viewport at ' + width + ' × ' + height);
    }
    await page.close();
  }
});

test('the eyes track the mouse only inside the logo and respect reduced motion', async t => {
  const browser = await launchBrowser(t);
  const page = await browser.newPage({hasTouch: true, reducedMotion: 'no-preference'});
  await page.goto(file);
  const eyes = page.locator('#eyes');
  const box = await eyes.boundingBox();
  const look = async (x, y) => {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
    return eyes.evaluate(async svg => {
      await Promise.all(svg.getAnimations({subtree: true}).map(a => a.finished));
      return [...svg.querySelectorAll('use')].map(p => {
        const {e, f} = p.getCTM();
        return [e, f];
      });
    });
  };
  const rest = await look(2, .5);
  const left = await look(.2, .2), right = await look(.85, .8);
  assert.equal(left.length, 2);
  left.forEach(([x, y], i) => assert.ok(x < right[i][0] && y < right[i][1]));
  assert.deepEqual(await look(1.5, .5), rest);
  await page.emulateMedia({reducedMotion: 'reduce'});
  assert.deepEqual(await look(.2, .2), rest);
});

test('GA4 runs only in production and counts plays separately from page views', async t => {
  const browser = await launchBrowser(t);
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
  await freezeClock(page);
  await page.goto(preview + '/sites/eyeball-it/');
  await page.click('#submit');
  assert.equal(await page.evaluate(() => window.dataLayer), undefined);
  assert.deepEqual(tags, []);

  const canonical = origin + '/sites/eyeball-it/';
  await page.goto(origin + '/sites/eyeball/?utm_source=legacy#play');
  await page.waitForURL(canonical + '?utm_source=legacy#play');
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), canonical);
  const events = () => page.evaluate(() => window.dataLayer
    .filter(call => call[0] === 'event').map(call => [call[1], call[2]]));
  assert.deepEqual(tags, ['https://www.googletagmanager.com/gtag/js?id=G-Q5N6H3PVG2']);
  assert.deepEqual(await page.evaluate(() => window.dataLayer
    .filter(call => call[0] === 'config').map(call => call[1])), ['G-Q5N6H3PVG2']);
  assert.deepEqual(await events(), []);
  await page.click('nav [data-action=library]');
  await page.locator('#choices button').filter({hasText:'Angles'}).click();
  await page.click('#submit');
  await page.getByRole('button', {name:'Start daily quiz'}).click();
  const expected = [['eyeball_challenge_complete', {play_mode: 'practice', challenge_name: 'Angles'}]];
  assert.deepEqual(await events(), expected);

  const quiz = game.categories[0];
  const category = {play_mode: 'category', category_name: quiz.name};
  expected.push(['eyeball_round_start', category]);
  for (let visit = 0; visit < 2; visit++) {
    await page.click('nav [data-action=library]');
    await page.click('[data-view=categories]');
    await page.click('[data-quiz="0"]');
    if (!visit) await page.click('.quiz-back');
  }
  for (const [name] of quiz.entries) {
    await page.click('#submit');
    await page.click('#submit');
    expected.push(['eyeball_challenge_complete', {...category, challenge_name: name}]);
  }
  expected.push(['eyeball_round_complete', category]);
  assert.deepEqual(await events(), expected);
  await page.getByRole('button', {name:'Start daily quiz'}).click();

  for (const mode of ['daily', 'replay', 'extra']) {
    const set = mode === 'extra' ? 1 : 0;
    if (mode !== 'daily') await page.click(mode === 'replay' ? '[data-action=retry]' : '[data-action=new]');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    const context = {play_mode: mode, round_number: set + 1};
    expected.push(['eyeball_round_start', context]);
    assert.deepEqual(await events(), expected);
    for (const card of game.round(0, set)) {
      if (card.flash || card.input === 'time' || card.input === 'speed') {
        await page.click('#submit');
        await page.clock.fastForward(card.flash || card.target || 1000);
      }
      if (card.input === 'pick') await page.keyboard.press('ArrowRight');
      if (card.input === 'tiles' || card.input === 'sequence') await pickRow(page);
      await page.click('#submit');
      expected.push(['eyeball_challenge_complete', {...context, challenge_name: card.name}]);
      await page.click('#submit');
    }
    expected.push(['eyeball_round_complete', context]);
    assert.deepEqual(await events(), expected);
  }
  assert.equal(tags.length, 1);
});
