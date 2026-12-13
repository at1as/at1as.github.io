(function() {
  'use strict';
  const root = document.getElementById('usb-fit-demo');
  if (!root) return;

  const one = selector => root.querySelector(selector);
  const many = selector => Array.from(root.querySelectorAll(selector));
  const bench = one('.u-bench');
  const plug = one('.u-plug');
  const hit = one('.u-hit');
  const mark = one('.u-mark');
  const portmark = one('#uf-port-mark');
  const pins = many('.u-pin');
  const leads = one('#uf-lead');
  const books = one('#uf-notebook');
  const goals = many('[data-job]');

  // Each pair is rear/front on the Macs and left/right on the 2024 G14.
  // The SSD supports 10 Gbps USB and USB 2 fallback. The display uses
  // DisplayPort over USB-C, so it doesn't need a Thunderbolt host.
  const pc = {
    neo: { name: 'MacBook Neo', ports: ['Rear port', 'Front port'], video: [true, false], inlet: [true, true], fast: [true, false] },
    pro: { name: 'MacBook Pro', ports: ['Rear port', 'Front port'], video: [true, true], inlet: [true, true], fast: [true, true] },
    g14: { name: 'ASUS G14', ports: ['Left port', 'Right port'], video: [true, true], inlet: [true, false], fast: [true, true] }
  };
  const sources = { power: '100 W charger', video: 'USB-C monitor', data: '10 Gbps SSD' };
  const ok = (title, msg) => ({ grade: 'works', title, msg });
  const no = (where, title, msg) => ({ grade: 'fails', where, title, msg });

  function checkConnection({ job, lead, notebook, pin }) {
    const model = pc[notebook];
    const isG14 = notebook === 'g14';
    if (job === 'power') {
      if (!model.inlet[pin]) return no('port', 'No charging', 'The right port handles data and video, not charging. Only the left port accepts power.');
      return ok('Charging', isG14 ? 'Above 5% battery, the left port accepts this 100 W charger.' : 'Both ports accept power. All three cables can charge this Mac.');
    }

    if (job === 'video') {
      if (lead !== 'tb' && !model.video[pin]) {
        return no('both', 'No signal', 'Neither this cable nor the ' + (isG14 ? 'right' : 'front') + ' port carries video.');
      }
      if (lead !== 'tb') {
        return no('cable', 'No signal', lead === 'only' ? 'This cable carries power only. The port supports video.' : 'This cable carries power and USB 2 data, but no video.');
      }
      if (!model.video[pin]) {
        return no('port', 'No signal', isG14 ? 'The cable works. Only the left port supports video.' : 'The cable works. Only the rear port, near the hinge, supports video.');
      }
      const picture = {
        pro: 'Both ports can send a DisplayPort signal over this cable.',
        g14: 'Both ports can send a DisplayPort signal over this cable.',
        neo: 'The rear port sends video over this cable using DisplayPort.'
      };
      return ok('Picture on screen', picture[notebook]);
    }

    if (lead === 'only') return no('cable', 'Drive not detected', 'The cable can power the drive, but it can’t transfer files.');
    if (lead === 'charge' || !model.fast[pin]) {
      const where = lead !== 'charge' ? 'port' : model.fast[pin] ? 'cable' : 'both';
      const why = {
        both: 'Both the cable and the front port are limited to USB 2.',
        cable: 'The cable limits this 10 Gbps drive to USB 2.',
        port: 'The front port limits this 10 Gbps drive to USB 2.'
      };
      return { grade: 'limited', where, title: 'Up to 480 Mbps', msg: why[where] };
    }
    return ok('Up to 10 Gbps', 'The cable and port both support the drive’s full USB link speed.');
  }

  let choice = { job: 'video', lead: 'tb', notebook: 'neo', pin: 0 };
  let result;
  let drag = null;
  let anim = 0;
  let tip = null;

  function sync() {
    const { job, lead, notebook, pin } = choice;
    const model = pc[notebook];
    result = checkConnection(choice);
    const pass = result.grade === 'works';
    root.dataset.grade = result.grade;
    root.dataset.lead = lead;
    root.dataset.notebook = notebook;
    leads.value = lead;
    books.value = notebook;
    goals.forEach(b => b.setAttribute('aria-pressed', b.dataset.job === job));
    many('[data-source]').forEach(a => a.toggleAttribute('hidden', a.dataset.source !== job));
    one('#uf-picture').style.display = pass ? '' : 'none';
    one('.u-blank').hidden = job !== 'video';
    one('#uf-led').setAttribute('fill', pass ? '#baf2ca' : '#ffb481');
    one('#uf-drive-led').setAttribute('fill', result.grade === 'fails' ? '#313e40' : pass ? '#baf2ca' : '#ffe7b4');
    one('#uf-device').textContent = sources[job];
    one('#uf-model').textContent = model.name;
    one('#uf-cut1').setAttribute('d', notebook === 'g14' ? 'M219 125 221 131' : 'M23 128 19 133');
    pins.forEach((b, i) => {
      b.setAttribute('aria-pressed', pin === i);
      b.querySelector('.u-pinname').textContent = model.ports[i];
      const hint = notebook === 'g14' ? '' : i ? ', nearer the trackpad' : ', nearer the hinge';
      b.setAttribute('aria-label', model.name + ', ' + model.ports[i] + hint);
    });
    const symbol = { works: '✓', fails: '×', limited: '!' }[result.grade];
    one('.u-sign').textContent = symbol;
    one('.u-title').textContent = result.title;
    one('.u-msg').textContent = result.msg;
    mark.textContent = portmark.textContent = symbol;
  }

  // Map the ports in the laptop's 236 × 166 drawing to the enlarged targets.
  function layout() {
    const box = bench.getBoundingClientRect();
    const obj = one('.u-appliance').getBoundingClientRect();
    const laptop = one('.u-computer').getBoundingClientRect();
    const p = pins.map(e => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
    });
    const outletY = { power: 101, video: 81, data: 78 }[choice.job];
    const start = {
      x: obj.right - box.left - obj.width * (choice.job === 'video' ? 0.05 : 0.055),
      y: obj.top - box.top + obj.height * outletY / 150
    };
    const len = plug.getBoundingClientRect().width;
    const w = one('.u-socket').getBoundingClientRect().width;
    p.forEach((v, i) => {
      const across = choice.notebook === 'g14' && i === 1;
      const x = laptop.left - box.left + laptop.width * (across ? 220 : i ? 21 : 28) / 236;
      const y = laptop.top - box.top + laptop.height * (across ? 128 : i ? 130.5 : 121.5) / 166;
      const left = v.x + w / 2 + 7;
      const bottom = laptop.bottom - box.top + 3;
      const far = laptop.right - box.left + 2;
      // Route the G14's second leader below the chassis to the right edge.
      const d = across
        ? `M${left} ${v.y} L${laptop.left - box.left - 3} ${bottom} H${far - 5}
           L${far} ${bottom - 5} V${y + 5} L${far - 5} ${y} H${x}`
        : `M${left} ${v.y} H${left + (x - left) * 0.3} L${x - 8} ${y} H${x}`;
      one('#uf-guide' + i).setAttribute('d', d);
    });
    return { box, p, start, len, w };
  }

  function draw(g, t, free = false) {
    tip = t;
    const r = t.x - g.len + 3,
      a = g.start,
      dx = r - a.x;
    const bend = Math.max(13, dx * .54);
    const dy = Math.min(14, Math.abs(dx) * .11);
    const d = `M${a.x} ${a.y} C${a.x + bend} ${a.y + dy} ${r - bend * 0.8} ${t.y} ${r} ${t.y}`;
    [one('#uf-curve'), one('#uf-full'), one('#uf-fibre'), hit].forEach(path => path.setAttribute('d', d));
    plug.style.left = t.x + 'px';
    plug.style.top = t.y + 'px';
    mark.hidden = free || !result.where || result.where === 'port';
    portmark.hidden = free || !result.where || result.where === 'cable';
    if (!mark.hidden) {
      const track = one('#uf-full'),
        q = track.getPointAtLength(track.getTotalLength() * .49);
      mark.style.left = q.x + 'px';
      mark.style.top = q.y + 'px';
    }
    if (!portmark.hidden) {
      portmark.style.left = (t.x + g.w / 2 + 10) + 'px';
      portmark.style.top = t.y + 'px';
    }
  }

  // Ease the plug into its socket after a tap or a drop.
  function seat(animate = false) {
    cancelAnimationFrame(anim);
    const g = layout(),
      to = g.p[choice.pin],
      from = tip;
    if (!animate || !from || matchMedia('(prefers-reduced-motion: reduce)').matches || Math.hypot(to.x - from.x, to.y - from.y) < 2) {
      draw(g, to);
      return;
    }
    const start = performance.now();

    function frame(now) {
      const q = Math.min(1, Math.max(0, (now - start) / 190)),
        f = q * q * (3 - 2 * q);
      if (q === 1) { draw(g, to); return; }
      draw(g, {
        x: from.x + (to.x - from.x) * f - Math.sin(q * Math.PI) * Math.min(22, g.box.width * .035),
        y: from.y + (to.y - from.y) * f
      }, true);
      anim = requestAnimationFrame(frame);
    }
    anim = requestAnimationFrame(frame);
  }

  function clear() {
    drag = null;
    root.classList.remove('u-moving');
    pins.forEach(p => p.classList.remove('u-over'));
  }

  function set(patch, glide = false) {
    clear();
    choice = { ...choice, ...patch };
    sync();
    seat(glide);
  }
  leads.addEventListener('change', () => set({ lead: leads.value }));
  books.addEventListener('change', () => set({ notebook: books.value }));
  goals.forEach(b => b.addEventListener('click', () => set({ job: b.dataset.job })));

  // Pointer capture can produce a click on the original port after a drag.
  let suppressClick = false;
  pins.forEach((b, i) => b.addEventListener('click', e => {
    if (e.detail && suppressClick) return;
    set({ pin: i }, true);
  }));

  function down(e) {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppressClick = false;
    cancelAnimationFrame(anim);
    const g = layout(),
      v = tip || g.p[choice.pin];
    drag = { id: e.pointerId, g, x: e.clientX, y: e.clientY, orig: v, moved: false, target: null, wire: e.target === hit };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  [hit, plug, ...pins].forEach(b => b.addEventListener('pointerdown', down));

  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { g, x, y, orig, wire } = drag;
    if (!drag.moved && Math.hypot(e.clientX - x, e.clientY - y) < 4) return;
    drag.moved = true;
    root.classList.add('u-moving');
    const mx = e.clientX - g.box.left,
      my = e.clientY - g.box.top;
    const t = {
      x: Math.min(g.box.width - 5, Math.max(g.len + 3, wire ? mx + g.len * .5 : orig.x + e.clientX - x)),
      y: Math.max(14, Math.min(g.box.height - 14, wire ? my : orig.y + e.clientY - y))
    };
    let best = Infinity;
    drag.target = null;
    g.p.forEach((p, i) => {
      const distance = Math.min(Math.hypot((p.x - t.x) * .82, p.y - t.y), Math.hypot((p.x - mx) * .82, p.y - my));
      if (distance < Math.min(41, g.box.height * .222) && distance < best) {
        best = distance;
        drag.target = i;
      }
    });
    pins.forEach((p, i) => p.classList.toggle('u-over', i === drag.target));
    draw(g, t, true);
  }
  bench.addEventListener('pointermove', move);
  bench.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    move(e);
    const { moved, target } = drag;
    clear();
    suppressClick = moved;
    if (moved && target !== null) set({ pin: target }, true);
    else seat(true);
  });

  function revert(e) {
    if (!drag || (e && drag.id !== e.pointerId)) return;
    suppressClick = true;
    clear();
    seat(true);
  }
  bench.addEventListener('lostpointercapture', revert);
  bench.addEventListener('pointercancel', revert);
  window.addEventListener('blur', () => revert());
  window.addEventListener('keydown', e => { if (e.key === 'Escape') revert() });

  sync();
  root.hidden = false;
  seat();
  new ResizeObserver(() => { if (!drag) seat() }).observe(bench);
})();
