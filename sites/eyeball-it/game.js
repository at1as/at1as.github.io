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
  // Keep the daily/extra round and each category's place for this page session.
  const quizzes = new Map();
  let mainRound, round, practice = null, q;
  let pointer = null, drag = null, started = 0, frame, timer, boardScale = 1;
  const total = () => round.cards.reduce((sum, card) => sum + (card.result?.score || 0), 0);
  const modalOpen = () => document.querySelector('dialog[open]');
  const isAiming = () => q?.phase === 'guess' && q.seek;

  function prepare(card) {
    card.phase = card.flash || card.input === 'time' || card.input === 'speed' ? 'ready' : 'guess';
    card.guess = card.initial;
    return card;
  }
  function track(event, fields = {}) {
    const context = practice ? {play_mode: 'practice'}
      : round.category ? {play_mode: 'category', category_name: round.category.name}
      : {play_mode: round.mode, round_number: round.set + 1};
    window.gtag?.('event', event, {...context, ...fields});
  }
  // A page view alone isn't a play. Count the first interaction once, even
  // if the player visits the library or restarts a timed question.
  function beginPlay() {
    if (practice || round.started) return;
    round.started = true;
    track('eyeball_round_start');
  }
  function startRound(mode, set = 0) {
    round = mainRound = {mode, set, cards: Eyeball.round(day, set).map(prepare), index: 0};
    showCurrent();
    if (mode !== 'daily') beginPlay();
  }
  function startQuiz(category) {
    practice = null;
    if (!quizzes.has(category)) {
      quizzes.set(category, {category, cards: Eyeball.quiz(category).map(prepare), index: 0});
    }
    round = quizzes.get(category);
    showCurrent();
    beginPlay();
  }
  function showCurrent() {
    stopAnimation();
    pointer = drag = null;
    q = practice || round.cards[round.index];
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
  function quizLink(target) {
    if (target.index === target.cards.length) {
      const type = target.category ? 'category' : target.set ? 'round' : 'daily';
      return icon('back') + `View ${type} results`;
    }
    if (!target.started) return icon('play') + 'Start daily quiz';
    if (target.category) return icon('back') + 'Resume category quiz';
    return icon('back') + (target.set ? 'Resume extra round' : 'Resume daily quiz');
  }
  function status() {
    const {cards, index, category} = round;
    if (practice) {
      return `<button class="quiet" data-action="resume">${quizLink(round)}</button>
        <span class="practice">Practice<span>· ${q.name}</span></span>`;
    }
    const steps = cards.map((card, i) =>
      `<i class="${card.result ? 'done' : i === index ? 'active' : ''}"></i>`).join('');
    const back = category ? `<button class="quiet quiz-back" data-action="resume">${quizLink(mainRound)}</button>` : '';
    return `${back}<span>${category ? category.name + ' ·' : 'Challenge'} ${index + 1} <span class="of">of ${cards.length}</span></span>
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
      : q.draw(q.guess, !!q.result, k, q.reviewing ? 'review' : q.phase, performance.now() - started,
        drag?.moving ? drag : null);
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
        return (round.index === round.cards.length - 1 ? 'See results' : 'Next challenge') + icon('next');
      default: return q.input === 'time' ? icon('stop') + q.action : icon('lock') + 'Lock in guess';
    }
  }
  function shortcuts() {
    const key = name => `<kbd>${name}</kbd>`;
    if (q.phase === 'show') return '';
    const adjust = q.phase === 'guess' && q.input !== 'time';
    if (adjust && q.input === 'sequence') {
      return `<span>${key('A')}${key('B')}${key('C')}${key('D')} Pick</span>` +
        `<span>${key('Backspace')} Undo</span><span>${key('Enter')} Lock in</span>`;
    }
    const arrows = ['count', 'y'].includes(q.input) ? ['↑', '↓'] : ['xy', 'tiles'].includes(q.input) ? ['←','↑','↓','→'] : ['←','→'];
    const verb = {pick: 'Select', tiles: 'Move', order: 'Move', dial: 'Rotate'}[q.input] || 'Adjust';
    return (adjust ? `<span>${arrows.map(key).join('')} ${verb}</span>` : '') +
      (adjust && q.input === 'tiles' ? `<span>${key('Space')} Toggle</span>` : '') +
      (adjust && q.input === 'order' ? `<span>${key('Space')} Pick / swap</span>` : '') +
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
  function updateSequence() {
    const {picks, cursor} = q.guess;
    const letters = picks.map(i => 'ABCD'[i]).join(' ');
    const focus = cursor < 0 ? '' : ` Circle ${'ABCD'[cursor]} focused.`;
    scene.setAttribute('aria-label', `Use A to D or arrows and Space to pick. Backspace to undo. ${picks.length} of ${q.count} chosen. ${letters}.${focus}`);
    submit.disabled = picks.length < q.count;
    submit.innerHTML = submit.disabled ? `${picks.length} of ${q.count} picked` : action();
    $('undo').disabled = !picks.length;
    draw();
  }
  function render() {
    $('status').innerHTML = status();
    const hint = q.phase === 'result' ? q.name + ' · ' + q.result.score + ' / 100 points'
      : q.phase === 'show' || (q.phase === 'guess' && !q.flash && q.watch) ? q.watch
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
    $('undo').hidden = !(q.input === 'sequence' && q.phase === 'guess');
    $('keys').innerHTML = shortcuts();
    if (isAiming()) {
      scene.setAttribute('tabindex', '0');
      scene.removeAttribute('aria-hidden');
      scene.setAttribute('role', 'group');
      const keys = q.input === 'order' ? 'Use the arrow keys to move and Space to pick or swap shades.'
        : 'Use arrow keys to ' + (q.input === 'pick' ? 'select.' : 'adjust.');
      scene.setAttribute('aria-label', hint + ' ' + keys);
      scene.dataset.axis = q.input;
    } else {
      scene.removeAttribute('tabindex');
      scene.setAttribute('aria-hidden', 'true');
      scene.removeAttribute('data-axis');
    }
    customInput();
    if (isAiming() && q.input === 'sequence') updateSequence();
    else if (isAiming() && q.input === 'tiles') updateTiles();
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
    pointer = drag = null;
    if (q?.reviewing) return toggleReview();
    if (q?.input === 'speed' && q.phase === 'guess') {
      stopAnimation();
      q.phase = 'ready';
      q.offset = 0;
      return render();
    }
    if (q?.input === 'order') return draw();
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
      else {
        round.index++;
        if (round.category && round.index === round.cards.length) quizzes.delete(round.category);
      }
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
      pointer = drag = null;
      cancelAnimationFrame(frame);
      if (q.input === 'time') q.guess = performance.now() - started;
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
      if (!practice && round.index === round.cards.length - 1) track('eyeball_round_complete');
      if (q.reveal && !reducedMotion.matches) return toggleReview();
    }
    render();
  }

  function summary() {
    const {category, set, cards} = round;
    const left = Eyeball.library.length - tried.size;
    const title = category ? category.name + ' · Quiz' : set ? 'Extra round ' + set : 'Daily five · ' + date;
    const actions = category ? `
      <div class="actions">
        <button class="primary" data-action="categories">More categories ${icon('next')}</button>
        <button class="secondary" data-action="quiz-again">${icon('retry')} Play again</button>
      </div>
      <button class="quiet" data-action="resume">${quizLink(mainRound)}</button>` : `
      <p>${left ? `${left} of ${Eyeball.library.length} challenge types left to try.` : `You’ve tried all ${Eyeball.library.length} types. Play again with new targets.`}</p>
      <div class="actions">
        <button class="primary" data-action="new">Play another five ${icon('next')}</button>
        <button class="secondary" data-action="retry">${icon('retry')} Replay this set</button>
      </div>
      <button class="quiet" data-action="library">Browse the challenge library</button>`;
    $('summary').innerHTML = `
      <p>${title}</p>
      <h2 id="total" tabindex="-1"><em>${total()}</em> <small>/ ${cards.length * 100}</small></h2>
      <div>${cards.map(card => `<div class="result">
        ${picture(card.icon)}<div><strong>${card.name}</strong><p>${card.result.miss}</p></div>
        ${points(card.result.score)}
      </div>`).join('')}</div>
      ${actions}`;
  }

  function showChoices(view) {
    const grouped = view === 'categories';
    for (const button of $('library').querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', button.dataset.view === view);
    }
    $('choices').hidden = grouped;
    $('categories').hidden = !grouped;
    $('library-hint').textContent = grouped
      ? 'Choose a category to play all its challenges in one quiz.'
      : 'Pick a challenge to practise. Your round will wait for you.';
    if (grouped) {
      $('categories').innerHTML = Eyeball.categories.map((category, i) => {
        const {name, entries} = category;
        const quiz = quizzes.get(category);
        const label = quiz ? `Resume · ${quiz.index + 1} of ${entries.length}` : `${entries.length} challenges`;
        return `<button data-quiz="${i}">
          ${picture(entries[0][2])}
          <span class="category-info"><strong>${name}</strong><span>${entries.map(([title]) => title).join('&nbsp;· ')}</span></span>
          <span class="quiz-size${quiz ? ' in-progress' : ''}">${label}</span>${icon('next')}
        </button>`;
      }).join('');
      return;
    }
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
    const {action, pick, step, view, quiz} = button.dataset;
    if (view) showChoices(view);
    if (quiz !== undefined) {
      $('library').close();
      startQuiz(Eyeball.categories[quiz]);
    }
    if (button === submit) advance();
    if (step) adjust(Number(step), 0);
    if (pick !== undefined) {
      $('library').close();
      practice = prepare(Eyeball.practise(Number(pick)));
      showCurrent();
    }
    switch (action) {
      case 'help':
        interrupt();
        $('help').showModal();
        break;
      case 'library':
      case 'categories':
        interrupt();
        showChoices(action === 'categories' ? 'categories' : 'all');
        $('library').showModal();
        $('library').scrollTop = 0;
        break;
      case 'close': modalOpen().close(); break;
      case 'undo':
        q.guess = q.undo(q.guess);
        updateSequence();
        scene.focus({preventScroll: true});
        break;
      case 'review': toggleReview(); break;
      case 'resume':
        interrupt();
        if (practice) practice = null;
        else round = mainRound;
        showCurrent();
        break;
      case 'quiz-again': startQuiz(round.category); break;
      case 'new': startRound('extra', round.set + 1); break;
      case 'retry': startRound('replay', round.set); break;
    }
  });
  controls.addEventListener('input', e => {
    submit.disabled = !e.target.validity.valid || !e.target.value;
    if (submit.disabled) return;
    beginPlay();
    q.guess = Number(e.target.value);
    if (q.input === 'hue') controls.firstChild.style.background = Eyeball.hue(q.guess);
  });

  function setGuess(value) {
    q.changeSpeed?.(value, performance.now() - started);
    q.guess = value;
  }
  function place(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    beginPlay();
    setGuess(q.seek(x, y, scene.viewBox.baseVal.height / 2 - pinMargin, boardScale, q.guess));
    if (q.input === 'sequence') return updateSequence();
    if (q.input === 'tiles') return updateTiles();
    if (q.input === 'pick') submit.disabled = false;
    draw();
  }
  function aim(e) {
    const matrix = scene.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (q.input === 'order') {
      const i = q.seek(p.x);
      if (e.type === 'pointerdown') {
        if (p.x < 50 || p.x > 670 || p.y < -90 * boardScale || p.y > 60 * boardScale) return;
        beginPlay();
        drag = {from: i, start: p.x};
      } else if (drag && e.type === 'pointermove') {
        drag.x = p.x;
        drag.moving = Math.abs(p.x - drag.start) > 8;
      } else if (drag && e.type === 'pointerup') {
        q.guess = drag.from === i ? q.select(q.guess, i) : q.swap(q.guess, drag.from, i);
        drag = null;
      }
      return draw();
    }
    place(p.x, p.y);
  }
  scene.addEventListener('pointerdown', e => {
    if (!isAiming() || !e.isPrimary || e.button !== 0) return;
    // One toggle per tap, even if the finger moves across other tiles.
    if (q.input === 'tiles' || q.input === 'sequence') return aim(e);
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
    if (e.pointerId !== pointer) return;
    pointer = drag = null;
    if (q?.input === 'order') draw();
  });

  function adjust(dx, dy) {
    beginPlay();
    const diff = dx || -dy;
    if (q.input === 'xy') {
      return place(q.guess[0] + dx * 2, q.guess[1] + dy * 2);
    } else if (q.input === 'sequence') {
      q.guess = q.move(q.guess, diff);
      return updateSequence();
    } else if (q.input === 'tiles') {
      q.guess = q.move(q.guess, dx, dy);
      return updateTiles();
    } else if (q.input === 'dial') {
      q.guess = q.move(q.guess, diff);
    } else if (q.input === 'pick' || q.input === 'order') {
      q.guess = q.move(q.guess, Math.sign(diff), dy);
      submit.disabled = false;
    } else if (q.input === 'count' || q.input === 'hue') {
      const input = controls.querySelector('input');
      input.value = clamp(q.guess + diff, Number(input.min), Number(input.max));
      input.dispatchEvent(new Event('input', {bubbles: true}));
    } else if (q.input === 'angle') {
      q.guess = clamp(q.guess + (-dx || -dy) * q.step, 0, 180);
    } else {
      setGuess(clamp(q.guess + diff * (q.step || .0025), q.min || 0, q.max || 1));
    }
    draw();
  }
  document.addEventListener('keydown', e => {
    if (!q || modalOpen() || e.altKey || e.metaKey || e.ctrlKey) return;
    if (q.input === 'sequence' && q.phase === 'guess' && (e.key === 'Backspace' || /^[a-d]$/i.test(e.key))) {
      e.preventDefault();
      if (e.repeat) return;
      q.guess = e.key === 'Backspace' ? q.undo(q.guess) : q.select(q.guess, 'abcd'.indexOf(e.key.toLowerCase()));
      return updateSequence();
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.closest('button') && e.target !== submit) return;
      e.preventDefault();
      if (e.key === ' ' && q.select && q.phase === 'guess') {
        if (!e.repeat) q.guess = q.select(q.guess);
        if (q.input === 'sequence') return updateSequence();
        return q.input === 'tiles' ? updateTiles() : draw();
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
