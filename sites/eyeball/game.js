(() => {
  const $ = id => document.getElementById(id);
  const scene = $('scene'), submit = $('submit'), controls = $('controls');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const eyes = $('eyes'), pupils = eyes.querySelectorAll('use');
  const centres = eyes.querySelectorAll('ellipse[cx]');
  function lookAtPointer(e) {
    if (e.pointerType !== 'mouse' || reducedMotion.matches) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(eyes.getScreenCTM().inverse());
    pupils.forEach((pupil, i) => {
      const x = centres[i].cx.baseVal.value, y = centres[i].cy.baseVal.value;
      // Keep each pupil inside its eye, even near the corners of the logo.
      const dx = (p.x - x) / 26, dy = (p.y - y) / 22;
      const d = Math.max(1, Math.hypot(dx, dy));
      pupil.style.transform = `translate(${x + 5 * dx / d}px, ${y + 8 * dy / d}px)`;
    });
  }
  function restEyes() {
    pupils.forEach(pupil => pupil.style.removeProperty('transform'));
  }
  eyes.addEventListener('pointerenter', lookAtPointer);
  eyes.addEventListener('pointermove', lookAtPointer);
  eyes.addEventListener('pointerleave', restEyes);
  eyes.addEventListener('pointercancel', restEyes);
  window.addEventListener('blur', restEyes);
  reducedMotion.addEventListener('change', restEyes);

  const {clamp} = Eyeball;
  const today = new Date();
  const day = (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(2026, 11, 14)) / 86400000;
  const date = today.toLocaleDateString('en', {month: 'long', day: 'numeric'});
  const icons = {
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
    next: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
    back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
    play: '<path d="M6 4v16l13-8Z" fill="currentColor"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
    retry: '<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>'
  };
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
  const picture = art => `<svg class="icon" viewBox="0 0 48 40" aria-hidden="true">${art}</svg>`;
  const points = score => `<span class="score"><svg viewBox="0 0 24 24" class="star" aria-hidden="true">
    <path d="M11 2.6Q12 .6 13 2.6L16 8l6 1q1.9.3.6 1.8l-4.4 4.5.9 6q.3 1.7-1.4.9L12 19.5l-5.7 2.7q-1.7.8-1.4-.9l.9-6-4.4-4.5Q.1 9.3 2 9l6-1Z"/></svg>
    <strong>${score} pts</strong></span>`;
  const tried = new Set();
  const pinMargin = 36;
  let cards, index, set = 0, practice = null, q;
  let roundMode, roundStarted;
  let pointer = null, started = 0, frame, timer, boardScale = 1;
  const total = () => cards.reduce((sum, card) => sum + (card.result?.score || 0), 0);
  const modalOpen = () => document.querySelector('dialog[open]');
  const isAiming = () => q?.phase === 'guess' && q.seek;

  function prepare(card) {
    card.phase = card.flash || card.input === 'time' ? 'ready' : 'guess';
    card.guess = card.initial;
    return card;
  }
  function track(event, fields = {}) {
    const context = practice ? {play_mode: 'practice'} : {play_mode: roundMode, round_number: set + 1};
    window.gtag?.('event', event, {...context, ...fields});
  }
  // A page view alone isn't a play. Count the first interaction once, even
  // if the player visits the library or restarts a timed question.
  function beginPlay() {
    if (practice || roundStarted) return;
    roundStarted = true;
    track('eyeball_round_start');
  }
  function startRound(mode) {
    roundMode = mode;
    roundStarted = false;
    cards = Eyeball.round(day, set).map(prepare);
    index = 0;
    showCurrent();
    if (mode !== 'daily') beginPlay();
  }
  function showCurrent() {
    stopAnimation();
    pointer = null;
    q = practice || cards[index];
    $('summary').hidden = !!q;
    $('game').hidden = !q;
    if (q) {
      $('board').style.removeProperty('--pin-height');
      $('prompt').innerHTML = q.prompt;
      render();
    } else {
      summary();
    }
    if (window.scrollY > 0) window.scrollTo(0, 0);
    $(q ? 'prompt' : 'total').focus({preventScroll: true});
  }
  function status() {
    if (practice) {
      return `<button class="quiet" data-action="resume">${icon('back')}Back to round</button>
        <span class="practice">Practice · ${q.name}</span>`;
    }
    const steps = cards.map((card, i) =>
      `<i class="${card.result ? 'done' : i === index ? 'active' : ''}"></i>`).join('');
    return `<span>Challenge ${index + 1} <span class="of">of 5</span></span>
      <div class="steps" aria-hidden="true">${steps}</div>${points(total())}`;
  }

  function draw() {
    if (!q) return;
    // A tall phone board can fit pins beyond a short desktop board's edges.
    // Keep enough height for the same guess after rotation, including on reveal.
    if (q.input === 'xy' && Math.abs(q.guess[1]) > 125) {
      q.extent = Math.max(q.extent || 0, Math.abs(q.guess[1]));
      $('board').style.setProperty('--pin-height', `${(q.extent + pinMargin) / 360 * 100}cqw`);
    }
    const w = scene.clientWidth, h = scene.clientHeight;
    if (!w || !h) return;
    const height = 720 * h / w;
    const k = Math.min(1.7, height / 270, Math.max(1, 690 / w));
    boardScale = k;
    scene.setAttribute('viewBox', `0 ${-height / 2} 720 ${height}`);
    const content = q.phase === 'ready' && q.flash
      ? `<g transform="translate(360 0) scale(${3.7 * k}) translate(-24 -20)">${q.icon}</g>`
      : q.draw(q.guess, !!q.result, k, q.reviewing ? 'review' : q.phase, performance.now() - started);
    scene.innerHTML = Eyeball.defs + content;
    if (q.result && !q.reviewing && !reducedMotion.matches) {
      scene.querySelector('animateMotion')?.beginElement();
    }
  }
  new ResizeObserver(draw).observe($('board'));

  function customInput() {
    controls.replaceChildren();
    if (q.phase !== 'guess') return;
    if (q.input === 'count') {
      controls.innerHTML = `<div class="count">
        <button aria-label="One fewer dot" data-step="-1">−</button>
        <input type="number" min="1" max="99" inputmode="numeric" aria-label="Number of dots" value="${q.guess}">
        <button aria-label="One more dot" data-step="1">+</button>
      </div>`;
    } else if (q.input === 'hue') {
      controls.innerHTML = `<div class="swatch" style="background:${Eyeball.hue(q.guess)}"></div>
        <input type="range" min="0" max="359" value="${q.guess}" aria-label="Colour">`;
    }
  }

  function action() {
    switch (q.phase) {
      case 'ready': return icon('play') + (q.start || 'Show me');
      case 'show': return q.animate ? 'Watch closely…' : 'Memorize…';
      case 'result':
        if (practice) return icon('retry') + 'Try again';
        return (index === 4 ? 'See results' : 'Next challenge') + icon('next');
      default: return q.input === 'time' ? icon('stop') + q.action : icon('lock') + 'Lock in guess';
    }
  }
  function shortcuts() {
    const key = name => `<kbd>${name}</kbd>`;
    if (q.phase === 'show') return '';
    const adjust = q.phase === 'guess' && q.input !== 'time';
    const arrows = ['count', 'y'].includes(q.input) ? ['↑', '↓'] : ['xy', 'tiles'].includes(q.input) ? ['←','↑','↓','→'] : ['←','→'];
    const verb = {pick: 'Select', tiles: 'Move', dial: 'Rotate'}[q.input] || 'Adjust';
    return (adjust ? `<span>${arrows.map(key).join('')} ${verb}</span>` : '') +
      (adjust && q.input === 'tiles' ? `<span>${key('Space')} Toggle</span>` : '') +
      `<span>${key('Enter')} ${adjust ? 'Lock in' : q.phase === 'result' ? (practice ? 'Try again' : 'Continue') : q.phase === 'ready' ? 'Start' : q.action}</span>`;
  }
  function updateTiles() {
    const left = q.count - q.guess.picks.length;
    submit.disabled = left > 0;
    submit.innerHTML = left ? `Select ${left}${left === q.count ? ' tiles' : ' more'}` : action();
    const i = q.guess.cursor;
    const focus = i < 0 ? '' : ` Row ${Math.floor(i / 5) + 1}, column ${i % 5 + 1}, ${q.guess.picks.includes(i) ? 'selected' : 'unselected'}.`;
    scene.setAttribute('aria-label', `Use arrow keys to move and Space to toggle. ${q.count - left} of ${q.count} selected.${focus}`);
    draw();
  }
  function render() {
    $('status').innerHTML = status();
    const hint = q.phase === 'result' ? q.name + ' · ' + q.result.score + ' / 100 points'
      : q.phase === 'show' || (q.phase === 'guess' && q.input === 'time') ? q.watch
      : q.phase === 'guess' && q.flash ? q.recall : q.hint;
    // Keep the board still through a flash, timed input or animated reveal,
    // even when the hint wraps on a phone.
    const currentHint = document.createElement('span');
    currentHint.textContent = hint;
    $('instructions').replaceChildren(currentHint);
    if (q.reveal || q.watch) {
      for (const text of [q.hint, q.watch, q.recall]) {
        if (!text || text === hint) continue;
        const spacer = document.createElement('span');
        spacer.textContent = text;
        spacer.setAttribute('aria-hidden', 'true');
        $('instructions').append(spacer);
      }
    }
    $('feedback').innerHTML = q.result ? `<b>${q.result.miss}</b><p>${q.result.detail}</p>` : '';
    $('review').hidden = !(q.review && q.result);
    if (!$('review').hidden) $('review').textContent = q.review[q.reviewing ? 1 : 0];
    submit.innerHTML = action();
    submit.disabled = q.phase === 'show' || (q.input === 'pick' && q.phase === 'guess' && q.guess < 0);
    $('more').hidden = !practice || !q.result;
    $('keys').innerHTML = shortcuts();
    if (isAiming()) {
      scene.setAttribute('tabindex', '0');
      scene.removeAttribute('aria-hidden');
      scene.setAttribute('role', 'group');
      scene.setAttribute('aria-label', hint + ' Use arrow keys to ' + (q.input === 'pick' ? 'select.' : 'adjust.'));
      scene.dataset.axis = q.input;
    } else {
      scene.removeAttribute('tabindex');
      scene.setAttribute('aria-hidden', 'true');
      scene.removeAttribute('data-axis');
    }
    customInput();
    if (isAiming() && q.input === 'tiles') updateTiles();
    else draw();
  }

  function stopAnimation() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  }
  function animate() {
    const clock = q.input === 'time';
    if (clock) q.guess = performance.now() - started;
    draw();
    if (!clock || q.guess < q.target * 1.15) frame = requestAnimationFrame(animate);
  }
  function toggleReview() {
    stopAnimation();
    q.reviewing = !q.reviewing;
    if (q.reviewing && (q.reveal || q.animate)) {
      started = performance.now();
      frame = requestAnimationFrame(animate);
      timer = setTimeout(toggleReview, q.reveal || q.flash);
    }
    render();
  }
  // Interrupting a reveal or clock restarts just that question, never the round.
  function interrupt() {
    pointer = null;
    if (q?.reviewing) return toggleReview();
    if (!q || !(q.phase === 'show' || (q.input === 'time' && q.phase === 'guess'))) return;
    stopAnimation();
    prepare(q);
    render();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });

  function advance() {
    if (!q || submit.disabled || modalOpen()) return;
    if (q.phase === 'result') {
      if (practice) practice = prepare(Eyeball.practise(practice.index));
      else index++;
      showCurrent();
      return;
    }
    beginPlay();
    if (q.phase === 'ready') {
      started = performance.now();
      if (q.animate) frame = requestAnimationFrame(animate);
      if (q.flash) {
        q.phase = 'show';
        timer = setTimeout(() => {
          cancelAnimationFrame(frame);
          q.phase = 'guess';
          render();
        }, q.flash);
      } else {
        q.phase = 'guess';
      }
    } else {
      pointer = null;
      if (q.input === 'time') {
        cancelAnimationFrame(frame);
        q.guess = performance.now() - started;
      }
      const result = Eyeball.grade(q, q.guess);
      if (!result) {
        prepare(q);
        render();
        $('feedback').textContent = 'That guess didn’t register. Please try again.';
        return;
      }
      q.result = result;
      q.phase = 'result';
      tried.add(q.name);
      track('eyeball_challenge_complete', {challenge_name: q.name});
      if (!practice && index === cards.length - 1) track('eyeball_round_complete');
      if (q.reveal && !reducedMotion.matches) return toggleReview();
    }
    render();
  }

  function summary() {
    const left = Eyeball.library.length - tried.size;
    $('summary').innerHTML = `
      <p>${set ? 'Extra round ' + set : 'Daily five · ' + date}</p>
      <h1 id="total" tabindex="-1"><em>${total()}</em> <small>/ 500</small></h1>
      <div>${cards.map(card => `<div class="result">
        ${picture(card.icon)}<div><strong>${card.name}</strong><p>${card.result.miss}</p></div>
        ${points(card.result.score)}
      </div>`).join('')}</div>
      <p>${left ? `${left} of ${Eyeball.library.length} challenge types left to try.` : `You’ve tried all ${Eyeball.library.length} types. Play again with new targets.`}</p>
      <div class="actions">
        <button class="primary" data-action="new">Play another five ${icon('next')}</button>
        <button class="secondary" data-action="retry">${icon('retry')} Replay this set</button>
      </div>
      <button class="quiet" data-action="library">Browse the challenge library</button>`;
  }

  function showChoices() {
    $('choices').innerHTML = Eyeball.library.map(([name, , art], i) =>
      `<button data-pick="${i}">${picture(art)}${name}${
        tried.has(name) ? '<span class="check" aria-label="Tried">✓</span>' :
        Eyeball.newest.includes(name) ? '<span class="new">New</span>' : ''
      }</button>`).join('');
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', e => {
      const b = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) dialog.close();
    });
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const {action, pick, step} = button.dataset;
    if (button === submit) advance();
    if (step) adjust(Number(step), 0);
    if (pick !== undefined) {
      $('library').close();
      practice = prepare(Eyeball.practise(Number(pick)));
      showCurrent();
    }
    switch (action) {
      case 'help':
      case 'library':
        interrupt();
        if (action === 'library') showChoices();
        $(action).showModal();
        break;
      case 'close': modalOpen().close(); break;
      case 'review': toggleReview(); break;
      case 'resume':
        interrupt();
        practice = null;
        showCurrent();
        break;
      case 'new': set++; startRound('extra'); break;
      case 'retry': startRound('replay'); break;
    }
  });
  controls.addEventListener('input', e => {
    submit.disabled = !e.target.validity.valid || !e.target.value;
    if (submit.disabled) return;
    beginPlay();
    q.guess = Number(e.target.value);
    if (q.input === 'hue') controls.firstChild.style.background = Eyeball.hue(q.guess);
  });

  function place(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    beginPlay();
    q.guess = q.seek(x, y, scene.viewBox.baseVal.height / 2 - pinMargin, boardScale, q.guess);
    if (q.input === 'tiles') return updateTiles();
    if (q.input === 'pick') submit.disabled = false;
    draw();
  }
  function aim(e) {
    const matrix = scene.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    place(p.x, p.y);
  }
  scene.addEventListener('pointerdown', e => {
    if (!isAiming() || !e.isPrimary || e.button !== 0) return;
    // One toggle per tap, even if the finger moves across other tiles.
    if (q.input === 'tiles') return aim(e);
    pointer = e.pointerId;
    scene.setPointerCapture(pointer);
    aim(e);
  });
  scene.addEventListener('pointermove', e => {
    if (e.pointerId === pointer && isAiming()) aim(e);
  });
  scene.addEventListener('pointerup', e => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    if (isAiming()) aim(e);
  });
  scene.addEventListener('lostpointercapture', e => {
    if (e.pointerId === pointer) pointer = null;
  });

  function adjust(dx, dy) {
    beginPlay();
    const diff = dx || -dy;
    if (q.input === 'xy') {
      return place(q.guess[0] + dx * 2, q.guess[1] + dy * 2);
    } else if (q.input === 'tiles') {
      q.guess = q.move(q.guess, dx, dy);
      return updateTiles();
    } else if (q.input === 'dial') {
      q.guess = q.move(q.guess, diff);
    } else if (q.input === 'pick') {
      q.guess = q.move(q.guess, Math.sign(diff));
      submit.disabled = false;
    } else if (q.input === 'count' || q.input === 'hue') {
      const input = controls.querySelector('input');
      input.value = clamp(q.guess + diff, Number(input.min), Number(input.max));
      input.dispatchEvent(new Event('input', {bubbles: true}));
    } else if (q.input === 'angle') {
      q.guess = clamp(q.guess + (-dx || -dy) * q.step, 0, 180);
    } else {
      q.guess = clamp(q.guess + diff * (q.step || .0025), q.min || 0, q.max || 1);
    }
    draw();
  }
  document.addEventListener('keydown', e => {
    if (!q || modalOpen() || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.closest('button') && e.target !== submit) return;
      e.preventDefault();
      if (e.key === ' ' && q.input === 'tiles' && q.phase === 'guess') {
        if (!e.repeat) q.guess = q.select(q.guess);
        return updateTiles();
      }
      if (!e.repeat) advance();
    } else if (e.key.startsWith('Arrow') && q.phase === 'guess' && q.input !== 'time') {
      e.preventDefault();
      const amount = e.shiftKey ? 5 : 1;
      adjust(({ArrowLeft: -1, ArrowRight: 1}[e.key] || 0) * amount,
             ({ArrowUp: -1, ArrowDown: 1}[e.key] || 0) * amount);
    }
  });

  startRound('daily');
})();
