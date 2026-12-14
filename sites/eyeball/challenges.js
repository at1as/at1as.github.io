// Every board is 720 drawing units wide with its horizontal centreline at y = 0.
// k scales small controls on narrow screens. Guesses stay in the same units on resize.
const Eyeball = (() => {
  const white = '#faf9ff', violet = '#9684ff', yellow = '#ffdb66', mint = '#60efbd';
  const grey = '#9699b4', dark = '#383c55', ink = '#191a2a', stripes = 'url(#stripes)';
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const deg = Math.PI / 180;
  const pretty = (n, places = 1) => Number(n.toFixed(places));
  const rect = (x, y, w, h, fill, r = 0, outline = 'none', width = 2) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${outline}" stroke-width="${width}"/>`;
  const dot = (x, y, r, fill, outline = 'none', width = 2) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${outline}" stroke-width="${width}"/>`;
  const path = (d, stroke, width = 3, fill = 'none', dash = '') =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${dash || 'none'}"/>`;
  const line = (x, y, u, v, ...style) => path(`M${x} ${y}L${u} ${v}`, ...style);
  const label = (x, y, text, color, size) =>
    `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" font-size="${size}">${text}</text>`;
  function grip(x, y, k, vertical = false) {
    return `<g class="handle" transform="translate(${x} ${y}) scale(${k}) rotate(${vertical ? 90 : 0})">` +
      dot(0, 0, 22, white) + path('M-5 -5l-5 5 5 5M5 -5l5 5-5 5', ink, 2.8) + '</g>';
  }
  const marker = (x, y, h, k) => line(x, y - h, x, y + h, mint, 3.5 * k, 'none', '8 7');
  function divider(x, h, k, solved) {
    return line(x, -h, x, h, white, 4 * k) + (solved ? '' : grip(x, 0, k));
  }
  function pin([x, y], k, solved) {
    return dot(x, y, 13 * k, violet, white, 3 * k) + dot(x, y, 3 * k, white) +
      (solved ? '' : dot(x, y, 20 * k, 'none', '#ffffff50', 1.5 * k));
  }
  function comparePoints(guess, target, k) {
    return line(...guess, ...target, mint, 2.5 * k, 'none', '5 6') +
      dot(...target, 17 * k, 'none', mint, 3 * k) + dot(...target, 5 * k, mint);
  }
  const along = (x, left, right) => clamp((x - left) / (right - left), 0, 1);
  const percent = (v) => pretty(v * 100) + '%';
  const seconds = (ms) => (ms / 1000).toFixed(2) + ' s';
  const pointsOff = (err) => `${pretty(err * 100)} percentage point${pretty(err * 100) === 1 ? '' : 's'} off`;
  function proportion(guess, target) {
    const err = Math.abs(guess - target);
    return [err, pointsOff(err), `You chose ${percent(guess)}. The target was ${percent(target)}.`];
  }
  function pointChallenge(target) {
    return {
      input: 'xy', initial: [360, 0], half: 48,
      // Every generated target fits within ±125, even before the first layout.
      seek(x, y, limit) {
        const maxY = Number.isFinite(limit) ? Math.max(125, limit) : 125;
        return [clamp(x, 32, 688), clamp(y, -maxY, maxY)];
      },
      evaluate(guess) {
        const dist = Math.hypot(guess[0] - target[0], guess[1] - target[1]);
        return [dist, `Off by ${percent(dist / 720)} of the board width`, 'Your pin is purple. The mint ring marks the target.'];
      }
    };
  }
  function fill(rand) {
    const target = rand(18, 82, 45, 55) / 100;
    return {
      prompt: `Fill <em>${percent(target)}</em> of the rectangle`,
      hint: 'Drag the divider to adjust the purple area.',
      initial: target < .5 ? .56 : .32, half: .075,
      seek: x => along(x, 64, 656),
      draw(g, solved, k) {
        const h = 77 * k, x = 64 + 592 * g;
        return `<clipPath id="frame">${rect(64, -h, 592, 2 * h, white, 12 * k)}</clipPath>` +
          rect(64, -h, 592, 2 * h, '#35394f', 12 * k) +
          `<g clip-path="url(#frame)">${rect(64, -h, 592 * g, 2 * h, stripes)}</g>` +
          rect(64, -h, 592, 2 * h, 'none', 12 * k, '#a8adc7', 2.2 * k) +
          divider(x, h + 15 * k, k, solved) +
          (solved ? marker(64 + 592 * target, 0, h + 23 * k, k) : '');
      },
      evaluate: g => proportion(g, target)
    };
  }

  function angle(rand) {
    const target = rand(22, 158, 84, 96);
    return {
      prompt: `Set the angle to <em>${target}°</em>`,
      hint: 'Drag the white dot to rotate the purple arm.',
      initial: target < 85 ? 115 : 50, half: 13, step: .5, input: 'angle',
      seek: (x, y) => y > 100 ? (x > 360 ? 0 : 180) : Math.atan2(100 - y, x - 360) / deg,
      draw(g, solved, k) {
        const end = (a, r) => [360 + r * Math.cos(a * deg), 100 - r * Math.sin(a * deg)];
        const [x, y] = end(g, 202);
        return path(`M360 100h84A84 84 0 0 0 ${end(g, 84)}Z`, 'none', 0, '#9583ff44') +
          path(`M444 100A84 84 0 0 0 ${end(g, 84)}`, violet, 3 * k) +
          line(360, 100, 594, 100, grey, 6 * k) +
          line(360, 100, x, y, violet, 7 * k) + dot(360, 100, 8 * k, white) +
          dot(x, y, 13 * k, white, violet, 4) +
          (solved ? line(360, 100, ...end(target, 225), mint, 4 * k, 'none', '8 7') : '');
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, pretty(err) + '° off', `Your angle was ${pretty(g)}°. The target was ${target}°.`];
      }
    };
  }

  function position(rand) {
    const target = [rand(92, 628, 300, 420), rand(-100, 100)];
    return {
      ...pointChallenge(target),
      prompt: 'Remember the <em>spot</em>',
      hint: 'A dot will appear for two seconds. Remember its position.',
      watch: 'Keep your eye on the dot.',
      recall: 'Place the pin where you saw the yellow dot.',
      flash: 2000,
      draw(g, solved, k, phase) {
        if (phase === 'show') return dot(...target, 12 * k, yellow);
        return pin(g, k, solved) + (solved ? comparePoints(g, target, k) : '');
      }
    };
  }

  function stopwatch(rand) {
    const target = 100 * rand(32, 76, 49, 51);
    return {
      prompt: `Stop at <em>${target / 1000} seconds</em>`,
      hint: 'Start the clock, then stop it by feel.',
      watch: 'Stop the clock when you think the time is up.',
      input: 'time', action: 'Stop clock', start: 'Start clock', half: 650, target,
      draw(g, solved, k, phase) {
        const face = phase === 'guess' ? '• • •' : solved ? seconds(g) : '0.00 s';
        return `<g transform="translate(360 5) scale(${k})">` +
          path('M0 -88v-13m-12 0h24M61 -61l12 -13', grey, 8) +
          dot(0, 0, 87, '#24263a', violet, 6) +
          Array.from({length: 12}, (_, i) => `<path d="M0 -70v7" stroke="${grey}" stroke-width="3" stroke-linecap="round" transform="rotate(${30 * i})"/>`).join('') +
          label(0, 10, face, solved ? mint : white, 30) + '</g>';
      }
    };
  }

  function balance(rand) {
    // The beam is weightless. Each square has the same mass.
    const columns = [rand(1, 2), rand(4, 6), rand(8, 10), rand(12, 13)];
    const stacks = [1, 1, rand(1, 2), rand(3, 4)];
    if (rand(0, 1)) stacks.reverse();
    const mass = stacks.reduce((a, b) => a + b);
    const target = columns.reduce((sum, col, i) => sum + col * stacks[i], 0) / mass / 14;
    const at = t => 80 + t * 560;
    return {
      prompt: 'Find the <em>balance point</em>',
      hint: 'Slide the support. Each block weighs the same and the beam is weightless.',
      initial: .5, half: .078, seek: x => along(x, 80, 640),
      draw(g, solved, k) {
        const blocks = stacks.map((count, i) => Array.from({length: count}, (_, j) =>
          rect(at(columns[i] / 14) - 17, -2 - 36 * j, 34, 34, stripes, 5, '#b8afff')).join('')).join('');
        return blocks + rect(80, 34, 560, 10, grey, 5) +
          path(`M${at(g)} 46l${-36 * k} ${56 * k}h${72 * k}Z`, white, 4, dark) +
          (solved ? marker(at(target), 0, 125 * k, k) : grip(at(g), 46 + 42 * k, k * .84));
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `Off by ${percent(err)} of the beam`, `Your support was at ${percent(g)}. It balances at ${percent(target)}.`];
      }
    };
  }

  function split(rand) {
    // Integrate a piecewise linear height profile. Each segment is a trapezoid.
    const top = [rand(28, 38), rand(40, 59), rand(75, 105), rand(65, 90), rand(88, 115), rand(55, 82)];
    const bottom = [rand(18, 38), rand(30, 60), rand(38, 60), rand(84, 105), rand(55, 87), rand(78, 104)];
    if (rand(0, 1)) { top.reverse(); bottom.reverse(); }
    const height = top.map((n, i) => n + bottom[i]);
    function area(t) {
      let sum = 0;
      for (let i = 0; i < 5; i++) {
        const f = clamp(t * 5 - i, 0, 1);
        sum += f * (height[i] + f * (height[i + 1] - height[i]) / 2);
      }
      return sum;
    }
    const total = area(1);
    let low = 0, high = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (low + high) / 2;
      if (area(mid) < total / 2) low = mid;
      else high = mid;
    }
    return {
      prompt: 'Cut the shape <em>in half</em>',
      hint: 'Drag the divider until both sides have the same area.',
      initial: .35, half: .085, seek: x => along(x, 90, 630),
      draw(g, solved, k) {
        const outline = 'M' + top.map((n, i) => [90 + i * 108, -n * k])
          .concat(bottom.map((n, i) => [90 + i * 108, n * k]).reverse()).join('L') + 'Z';
        return `<clipPath id="shape"><path d="${outline}"/></clipPath>` +
          path(outline, 'none', 0, dark) +
          `<g clip-path="url(#shape)">${rect(90, -120 * k, 540 * g, 240 * k, stripes)}</g>` +
          path(outline, '#c3c6de', 2 * k) + divider(90 + 540 * g, 120 * k, k, solved) +
          (solved ? marker(90 + 540 * low, 0, 126 * k, k) : '');
      },
      evaluate(g) {
        const left = area(g) / total, err = Math.abs(left - .5);
        return [err, pointsOff(err), `Your split was ${percent(left)} to ${percent(1 - left)}. The goal was 50/50.`];
      }
    };
  }

  function mirror(rand) {
    const slope = rand(-55, 55, -17, 17) / 100;
    const distance = rand(100, 178);
    const offset = rand(-23, 23);
    const source = [360 + slope * offset - distance, offset + slope * distance];
    const target = [360 + slope * offset + distance, offset - slope * distance];
    return {
      ...pointChallenge(target), initial: [575, 0],
      prompt: 'Mirror the <em>yellow dot</em>',
      hint: 'Place its reflection across the dashed line.',
      draw(g, solved, k) {
        return line(360 - slope * 132 * k, -132 * k, 360 + slope * 132 * k, 132 * k, grey, 3 * k, 'none', '9 10') +
          dot(...source, 13 * k, yellow) + pin(g, k, solved) +
          (solved ? line(...source, ...target, mint, 2 * k, 'none', '5 6') + comparePoints(g, target, k) : '');
      }
    };
  }

  const hue = n => `hsl(${n} 87% 60%)`;
  function colour(rand) {
    const target = rand(0, 359, 165, 215);
    return {
      prompt: 'Remember the <em>colour</em>',
      hint: 'Study a colour for three seconds, then recreate it.',
      watch: 'Remember this shade.',
      recall: 'Move the slider to match the colour you saw.',
      input: 'hue', initial: 190, half: 25, flash: 3000,
      draw(g, solved, k, phase) {
        if (phase === 'show') return rect(225, -90 * k, 270, 150 * k, hue(target), 16 * k);
        if (!solved) return '';
        return [g, target].map((n, i) => rect(94 + 276 * i, -92 * k, 256, 145 * k, hue(n), 14 * k) +
          label(222 + 276 * i, 93 * k, i ? 'Target' : 'Your guess', i ? mint : white, 19 * k)).join('');
      },
      evaluate(g) {
        const diff = Math.abs(g - target), err = Math.min(diff, 360 - diff);
        return [err, `${err}° off on the colour wheel`, `Your hue was ${g}°. The target hue was ${target}°.`];
      }
    };
  }

  function motion(rand) {
    const target = rand(235, 395) * 10;
    const vanish = rand(38, 57) / 100;
    const at = t => 82 + 548 * t / target;
    return {
      prompt: 'Predict the <em>finish</em>',
      hint: 'The ball will disappear. Stop it when it would reach the flag.',
      watch: 'The ball keeps moving at the same speed.',
      input: 'time', start: 'Start moving', action: 'Stop ball', half: target * .105, target,
      animate: true,
      draw(g, solved, k, phase) {
        return line(82, 0, 630, 0, dark, 4 * k) +
          line(630, -75 * k, 630, 34 * k, solved ? mint : white, 3 * k) +
          path(`M630 ${-75 * k}l${-38 * k} ${15 * k}l${38 * k} ${15 * k}Z`, yellow, 2, yellow) +
          (solved || g < vanish * target ? dot(Math.min(680, at(g)), 0, 16 * k, violet, white, 3) : '') +
          (solved && at(g) > 680 ? label(680, 58 * k, '→', white, 26 * k) : '');
      }
    };
  }

  function intersection(rand) {
    const target = [rand(255, 465), rand(-70, 70, -16, 16)];
    const left = [72, rand(-112, -84)], right = [648, rand(-112, -84)];
    if (target[1] < 0) { left[1] *= -1; right[1] *= -1; }
    return {
      ...pointChallenge(target),
      prompt: 'Where do the lines <em>meet?</em>',
      hint: 'Imagine both lines continuing. Place a pin at the crossing.',
      draw(g, solved, k) {
        return [left, right].map(([x, y]) => {
          const end = [x + .43 * (target[0] - x), y + .43 * (target[1] - y)];
          return line(x, y, ...end, yellow, 5 * k) +
            (solved ? line(...end, ...target, mint, 3 * k, 'none', '7 8') : '');
        }).join('') + pin(g, k, solved) + (solved ? comparePoints(g, target, k) : '');
      }
    };
  }

  function equal(rand) {
    const side = rand(95, 170), radius = side / Math.sqrt(Math.PI);
    return {
      prompt: 'Match the <em>areas</em>',
      hint: 'Resize the circle until it covers as much area as the square.',
      initial: side > 125 ? 46 : 105, half: .22, step: .5, min: 18, max: 125,
      seek: (x, y) => clamp(Math.hypot(x - 500, y), 18, 125),
      draw(g, solved, k) {
        return rect(210 - side / 2, -side / 2, side, side, yellow) +
          dot(500, 0, g, stripes, white, 2 * k) +
          (solved ? `<circle cx="500" r="${radius}" stroke="${mint}" stroke-width="${4 * k}" stroke-dasharray="8 6" fill="none"/>`
            : grip(500 + g, 0, k * .85));
      },
      evaluate(g) {
        const ratio = (g / radius) ** 2, err = Math.abs(1 - ratio);
        return [err, `${percent(err)} off in area`, `Your circle covered ${percent(ratio)} of the square’s area.`];
      }
    };
  }

  function length(rand) {
    const pts = [[0, 0]];
    for (let i = 1; i <= 4; i++) pts.push([pts[i - 1][0] + rand(55, 103), (i % 2 ? -1 : 1) * rand(17, 58)]);
    const offset = 360 - pts[4][0] / 2;
    const target = pts.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - pts[i][0], y - pts[i][1]), 0);
    return {
      prompt: 'Straighten the <em>zigzag</em>',
      hint: 'Make the straight line as long as all four yellow segments combined.',
      initial: 260, half: 72, step: 1, min: 0, max: 600,
      seek: x => clamp(x - 60, 0, 600),
      draw(g, solved, k) {
        const y = 77 * k;
        return path('M' + pts.map(([x, y]) => [offset + x, y - 63 * k]).join('L'), yellow, 6 * k) +
          line(60, y, 60 + g, y, violet, 7 * k) + dot(60, y, 6 * k, white) +
          (solved ? marker(60 + target, y, 31 * k, k) : grip(60 + g, y, k));
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `${percent(err / target)} ${g < target ? 'too short' : 'too long'}`, `Your line was ${percent(g / target)} of the zigzag’s length.`];
      }
    };
  }

  function count(rand) {
    const target = rand(17, 54);
    // Sample once per cell so the dots can't obscure one another.
    const cells = Array.from({length: 72}, (_, i) => i);
    const dots = Array.from({length: target}, () => {
      const n = cells.splice(rand(0, cells.length - 1), 1)[0];
      return [96 + n % 12 * 48 + rand(-10, 10), -100 + Math.floor(n / 12) * 40 + rand(-9, 9)];
    });
    return {
      prompt: 'How many <em>dots?</em>',
      hint: 'You’ll see a group of dots for one second.',
      watch: 'Take it all in.',
      recall: 'Estimate how many dots you just saw.',
      input: 'count', initial: 30, flash: 1000, half: target * .22,
      draw(g, solved, k, phase) {
        if (phase === 'guess') return '';
        return dots.map(([x, y]) => dot(x, y, 9, solved ? mint : yellow)).join('');
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `${err} dot${err === 1 ? '' : 's'} off`, `You guessed ${g}. There were ${target} dots.`];
      }
    };
  }

  function beat(rand) {
    const period = rand(53, 92) * 10;
    return {
      prompt: 'Catch the <em>fifth beat</em>',
      hint: 'Watch four lights pulse in rhythm. Tap when the fifth should light up.',
      watch: 'Keep the rhythm going for one more beat.',
      input: 'time', start: 'Start rhythm', action: 'Tap', target: period * 4, half: 155,
      animate: true,
      draw(g, solved, k) {
        return Array.from({length: 5}, (_, i) => {
          const x = 128 + i * 116, t = g - i * period;
          const on = g > 0 && t >= 0 && i < 4;
          const color = solved && i === 4 ? mint : on && t < 210 ? yellow : on ? violet : dark;
          return dot(x, 0, 25 * k, color) + (i === 4 && !solved ? label(x, 9 * k, '?', grey, 26 * k) : '');
        }).join('');
      }
    };
  }

  function gradient(rand) {
    const palettes = [
      [[126, 90, 246], [255, 209, 104]], [[43, 213, 206], [243, 97, 158]],
      [[255, 158, 114], [99, 134, 252]], [[142, 231, 152], [169, 65, 236]]
    ];
    const [left, right] = palettes[rand(0, palettes.length - 1)];
    const target = rand(12, 88, 43, 57) / 100;
    const sample = left.map((a, i) => Math.round(a + target * (right[i] - a)));
    return {
      prompt: 'Find the <em>colour match</em>',
      hint: 'Slide the swatch over the spot where it blends into the gradient.',
      initial: .5, half: .085, seek: x => along(x, 85, 635),
      draw(g, solved, k) {
        const x = 85 + 550 * g;
        return `<linearGradient id="ramp" color-interpolation="sRGB"><stop stop-color="rgb(${left})"/><stop offset="1" stop-color="rgb(${right})"/></linearGradient>` +
          rect(85, -10 * k, 550, 86 * k, 'url(#ramp)', 12) +
          rect(x - 36 * k, -95 * k, 72 * k, 72 * k, `rgb(${sample})`, 12, white, 3 * k) +
          line(x, -23 * k, x, 76 * k, white, 3 * k) +
          (solved ? marker(85 + 550 * target, 33 * k, 57 * k, k) : grip(x, 76 * k, .86 * k));
      },
      evaluate: g => proportion(g, target)
    };
  }

  function centre(rand) {
    const r = rand(77, 108);
    const target = [rand(175, 545, 310, 410), rand(r - 122, 122 - r)];
    const start = rand(0, 359), span = rand(85, 146);
    const edge = a => [target[0] + r * Math.cos(a * deg), target[1] + r * Math.sin(a * deg)];
    const a = edge(start), b = edge(start + span);
    return {
      ...pointChallenge(target), half: r * .32,
      prompt: 'Find the <em>centre</em>',
      hint: 'Imagine the full circle. Place the pin at its centre.',
      draw(g, solved, k) {
        const arc = path(`M${a}A${r} ${r} 0 0 1 ${b}`, yellow, 7 * k);
        const rest = path(`M${b}A${r} ${r} 0 1 1 ${a}`, mint, 3 * k, 'none', '8 7');
        return (solved ? rest : '') + arc + pin(g, k, solved) +
          (solved ? comparePoints(g, target, k) : '');
      }
    };
  }

  function rotation(rand) {
    // Rotate the entire outline and the marked point around the same origin.
    const turn = rand(45, 180) * (rand(0, 1) ? 1 : -1);
    // Keep the dot clear of the distinctive notch on the right edge.
    const bearing = rand(35, 293), radius = rand(45, 65);
    const point = a => [radius * Math.cos(a * deg), radius * Math.sin(a * deg)];
    const source = point(bearing);
    const [dx, dy] = point(bearing + turn);
    const target = [526 + dx, dy];
    const corners = [
      [-109, -38], [rand(-47, -18), -109], [92, -72], [66, -20],
      [110, rand(24, 43)], [30, 112], [-95, 63]
    ];
    const shape = 'M' + corners.join('L') + 'Z';
    const direction = turn > 0 ? 'clockwise' : 'counterclockwise';
    const base = pointChallenge(target);
    return {
      ...base, initial: [526, 0], half: 31,
      seek: (x, y) => [clamp(x, 385, 665), clamp(y, -122, 122)],
      prompt: 'Rotate the <em>dot</em>',
      hint: 'Place the pin where the yellow dot would be after the turn.',
      draw(g, solved, k) {
        const tile = (x, angle, fill, edge) =>
          `<g transform="translate(${x} 0) rotate(${angle})">` +
          path(shape, edge, 3 * k, fill) +
          (x === 194 ? dot(...source, 10 * k, yellow) : '') + '</g>';
        const arrow = `<g transform="translate(360 0) scale(${turn > 0 ? 1 : -1} 1)">` +
          path('M-20 10a22 22 0 1 1 40 0m-1-14 1 14 13-6', grey, 3 * k) + '</g>';
        const demo = `<g class="turn-demo" style="--turn:${turn}deg">` +
          path(shape, yellow, 3 * k, '#ffdb6620') + dot(...source, 10 * k, yellow) + '</g>';
        return tile(194, 0, dark, grey) + arrow + tile(526, turn, '#403967', violet) +
          pin(g, k, solved) + (solved ? comparePoints(g, target, k) + demo : '');
      },
      evaluate(g) {
        const [err, miss] = base.evaluate(g);
        return [err, miss, `The shape turned ${Math.abs(turn)}° ${direction}. The mint ring marks the dot.`];
      }
    };
  }

  function bounce(rand) {
    // Reflect the finish line across the top rail and aim at the virtual hit.
    const flip = rand(0, 1);
    const start = flip ? rand(512, 628) : rand(92, 208);
    const end = flip ? rand(102, 285) : rand(435, 618);
    const y = rand(-14, 52), top = -92, bottom = 92;
    const contact = start + (end - start) * (y - top) / (y - top + bottom - top);
    return {
      prompt: 'Predict the <em>bounce</em>',
      hint: 'The ball travels up to the ceiling first. Mark where it hits the floor.',
      initial: 360, step: 1, min: 64, max: 656, half: 56,
      seek: x => clamp(x, 64, 656),
      draw(g, solved, k) {
        const a = top * k, b = bottom * k;
        const rails = line(64, a, 656, a, grey, 6 * k) + line(64, b, 656, b, grey, 6 * k);
        const angle = Math.atan2(a - y * k, contact - start) / deg;
        const arrow = `<g transform="translate(${(start + contact) / 2} ${(y * k + a) / 2}) rotate(${angle}) scale(${k})">` +
          path('M-10 -10L12 0 -10 10 -6 0Z', yellow, 2, yellow) + '</g>';
        const incoming = line(start, y * k, contact, a, yellow, 4 * k) + arrow + dot(contact, a, 6 * k, yellow);
        const travel = `M0 0L${contact - start} ${a - y * k}L${end - start} ${b - y * k}`;
        const ball = `<circle cx="${start}" cy="${y * k}" r="${12 * k}" fill="${yellow}">` +
          (solved ? `<animateMotion begin="indefinite" dur="1.15s" calcMode="paced" path="${travel}"/>` : '') + '</circle>';
        const outgoing = line(contact, a, end, b, mint, 4 * k, 'none', '9 8') +
          dot(end, b, 9 * k, mint, ink, 2 * k);
        return rails + incoming + (solved
          ? line(g, b - 22 * k, g, b + 22 * k, white, 4 * k) + outgoing
          : grip(g, b, k)) + ball;
      },
      evaluate(g) {
        const err = Math.abs(g - end);
        return [err, `Off by ${percent(err / 592)} of the floor width`,
          `You chose ${percent((g - 64) / 592)}. The ball lands at ${percent((end - 64) / 592)} from the left.`];
      }
    };
  }

  function contrast(rand) {
    const target = rand(74, 185, 122, 136);
    const lightFirst = rand(0, 1);
    const greyAt = n => `rgb(${n} ${n} ${n})`;
    return {
      prompt: 'Match the <em>greys</em>',
      hint: 'Use the slider to make the right inner square match the left.',
      initial: target < 128 ? 194 : 64, step: 1, max: 255, half: 31,
      seek: x => Math.round(255 * along(x, 106, 614)),
      review: ['Show backgrounds', 'Compare squares'],
      draw(g, solved, k, phase) {
        const left = greyAt(target), right = greyAt(g);
        if (solved && phase !== 'review') {
          return rect(360 - 116 * k, -76 * k, 116 * k, 116 * k, left) +
            rect(360, -76 * k, 116 * k, 116 * k, right) +
            label(360 - 58 * k, 76 * k, 'Original', mint, 18 * k) +
            label(360 + 58 * k, 76 * k, 'Yours', white, 18 * k);
        }
        const tile = (x, light, shade) => rect(x - 142, -119 * k, 284, 167 * k, light ? '#f4f4f4' : '#090909', 12 * k) +
          rect(x - 36 * k, -72 * k, 72 * k, 72 * k, shade);
        const track = '<linearGradient id="grey"><stop stop-color="black"/><stop offset="1" stop-color="white"/></linearGradient>' +
          rect(106, 88 * k, 508, 12 * k, 'url(#grey)', 6 * k, grey, 1) +
          grip(106 + 508 * g / 255, 94 * k, k);
        return tile(205, lightFirst, left) + tile(515, !lightFirst, right) +
          (solved ? label(360, 99 * k, 'With the original backgrounds', white, 18 * k) : track);
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `${pretty(err / 2.55)} points too ${g > target ? 'light' : 'dark'}`,
          `On a scale from black (0) to white (100), you chose ${pretty(g / 2.55)}. The original was ${pretty(target / 2.55)}.`];
      }
    };
  }

  // Simulate equal-mass collisions at a fixed step. The same frames drive the
  // original shuffle, the frozen choices and the highlighted replay.
  function dotPaths(rand) {
    const balls = Array.from({length: 7}, (_, i) => {
      const angle = rand(22, 68) * deg, speed = rand(155, 207) / 60;
      return {
        x: 120 + i % 4 * 160 + (i < 4 ? 0 : 80), y: i < 4 ? -55 : 55,
        vx: Math.cos(angle) * speed * (rand(0, 1) ? 1 : -1),
        vy: Math.sin(angle) * speed * (rand(0, 1) ? 1 : -1)
      };
    });
    const frames = [];
    for (let step = 0; step <= 180; step++) {
      frames.push(balls.map(b => [b.x, b.y]));
      for (const b of balls) {
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < 61 || b.x > 659) {
          b.vx = b.x < 61 ? Math.abs(b.vx) : -Math.abs(b.vx);
          b.x = clamp(b.x, 61, 659);
        }
        if (Math.abs(b.y) > 95) {
          b.vy = -Math.sign(b.y) * Math.abs(b.vy);
          b.y = clamp(b.y, -95, 95);
        }
      }
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j], x = b.x - a.x, y = b.y - a.y;
          const d = Math.hypot(x, y);
          if (d >= 62) continue;
          const nx = x / d, ny = y / d;
          const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (closing > 0) {
            a.vx -= closing * nx;
            a.vy -= closing * ny;
            b.vx += closing * nx;
            b.vy += closing * ny;
          }
          const overlap = (62 - d) / 2;
          a.x -= overlap * nx;
          a.y -= overlap * ny;
          b.x += overlap * nx;
          b.y += overlap * ny;
        }
      }
    }
    return frames;
  }

  function follow(rand) {
    const frames = dotPaths(rand), last = frames.at(-1);
    const tracked = rand(0, last.length - 1);
    const order = last.map((_, i) => i).sort((i, j) => last[i][0] - last[j][0]);
    const lead = 1200;
    return {
      prompt: 'Follow the <em>dot</em>',
      hint: 'Keep track of the yellow dot as it turns purple and moves.',
      watch: 'Keep your eyes on the same dot.',
      recall: 'Select the dot that started out yellow.',
      input: 'pick', initial: -1, half: 94, flash: lead + 3000, animate: true,
      start: 'Start tracking', review: ['Replay path', 'Stop replay'],
      seek(x, y) {
        const distances = last.map(([u, v]) => Math.hypot(x - u, y - v));
        return distances.indexOf(Math.min(...distances));
      },
      move(g, dir) {
        if (g === -1) return dir > 0 ? order[0] : order.at(-1);
        return order[(order.indexOf(g) + dir + order.length) % order.length];
      },
      draw(g, solved, k, phase, elapsed = 0) {
        const replay = phase === 'review', watching = phase === 'show' || replay;
        const t = clamp(Math.floor((elapsed - lead) * .06), 0, frames.length - 1);
        const positions = watching ? frames[t] : last;
        return positions.map(([x, y], i) => {
          const answer = solved && tracked === i;
          const marked = phase === 'show' && elapsed < lead && tracked === i;
          const selected = !watching && g === i;
          const color = answer ? mint : marked ? yellow : solved && !selected ? '#59577e' : violet;
          return dot(x, y, 15 * k, color) +
            (selected || marked || (answer && !selected) ? dot(x, y, 21 * k, 'none', selected ? white : color, 3 * k) : '') +
            (answer ? path(`M${x - 6 * k} ${y}l${4 * k} ${4 * k}l${8 * k} ${-9 * k}`, ink, 3 * k) : '');
        }).join('');
      },
      evaluate(g) {
        if (!last[g]) return [NaN];
        const [x, y] = last[g], [u, v] = last[tracked];
        const err = Math.hypot(x - u, y - v);
        return [err, `Off by ${percent(err / 720)} of the board width`,
          g === tracked ? 'You tracked the dot through the entire shuffle.' : 'The white ring is your pick. Follow the mint dot in the replay.'];
      }
    };
  }

  // Keep the answer visible at rest, including when reduced motion is on.
  const progress = (phase, elapsed, duration) =>
    phase === 'review' ? clamp((elapsed - 120) / (duration - 320), 0, 1) : 1;

  function pour(rand) {
    const wide = rand(96, 124), narrow = rand(55, 85) / 100 * wide;
    const level = rand(52, 89) / 100;
    // Both glasses have the same height. Volume scales with the square of the radius.
    const target = level * (narrow / wide) ** 2;
    const reveal = 1550;
    return {
      prompt: 'Pour the <em>water</em>',
      hint: 'Drag the line to show where the water will reach. Both glasses are round.',
      input: 'y', initial: .72, step: .005, half: .095,
      seek: (x, y, limit, k = 1) => along(-y / k, -99, 99),
      reveal, review: ['Replay pour', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const t = solved ? progress(phase, elapsed, reveal) : 0;
        const h = 99 * k, at = f => h * (1 - 2 * f);
        const glass = (x, r, f, prediction) => {
          const y = at(f), ry = r * .16;
          const oval = (cy, fill, edge) =>
            `<ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${ry}" fill="${fill}" stroke="${edge}" stroke-width="${2 * k}"/>`;
          const sides = (top, colour) =>
            path(`M${x - r} ${top}V${h}a${r} ${ry} 0 0 0 ${2 * r} 0V${top}`, 'none', 0, colour);
          return sides(-h, '#ffffff08') + oval(h, dark, grey) +
            (f > 0 ? sides(y, prediction ? '#9684ff55' : 'url(#water)') +
              oval(y, prediction ? violet : '#84e4ff', prediction ? white : '#c0f1ff') : '') +
            path(`M${x - r} ${-h}V${h}a${r} ${ry} 0 0 0 ${2 * r} 0V${-h}`, '#c6cbe4', 2.5 * k) +
            oval(-h, '#ffffff09', '#c6cbe4') +
            line(x - r * .8, -h * .68, x - r * .8, h * .6, '#ffffff42', 5 * k);
        };
        const x = 514;
        const levels = line(x - wide - 12, at(g), x + wide + 12, at(g), white, 3 * k, 'none', solved ? '6 7' : '') +
          (solved ? line(x - wide - 12, at(target), x + wide + 12, at(target), mint, 3 * k)
            : grip(x + wide + 12, at(g), k, true));
        return '<linearGradient id="water" x2="0" y2="1"><stop stop-color="#58c6fa"/><stop offset="1" stop-color="#3677cf"/></linearGradient>' +
          glass(181, narrow, level * (1 - t), false) + glass(x, wide, solved ? target * t : g, !solved) +
          path('M309 0h54m-16-16 16 16-16 16', yellow, 4 * k) +
          (solved ? line(181 - narrow, at(level), 181 + narrow, at(level), '#84e4ff', 2.5 * k, 'none', '5 6') : '') + levels;
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, pointsOff(err), `You guessed ${percent(g)} full. The same water fills ${percent(target)} of the wider glass.`];
      }
    };
  }

  // Clockwise degrees from the right. Crossing the seam takes the short way around.
  const wrap = a => (a % 360 + 360) % 360;
  const polar = (angle, r) => [r * Math.cos(angle * deg), r * Math.sin(angle * deg)];
  const angleError = (g, target) => Math.abs(wrap(g - target + 180) - 180);
  const dial = x => ({
    input: 'dial', initial: 0,
    seek: (u, y) => wrap(Math.atan2(y, u - x) / deg),
    move: (g, step) => wrap(g + step)
  });

  function wheel(rand) {
    const r = rand(76, 101), distance = rand(275, 2 * (317 - r));
    const left = 360 - distance / 2, right = left + distance;
    const turn = distance / r / deg;
    const target = rand(10, 350), start = wrap(target - turn);
    const reveal = 1900;
    return {
      ...dial(right), half: 33, reveal, review: ['Roll again', 'Stop replay'],
      prompt: 'Roll the <em>wheel</em>',
      hint: 'The wheel rolls right. Mark where the yellow dot ends up on the dashed rim.',
      draw(g, solved, k, phase, elapsed = 0) {
        const p = solved ? progress(phase, elapsed, reveal) : 0;
        const t = (1 - Math.cos(Math.PI * p)) / 2;
        const [gx, gy] = polar(g, r), [tx, ty] = polar(target, r);
        const rim = (x, colour) => `<circle cx="${x}" r="${r}" fill="none" stroke="${colour}" stroke-width="${3 * k}" stroke-dasharray="7 8"/>`;
        const rolling = `<g transform="translate(${left + distance * t} 0) rotate(${start + turn * t})">` +
          dot(0, 0, r, '#272a42', grey, 5 * k) +
          Array.from({length: 6}, (_, i) => line(0, 0, ...polar(i * 60, r - 5), '#4c506e', 3 * k)).join('') +
          dot(0, 0, 9 * k, grey, ink, 3 * k) +
          line(0, 0, r, 0, yellow, 3 * k) + dot(r, 0, 12 * k, yellow, ink, 2 * k) + '</g>';
        const landing = pin([right + gx, gy], k, solved) +
          (solved && t === 1 ? dot(right + tx, ty, 15 * k, 'none', mint, 4 * k) : '');
        return line(34, r + 3, 686, r + 3, grey, 4 * k) +
          (solved ? rim(left, dark) : path('M336 0h48m-15-15 15 15-15 15', yellow, 4 * k)) +
          rim(right, violet) + dot(right, 0, 5 * k, violet) + rolling + landing;
      },
      evaluate(g) {
        const err = angleError(g, target);
        return [err, `${pretty(err)}° off`, `The wheel turned ${pretty(turn)}° clockwise. The mint ring marks the landing spot.`];
      }
    };
  }

  function pattern(rand) {
    const tiles = Array.from({length: 20}, (_, i) => i);
    const lit = Array.from({length: 5}, () => tiles.splice(rand(0, tiles.length - 1), 1)[0]);
    const initial = {picks: [], cursor: -1};
    function toggle(g, i, cursor) {
      const picks = g.picks.includes(i) ? g.picks.filter(n => n !== i)
        : g.picks.length < lit.length ? [...g.picks, i] : g.picks;
      return {picks, cursor};
    }
    return {
      prompt: 'Remember the <em>pattern</em>',
      hint: 'Five tiles will light up for two seconds. Remember the pattern.',
      watch: 'Remember the five yellow tiles.',
      recall: 'Select the five tiles you saw. Tap again to undo.',
      input: 'tiles', initial, flash: 2000, count: lit.length,
      move(g, dx, dy) {
        const i = Math.max(g.cursor, 0);
        const col = clamp(i % 5 + Math.sign(dx), 0, 4);
        const row = clamp(Math.floor(i / 5) + Math.sign(dy), 0, 3);
        return {picks: g.picks, cursor: col + row * 5};
      },
      select(g) {
        const i = Math.max(g.cursor, 0);
        return toggle(g, i, i);
      },
      seek(x, y, limit, k = 1, g = initial) {
        const col = Math.floor((x - 360) / (60 * k) + 2.5), row = Math.floor(y / (60 * k) + 2);
        if (col < 0 || col >= 5 || row < 0 || row >= 4) return g;
        return toggle(g, row * 5 + col, -1);
      },
      draw(g, solved, k, phase) {
        const grid = Array.from({length: 20}, (_, i) => {
          const x = (i % 5 - 2) * 60, y = (Math.floor(i / 5) - 1.5) * 60;
          const on = lit.includes(i), picked = g.picks.includes(i);
          const fill = on && phase === 'show' ? yellow : solved && picked && on ? mint : picked ? violet : dark;
          const focus = !solved && g.cursor === i;
          let mark = '';
          if (solved && picked) mark = path(on ? 'M-10 0l7 7 14-15' : 'M-8-8L8 8M8-8L-8 8', ink, 4);
          if (solved && on && !picked) mark = dot(0, 0, 7, yellow);
          return `<g transform="translate(${x} ${y})">` +
            rect(-26, -26, 52, 52, fill, 9, focus ? white : solved && on && !picked ? yellow : 'none', 3) + mark + '</g>';
        }).join('');
        return `<g transform="translate(360 0) scale(${k})">${grid}</g>`;
      },
      evaluate(g) {
        if (g.picks.length !== lit.length || new Set(g.picks).size !== lit.length ||
            g.picks.some(i => !Number.isInteger(i) || i < 0 || i >= 20)) return [NaN];
        const correct = lit.filter(i => g.picks.includes(i)).length;
        return [lit.length - correct, `${correct} of 5 tiles`,
          correct === 5 ? 'You remembered all five tiles.' : 'Ticks mark correct picks. Yellow tiles are the ones you missed.'];
      },
      score: missed => 100 - 20 * missed
    };
  }

  function current(rand) {
    const target = rand(10, 350), flash = 2400;
    // Space the noise directions evenly so they have no net drift. All dots
    // travel at the same speed, with no distinguishing colour until the replay.
    const offset = rand(0, 359) + .5;
    const swarm = Array.from({length: 100}, (_, i) => {
      const signal = i < 40;
      const [vx, vy] = polar(signal ? target : offset + (i - 40) * 6, .105);
      return {x: rand(0, 615), y: rand(0, 219), vx, vy, signal};
    });
    return {
      ...dial(360), half: 27, flash, animate: true,
      prompt: 'Find the <em>current</em>',
      hint: 'Some dots move together. Watch for their direction, then point the arrow that way.',
      watch: 'Which way does the group move?',
      recall: 'Point the arrow in the direction the group moved.',
      start: 'Watch dots', reveal: flash, review: ['Replay current', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const moving = phase === 'show' || phase === 'review';
        const time = moving ? Math.min(flash, elapsed) : flash;
        const field = swarm.map(({x, y, vx, vy, signal}) => {
          const u = 52 + (x + vx * time + 616) % 616;
          const v = (y * k + vy * time + 440 * k) % (220 * k) - 110 * k;
          const fill = phase === 'show' ? violet : solved && signal ? mint : '#454965';
          if (solved && !signal && time >= 800) return '';
          const opacity = !solved ? 1 : signal ? .55 : 1 - time / 800;
          // Rounding drift adds up across the forty dots moving together.
          return `<circle cx="${pretty(u, 2)}" cy="${pretty(v, 2)}" r="${4.5 * k}" fill="${fill}" opacity="${opacity}"/>`;
        }).join('');
        if (phase === 'show') return field;
        const arrow = (a, colour) => `<g transform="rotate(${a})">` +
          path('M0 0H93M75 -15L93 0 75 15', colour, 6) + '</g>';
        return field + `<g transform="translate(360 0) scale(${k})">` +
          dot(0, 0, 97, '#1a1c2ad9', '#595d7a', 2) +
          arrow(g, violet) + (solved ? arrow(target, mint) : dot(...polar(g, 93), 13, white, violet, 3)) +
          dot(0, 0, 8, white, ink, 2) + '</g>';
      },
      evaluate(g) {
        const err = angleError(g, target);
        return [err, `${pretty(err)}° off`, '40 of the 100 dots moved together. The mint arrow shows their direction.'];
      }
    };
  }

  function gap(rand) {
    const w = rand(63, 161), reveal = 1350;
    // Centre the widest span over the opening. The two tips can sit at very
    // different heights so a narrow opening may catch either side first.
    const corners = [
      [-w, rand(-107, -58)], [rand(-80, -40) * w / 100, -119],
      [rand(5, 57) * w / 100, rand(-116, -92)], [w, rand(-90, -49)],
      [rand(22, 74) * w / 100, -34], [rand(-74, -13) * w / 100, rand(-56, -36)]
    ];
    const jaw = 22;
    function drop(g) {
      if (g >= w) return 160;
      // Find the lowest point resting on either jaw, including edge crossings.
      let lowest = -Infinity;
      corners.forEach(([x, y], i) => {
        if (Math.abs(x) >= g) lowest = Math.max(lowest, y);
        const [u, v] = corners[(i + 1) % corners.length];
        for (const edge of [-g, g]) {
          if ((x - edge) * (u - edge) < 0) lowest = Math.max(lowest, y + (v - y) * (edge - x) / (u - x));
        }
      });
      return jaw - lowest;
    }
    return {
      prompt: 'Fit the <em>gap</em>',
      hint: 'Drag either edge for the tightest fit. The shape falls straight down without turning.',
      initial: 211, step: 1, min: 44, max: 255, half: .115,
      seek: x => clamp(Math.round(Math.abs(x - 360)), 44, 255),
      reveal, review: ['Drop again', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const t = solved ? progress(phase, elapsed, reveal) : 0;
        const dy = t ? drop(g) * t ** 2 : 0;
        const shape = 'M' + corners.join('L') + 'Z';
        const facets = corners.map((p, i) =>
          path(`M0 -76L${p} ${corners[(i + 1) % corners.length]}Z`, 'none', 0,
            ['#ffffff45', '#ffffff88', '#ffffff25', '#dc82004d', '#dc820026', '#ffffff18'][i])).join('');
        const sides = [-1, 1].map(sign => {
          const x = 360 + sign * g, y = jaw * k;
          return rect(sign < 0 ? 36 : x, y, 324 - g, 16 * k, stripes, 3) +
            line(x, y, x, y + 17 * k, white, 3 * k) +
            (solved ? marker(360 + sign * w, y + 7 * k, 35 * k, k) :
              grip(x, y + 43 * k, k));
        }).join('');
        return `<g transform="translate(360 0) scale(1 ${k})">` +
          (solved ? path(shape, '#ffffff38', 2, 'none', '5 6') : path('M0 -14v22m-10-10 10 10 10-10', grey, 4)) +
          `<g transform="translate(0 ${dy})">` + path(shape, 'none', 0, yellow) + facets + '</g></g>' + sides;
      },
      evaluate(g) {
        const err = Math.abs(g - w) / w;
        const result = g < w ? 'The shape got stuck.' : g > w ? 'It passed through with room to spare.' : 'A perfect fit!';
        return [err, `${percent(err)} too ${g < w ? 'narrow' : 'wide'}`, result + ' The mint lines mark the tightest fit.'];
      }
    };
  }

  function shades(rand) {
    const tone = rand(0, 359), saturation = rand(42, 67);
    const light = rand(54, 75), step = rand(30, 48) / 10;
    const paint = rank => `hsl(${tone} ${saturation}% ${pretty(light - rank * step)}%)`;
    const sorted = [0, 1, 2, 3, 4];
    const inversions = order => order.reduce((sum, rank, i) =>
      sum + order.slice(i + 1).filter(next => next < rank).length, 0);
    // Start with a genuine mix, avoiding an almost sorted or reversed hand.
    const order = shuffle(sorted.slice(), rand);
    const errors = inversions(order);
    if (errors < 3 || errors > 8) order.push(...order.splice(0, 2));
    const x = i => 112 + i * 124;
    function swap(g, a, b) {
      const order = g.order.slice();
      [order[a], order[b]] = [order[b], order[a]];
      return {order, cursor: b, selected: -1};
    }
    return {
      prompt: 'Order the <em>shades</em>',
      hint: 'Arrange from lightest to darkest. Drag a shade or tap two to swap them.',
      input: 'order', initial: {order, cursor: -1, selected: -1},
      move: (g, dir) => ({...g, cursor: g.cursor < 0 ? (dir > 0 ? 0 : 4) : clamp(g.cursor + dir, 0, 4)}),
      select(g, i = Math.max(0, g.cursor)) {
        return g.selected < 0 ? {...g, cursor: i, selected: i} : swap(g, g.selected, i);
      },
      seek: u => clamp(Math.round((u - x(0)) / 124), 0, 4),
      swap,
      draw(g, solved, k, phase, elapsed, drag) {
        if (solved) {
          const gradient = sorted.map(i => `<stop offset="${i / 4}" stop-color="${paint(i)}"/>`).join('');
          return label(360, -97 * k, 'Your order', white, 18 * k) +
            g.order.map((rank, i) => rect(x(i) - 57, -81 * k, 114, 54 * k, paint(rank), 7 * k) +
              label(x(i), -4 * k, rank + 1, rank === i ? mint : white, 18 * k)).join('') +
            label(360, 34 * k, 'Lightest to darkest', mint, 18 * k) +
            `<linearGradient id="correct-shades" x1="10%" x2="90%">${gradient}</linearGradient>` +
            rect(55, 49 * k, 610, 62 * k, 'url(#correct-shades)', 8 * k);
        }
        const tile = (fill, cx, y, border) => rect(cx - 54, y, 108, 136 * k, fill, 12 * k, border, 3 * k);
        const over = drag && this.seek(drag.x);
        const tiles = g.order.map((rank, i) => {
          const selected = drag ? i === over : g.selected === i;
          const border = selected ? yellow : !drag && g.cursor === i ? white : 'none';
          return tile(drag?.from === i ? dark : paint(rank), x(i), -84 * k, border) +
            (selected ? dot(x(i), 66 * k, 4 * k, yellow) : '');
        }).join('');
        return tiles + label(115, 104 * k, 'Lightest', grey, 18 * k) +
          label(605, 104 * k, 'Darkest', grey, 18 * k) +
          path(`M205 ${98 * k}H515m-10-9 10 9-10 9`, grey, 2 * k) +
          (drag ? tile(paint(g.order[drag.from]), clamp(drag.x, 66, 654), -99 * k, white) : '');
      },
      evaluate(g) {
        const errors = inversions(g.order);
        if (!errors) return [0, 'Spot on!', 'All five shades are in the right place.'];
        // Score relative order, but describe the five positions visible on the board.
        const misplaced = g.order.filter((rank, i) => rank !== i).length;
        const count = {2: 'Two', 3: 'Three', 4: 'Four', 5: 'All five'}[misplaced];
        const guide = 'The numbers show the correct order, from lightest to darkest.';
        return errors <= 2
          ? [errors, 'Almost there!', `${count} shades are out of place. ${guide}`]
          : [errors, `${count} shades out of place`, guide];
      },
      score: errors => 100 - errors * 10
    };
  }

  function glow(rand) {
    const target = [rand(146, 574, 309, 411), rand(-68, 68)];
    const [x, y] = target, radius = rand(154, 210);
    const base = pointChallenge(target);
    return {
      ...base, half: 38,
      prompt: 'Find the <em>glow</em>',
      hint: 'Place the pin on the brightest part of the soft glow.',
      review: ['Show original glow', 'Boost contrast'],
      seek: (x, y, limit, k = 1) => [clamp(x, 48, 672), clamp(y, -110 * k, 110 * k)],
      draw(g, solved, k, phase) {
        const boosted = solved && phase !== 'review';
        const colour = boosted ? '#fff1a9' : '#b4bbff';
        const gradient = `<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${radius}">` +
          [1, .89, .51, .15, 0].map((opacity, i) =>
            `<stop offset="${i / 4}" stop-color="${colour}" stop-opacity="${opacity * (boosted ? 1 : .17)}"/>`).join('') +
          '</radialGradient>';
        const h = Math.max(123 * k, Math.abs(g[1]) + 12 * k);
        const field = fill => rect(24, -h, 672, h * 2, fill, 14 * k);
        return gradient + field('#262943') + field('url(#glow)') +
          pin(g, k, solved) + (solved ? comparePoints(g, target, k) : '');
      },
      evaluate(g) {
        const [err, miss] = base.evaluate(g);
        return [err, miss, 'The mint ring marks the brightest point. Toggle the contrast to compare.'];
      }
    };
  }

  function change(rand) {
    const shapes = [
      ['circle', dot(0, 0, 26, 'currentColor')],
      ['square', rect(-23, -23, 46, 46, 'currentColor', 5)],
      ['triangle', 'M0 -29L28 22H-28Z'],
      ['star', 'M0 -30L9 -10 30 -9 14 6 18 28 0 17-18 28-14 6-30-9-9-10Z'],
      ['cross', 'M-10 -27H10V-10H27V10H10V27H-10V10H-27V-10H-10Z'],
      ['heart', 'M0 25C-58-10-18-40 0-17C18-40 58-10 0 25Z'],
      ['diamond', 'M0 -30L25 0 0 30-25 0Z'],
      ['crescent', 'M16 -24A28 28 0 1 0 16 24A26 26 0 0 1 16 -24Z'],
      ['ring', dot(0, 0, 21, 'none', 'currentColor', 11)],
      ['bolt', 'M4 -29H22L6-6H21L-14 30-6 6H-22Z']
    ];
    shuffle(shapes, rand);
    const changed = rand(0, 7), colours = [yellow, violet, '#76d4ff', '#ff90ab'];
    const cells = shapes.slice(0, 8).map((shape, i) => ({shape, colour: colours[i % 4]}));
    shuffle(cells, rand);
    const before = cells[changed].shape, after = shapes[8];
    const flash = 2750, reveal = 2000;
    return {
      prompt: 'What <em>changed?</em>',
      hint: 'Study eight shapes. After a short pause, one will change.',
      watch: 'Remember the shapes in both rows.',
      recall: 'Select the shape that changed.',
      input: 'pick', initial: -1, flash, animate: true,
      reveal, review: ['Replay change', 'Stop replay'],
      seek: (x, y) => clamp(Math.floor((x - 76) / 142), 0, 3) + (y < 0 ? 0 : 4),
      move(g, dir, dy) {
        if (g < 0) return dir > 0 ? 0 : 7;
        return (g + (dy ? 4 : dir) + 8) % 8;
      },
      draw(g, solved, k, phase, elapsed = 0) {
        // A blank interval hides the transition so motion cannot give it away.
        if (phase === 'show' && elapsed >= flash - 400) return '';
        const original = phase === 'show' || (phase === 'review' && elapsed < reveal / 2);
        const scale = Math.min(1.36, k);
        return cells.map(({shape, colour}, i) => {
          const x = 147 + i % 4 * 142, y = (i < 4 ? -60 : 60) * scale;
          const [, art] = i === changed && !original ? after : shape;
          const answer = solved && i === changed;
          const border = answer ? mint : g === i ? white : '#393e58';
          return rect(x - 60, y - 51 * scale, 120, 102 * scale, answer ? '#1f3841' : '#272a40', 12 * scale,
            border, (answer || g === i ? 3 : 1.5) * k) +
            `<g transform="translate(${x} ${y}) scale(${scale})" color="${colour}">` +
            (art.startsWith('M') ? path(art, 'currentColor', 2, 'currentColor') : art) + '</g>';
        }).join('');
      },
      evaluate(g) {
        if (!cells[g]) return [NaN];
        return [g === changed ? 0 : 1, 'Missed the change', `The ${before[0]} changed into a ${after[0]}. The mint outline shows where.`];
      },
      score: missed => missed ? 0 : 100
    };
  }

  function speed(rand) {
    const target = rand(128, 246), initial = target < 185 ? 264 : 100;
    const min = 65, max = 310, reveal = 2500;
    const left = 86, span = 548;
    return {
      prompt: 'Match the <em>speed</em>',
      hint: 'The balls move in opposite directions. Make the purple one as fast as the yellow one.',
      watch: 'Adjust the purple ball’s speed with the slider.',
      input: 'speed', initial, min, max, half: target * .16, step: 1,
      start: 'Start moving', animate: true, reveal, review: ['Race again', 'Stop replay'],
      seek: x => Math.round(min + (max - min) * along(x, 112, 608)),
      // Keep the moving ball at the same point when its speed changes.
      changeSpeed(next, elapsed) {
        this.offset = ((this.offset || 0) + (this.guess - next) * elapsed / 1000) % span;
      },
      draw(g, solved, k, phase, elapsed = 0) {
        const seconds = phase === 'guess' ? elapsed / 1000 : 0;
        const race = progress(phase, elapsed, reveal) * span / Math.max(g, target);
        const lane = (y, colour, rate, reverse) => {
          const start = reverse ? 47 + (this.offset || 0) : 107;
          const distance = (span + start + seconds * rate) % span;
          const x = left + (solved ? race * rate : reverse ? span - distance : distance);
          const dir = reverse && !solved ? -1 : 1;
          const track = line(left, y, left + span, y, dark, 5 * k);
          const tail = !solved || phase === 'review'
            ? line(x - dir * 27 * k, y, x - dir * 46 * k, y, colour, 3 * k) +
              line(x - dir * 26 * k, y - 9 * k, x - dir * 36 * k, y - 9 * k, colour, 3 * k) : '';
          return track + tail + dot(x, y, 16 * k, colour, ink, 2 * k);
        };
        if (solved) {
          return line(left, -83 * k, left, 83 * k, grey, 2 * k, 'none', '6 7') +
            line(left + span, -83 * k, left + span, 83 * k, mint, 4 * k) +
            lane(-42 * k, yellow, target, false) + lane(42 * k, violet, g, true);
        }
        const knob = 112 + 496 * (g - min) / (max - min);
        return lane(-85 * k, yellow, target, false) + lane(-9 * k, violet, g, true) +
          line(112, 65 * k, 608, 65 * k, dark, 9 * k) +
          line(112, 65 * k, knob, 65 * k, violet, 9 * k) + grip(knob, 65 * k, k) +
          label(112, 112 * k, 'Slower', grey, 18 * k) + label(608, 112 * k, 'Faster', grey, 18 * k);
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `${percent(err / target)} too ${g > target ? 'fast' : 'slow'}`,
          err === 0 ? 'A dead heat! Both balls crossed the line together.' :
            `The purple ball moved at ${percent(g / target)} of the yellow ball’s speed.`];
      }
    };
  }

  function shadow(rand) {
    const flip = rand(0, 1), at = x => flip ? 720 - x : x;
    const lamp = rand(88, 148), post = rand(256, 342), end = rand(438, 630);
    const floor = 80, top = rand(-92, -61);
    // The lamp centre, top of the post and shadow tip lie on one ray.
    const height = (floor - top) * (end - post) / (end - lamp);
    const a = at(lamp), b = at(post), target = at(end), reveal = 1450;
    const min = flip ? 64 : b, max = flip ? b : 656;
    return {
      prompt: 'Cast the <em>shadow</em>',
      hint: 'The yellow light shines past the post. Drag the marker to the tip of its shadow.',
      initial: at(post + 64), step: 1, min, max, half: 46,
      seek: x => clamp(x, min, max),
      reveal, review: ['Trace the ray again', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const y = floor * k, tip = y - height * k, source = top * k;
        const t = progress(phase, elapsed, reveal);
        const ray = solved ? line(a, source, a + t * (target - a), source + t * (y - source), mint, 3 * k) : '';
        const sun = Array.from({length: 8}, (_, i) => {
          const [dx, dy] = polar(i * 45, k);
          return line(a + dx * 25, source + dy * 25, a + dx * 33, source + dy * 33, yellow, 3 * k);
        }).join('') + dot(a, source, 16 * k, yellow);
        return line(48, y, 672, y, grey, 5 * k) +
          line(b, y, g, y, violet, 12 * k) +
          line(b, y, b, tip, white, 9 * k) + dot(b, tip, 3 * k, ink) + ray + sun +
          (solved ? line(g, y - 16 * k, g, y + 16 * k, white, 3 * k) +
            line(b, y, target, y, mint, 5 * k) + dot(target, y, 9 * k, mint, ink, 2 * k)
            : grip(g, y, k));
      },
      evaluate(g) {
        const err = Math.abs(g - target);
        return [err, `${percent(err / (end - post))} too ${Math.abs(g - b) < end - post ? 'short' : 'long'}`,
          'The ray from the centre of the light just clears the post and meets the ground at the mint dot.'];
      }
    };
  }

  function proportions(rand) {
    const height = 146, target = rand(122, 264), scale = rand(55, 74) / 100;
    const angle = rand(13, 22) * (rand(0, 1) ? 1 : -1);
    const cx = 498, origin = 144, cos = Math.cos(angle * deg);
    const min = 76, max = 298, reveal = 1450;
    return {
      prompt: 'Match the <em>aspect ratio</em>',
      hint: 'Ignore the tilt. Drag the white handle until both rectangles have the same ratio of width to height.',
      initial: target < 192 ? 248 : 137, min, max, step: 1, half: .15,
      seek: x => clamp(origin + (x - cx) / cos, min, max),
      reveal, review: ['Compare again', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const shape = (w, colour, fill) => rect(0, -height / 2, w, height, fill, 4, colour, 3.5 * k);
        const left = 172 - target * scale / 2;
        const ref = `<g transform="translate(${left} 0) scale(${scale})">` +
          shape(target, yellow, '#ffdb6640') + '</g>';
        const tilted = `<g transform="translate(${cx} 0) rotate(${angle}) translate(${-origin} 0)">` +
          shape(g, violet, '#9684ff55') + (solved ? '' : grip(g, 0, k)) + '</g>';
        if (!solved) return ref + tilted;
        // Move a copy from the reference to the tilted rectangle's fixed edge.
        const t = progress(phase, elapsed, reveal), u = t * t * (3 - 2 * t);
        return ref + tilted +
          `<g transform="translate(${left + (cx - left) * u} 0) rotate(${angle * u}) translate(${-origin * u} 0) scale(${scale + (1 - scale) * u})">` +
          shape(target, mint, '#60efbd12') + '</g>';
      },
      evaluate(g) {
        const error = Math.abs(g - target) / target;
        return [error, `${percent(error)} too ${g < target ? 'narrow' : 'wide'}`,
          'The mint outline is the yellow rectangle enlarged to the same height as yours.'];
      }
    };
  }

  function continuation(rand) {
    const slope = rand(19, 34) / 100 * (rand(0, 1) ? 1 : -1);
    const centre = rand(-12, 12), edge = rand(242, 292), handle = 556;
    const at = x => centre + (x - 360) * slope;
    const target = -at(handle), reveal = 1200;
    return {
      prompt: 'Continue the <em>line</em>',
      hint: 'Slide the purple line up or down so it continues the yellow line behind the panel.',
      input: 'y', initial: 0, min: -88, max: 88, half: 22, step: 1,
      seek: (x, y, limit, k = 1) => clamp(-y / k, -88, 88),
      reveal, review: ['Lift the panel again', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const right = 720 - edge, offset = target - g;
        const t = solved ? progress(phase, elapsed, reveal) : 0;
        const segment = (a, b, delta, colour, width) =>
          line(a, (at(a) + delta) * k, b, (at(b) + delta) * k, colour, width * k);
        const panel = `<clipPath id="panel-slot">${rect(edge - k, -117 * k, right - edge + 2 * k, 234 * k, white, 11 * k)}</clipPath>` +
          `<g clip-path="url(#panel-slot)"><g transform="translate(0 ${-234 * k * t * t})">` +
          rect(edge, -116 * k, right - edge, 232 * k, '#383d58', 10 * k, '#646986', 2 * k) +
          [-1, 0, 1].map(i => line(360 + i * 13 * k, -13 * k, 360 + i * 13 * k, 13 * k, '#717897', 4 * k)).join('') + '</g></g>';
        return segment(72, edge + 6, 0, yellow, 6) + segment(right - 6, 648, offset, violet, 6) +
          (solved ? segment(edge, 648, 0, mint, 3.5) : grip(handle, -g * k, k, true)) +
          (t < 1 ? panel : '');
      },
      evaluate(g) {
        const error = Math.abs(g - target);
        return [error, `${percent(error / 232)} too ${g > target ? 'high' : 'low'}`,
          'The mint line continues straight through. The gap is measured against the panel’s height.'];
      }
    };
  }

  function blend(rand) {
    const pairs = [
      [['blue', [78, 139, 255]], ['pink', [255, 119, 176]]],
      [['orange', [255, 135, 65]], ['pink', [220, 79, 190]]],
      [['turquoise', [45, 212, 184]], ['purple', [158, 100, 245]]],
      [['green', [57, 190, 123]], ['yellow', [255, 219, 87]]],
      [['purple', [139, 90, 235]], ['peach', [255, 176, 126]]],
      [['blue', [79, 116, 240]], ['turquoise', [67, 236, 201]]]
    ];
    const [[, a], [name, b]] = pairs[rand(0, pairs.length - 1)];
    const mix = fraction => 'rgb(' + a.map((c, i) => Math.round(c + (b[i] - c) * fraction)).join(' ') + ')';
    const target = rand(18, 82, 45, 55) / 100, reveal = 1600;
    // Exactly 2,400 equal-area cells. Combine runs of one colour into a
    // single path so dragging the slider doesn't create thousands of nodes.
    const cells = shuffle(Array.from({length: 2400}, (_, i) => i < Math.round(target * 2400)), rand);
    let pixels = '';
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const start = i;
      while ((i + 1) % 60 && cells[i + 1]) i++;
      pixels += `M${start % 60} ${Math.floor(start / 60)}h${i - start + 1}v1H${start % 60}Z`;
    }
    return {
      prompt: 'Blend the <em>colours</em>',
      hint: 'Move the slider to match the colour of all the squares blended together.',
      initial: .5, half: .12, step: .01,
      seek: x => along(x, 104, 616),
      reveal, review: ['Blend again', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const t = solved ? progress(phase, elapsed, reveal) : 0;
        const w = 252, h = w * 2 / 3, y = -19 * k - h / 2;
        const field = (x, fill) => rect(x, y, w, h, fill, 10 * k);
        const mosaic = t === 1 ? '' : `<clipPath id="mosaic">${field(80, white)}</clipPath>` +
          `<g clip-path="url(#mosaic)" opacity="${1 - t * t}">` + field(80, mix(0)) +
          `<path transform="translate(80 ${y}) scale(${w / 60})" d="${pixels}" fill="${mix(1)}" shape-rendering="crispEdges"/></g>`;
        const x = f => 104 + 512 * f, track = 95 * k;
        return field(80, mix(target)) + mosaic + field(388, mix(g)) +
          label(206, y - 11 * k, solved ? 'Actual blend' : 'Mosaic', solved ? mint : grey, 18 * k) +
          label(514, y - 11 * k, 'Your mix', white, 18 * k) +
          `<linearGradient id="mix"><stop stop-color="${mix(0)}"/><stop offset="1" stop-color="${mix(1)}"/></linearGradient>` +
          rect(104, track - 10 * k, 512, 20 * k, 'url(#mix)', 10 * k) +
          (solved ? line(x(g), track - 18 * k, x(g), track + 18 * k, white, 4 * k) +
            dot(x(target), track, 13 * k, mint, ink, 3 * k) : grip(x(g), track, k));
      },
      evaluate(g) {
        const error = Math.abs(g - target);
        return [error, pointsOff(error), `Your mix was ${percent(g)} ${name}. The mosaic was ${percent(target)} ${name}.`];
      }
    };
  }

  function sequence(rand) {
    const letters = 'ABCD', order = [];
    for (let i = 0; i < 5; i++) {
      const choices = [0, 1, 2, 3].filter(n => n !== order[i - 1]);
      order.push(choices[rand(0, choices.length - 1)]);
    }
    const lead = 260, beat = 710, count = order.length;
    const x = i => 135 + i * 150, initial = {picks: [], cursor: -1};
    function select(g, i = Math.max(0, g.cursor)) {
      return g.picks.length === count ? g : {picks: [...g.picks, i], cursor: i};
    }
    return {
      prompt: 'Remember the <em>sequence</em>',
      hint: 'Watch five flashes, then tap the circles in order. Circles can repeat.',
      watch: 'Remember the order of the flashes.',
      recall: 'Tap the circles in order. Use Undo to take back a tap.',
      input: 'sequence', initial, count, flash: lead + count * beat, animate: true,
      review: ['Replay sequence', 'Stop replay'],
      move: (g, dx) => ({...g, cursor: g.cursor < 0 ? (dx > 0 ? 0 : 3) : clamp(g.cursor + Math.sign(dx), 0, 3)}),
      select,
      undo: g => ({...g, picks: g.picks.slice(0, -1)}),
      seek(px, py, limit, k = 1, g = initial) {
        const i = Math.round((px - x(0)) / 150);
        if (i < 0 || i >= 4 || Math.hypot(px - x(i), py + 33 * k) > Math.min(74, 58 * k)) return g;
        return select(g, i);
      },
      draw(g, solved, k, phase, elapsed = 0) {
        const scale = Math.min(1.48, k);
        if (solved && phase !== 'review') {
          const row = (y, title, values, colour) =>
            label(114, y + 7 * k, title, colour, 19 * k) +
            values.map((v, i) => {
              const cx = 235 + i * 99;
              const match = g.picks[i] === order[i];
              return dot(cx, y, 29 * scale, match ? '#21443f' : dark, match ? mint : 'none', 2 * k) +
                label(cx, y + 8 * scale, letters[v], match ? mint : colour, 24 * scale);
            }).join('');
          return row(-46 * k, 'Yours', g.picks, white) + row(46 * k, 'Actual', order, yellow);
        }
        const watching = phase === 'show' || phase === 'review';
        const time = elapsed - lead, step = Math.floor(time / beat);
        const active = watching && time >= 0 && time % beat < 490 ? order[step] : -1;
        const pads = [...letters].map((letter, i) => {
          const on = active === i, focus = !watching && g.cursor === i, cy = -33 * k;
          return (on ? dot(x(i), cy, 49 * scale, '#ffdb6628') : '') +
            dot(x(i), cy, 40 * scale, on ? yellow : focus ? violet : dark,
              focus ? white : on ? yellow : '#555b78', 2.5 * k) +
            label(x(i), cy + 10 * scale, letter, on || focus ? ink : white, 29 * scale);
        }).join('');
        return pads + order.map((_, i) => {
          const cx = 360 + (i - 2) * 74 * scale, cy = 70 * k;
          if (watching) return dot(cx, cy, 6 * k, i <= step ? yellow : dark);
          return rect(cx - 26 * scale, cy - 26 * scale, 52 * scale, 52 * scale, '#23263a', 10 * k,
            i === g.picks.length ? violet : dark, 2 * k) +
            (i < g.picks.length ? label(cx, cy + 8 * scale, letters[g.picks[i]], white, 23 * scale) : '');
        }).join('');
      },
      evaluate(g) {
        if (g.picks.length !== count || g.picks.some(i => !Number.isInteger(i) || i < 0 || i > 3)) return [NaN];
        const correct = order.filter((v, i) => g.picks[i] === v).length;
        return [count - correct, `${correct} of ${count} in the right place`,
          correct === count ? 'You remembered the whole sequence.' : 'Each correct step earns 20 points.'];
      },
      score: missed => 100 - 20 * missed
    };
  }

  function meeting(rand) {
    const left = 74, right = 646, target = rand(226, 494, 320, 400);
    const duration = rand(3100, 3800), flash = Math.round(duration * .42);
    const position = (start, t) => start + (target - start) * t;
    const min = position(left, flash / duration), max = position(right, flash / duration);
    return {
      prompt: 'Where will they <em>meet?</em>',
      hint: 'Watch two balls move towards each other at different speeds. The action will pause.',
      watch: 'Watch how fast each ball moves.',
      recall: 'Both balls keep their speed. Slide the line to where they’ll pass each other.',
      initial: 360, min, max, step: 1, half: 43, flash, animate: true, start: 'Start moving',
      reveal: duration + 350, review: ['Replay motion', 'Stop replay'],
      seek: x => clamp(x, min, max),
      draw(g, solved, k, phase, elapsed = 0) {
        const t = phase === 'ready' ? 0 : phase === 'guess' ? flash / duration :
          phase === 'show' || phase === 'review' ? clamp(elapsed / duration, 0, 1) : 1;
        const lane = (start, y, colour) => {
          const current = position(start, t);
          return line(left, y, right, y, dark, 4 * k) +
            line(start, y, current, y, colour, 2.5 * k, 'none', '3 9') +
            dot(start, y, 5 * k, colour) + dot(current, y, 16 * k, colour, ink, 2 * k);
        };
        const choice = solved || phase === 'guess' ? divider(g, 90 * k, k, solved) : '';
        return choice + (solved && t === 1 ? marker(target, 0, 103 * k, k) : '') +
          lane(left, -47 * k, yellow) + lane(right, 47 * k, violet);
      },
      evaluate(g) {
        const error = Math.abs(g - target);
        return [error, `Off by ${percent(error / (right - left))} of the track`,
          'The white line is your guess. The mint line shows where the balls pass each other.'];
      }
    };
  }

  function landing(rand) {
    const flip = rand(0, 1), start = flip ? 638 : 82;
    const end = flip ? rand(104, 296) : rand(424, 616);
    const floor = 91, radius = 13, apex = rand(-96, -65);
    const peak = rand(34, 47) / 100, pause = peak + rand(7, 14) / 100, reveal = 1600;
    // Constant horizontal speed and vertical acceleration. The ball's lower
    // edge reaches the floor at t = 1, regardless of the board's aspect ratio.
    const x = t => start + (end - start) * t;
    const y = t => apex + (floor - radius - apex) * ((t - peak) / (1 - peak)) ** 2;
    const arrow = pause / 2;
    return {
      prompt: 'Predict the <em>landing</em>',
      hint: 'The ball has just passed the top of its arc. Mark where it will hit the ground.',
      initial: 360, min: 64, max: 656, half: 48, step: 1,
      seek: px => clamp(px, 64, 656),
      reveal, review: ['Replay flight', 'Stop replay'],
      draw(g, solved, k, phase, elapsed = 0) {
        const t = solved ? progress(phase, elapsed, reveal) : pause;
        const ground = floor * k;
        // The chord of a quadratic is parallel to the tangent at its midpoint.
        const angle = Math.atan2((y(pause) - y(0)) * k, x(pause) - start) / deg;
        const direction = `<g transform="translate(${x(arrow)} ${y(arrow) * k}) rotate(${angle}) scale(${k})">` +
          path('M-7 -7L9 0 -7 7 -4 0Z', yellow, 2, yellow) + '</g>';
        const arc = (a, b, colour) => {
          const mid = (a + b) / 2, control = 2 * y(mid) - (y(a) + y(b)) / 2;
          return path(`M${x(a)} ${y(a) * k}Q${x(mid)} ${control * k} ${x(b)} ${y(b) * k}`,
            colour, 3.5 * k, 'none', '6 9');
        };
        return line(54, ground, 666, ground, grey, 5 * k) +
          dot(start, y(0) * k, 6 * k, yellow) + arc(0, Math.min(t, pause), yellow) +
          (t > arrow + .05 ? direction : '') +
          (t > pause ? arc(pause, t, mint) : '') +
          (solved ? line(g, ground - 20 * k, g, ground + 20 * k, white, 4 * k) : grip(g, ground, k)) +
          dot(x(t), y(t) * k, radius * k, yellow, ink, 1.5 * k) +
          (t === 1 ? dot(end, ground, 8 * k, mint, ink, 2 * k) : '');
      },
      evaluate(g) {
        const error = Math.abs(g - end);
        return [error, `Off by ${percent(error / 612)} of the ground width`,
          'The ball keeps moving sideways at a steady speed as gravity pulls it down.'];
      }
    };
  }

  // Small illustrations are reused in the library, flash prompts and round recap.
  const library = [
    ['Fill level', fill, rect(5, 12, 38, 16, dark, 2, grey) + rect(5, 12, 16, 16, violet, 2) + line(21, 9, 21, 31, white)],
    ['Bisection', split, path('M4 15L14 12 25 5 43 9 39 28 19 34 4 25Z', 'none', 0, violet) + line(25, 4, 25, 35, white)],
    ['Equal area', equal, rect(3, 12, 16, 16, yellow) + dot(34, 20, 10, violet)],
    ['Find the centre', centre, dot(24, 20, 15, 'none', dark) + path('M9 20a15 15 0 0 1 26-10', yellow, 3.5) + dot(24, 20, 4, violet)],
    ['Pour the water', pour, path('M5 7v25h11V7M24 7v25h19V7', grey, 2) + rect(7, 13, 7, 17, '#70dbff', 1) + rect(26, 23, 15, 7, violet, 1) + line(23, 22, 44, 22, white, 2)],
    ['Angles', angle, path('M38 8L7 31H42', violet, 3.5) + dot(38, 8, 4, white) + path('M23 31Q23 25 20 22', yellow, 2)],
    ['Reflection', mirror, line(29, 3, 19, 37, grey, 2, 'none', '4 4') + dot(12, 15, 6, yellow) + dot(36, 23, 6, violet)],
    ['Line length', length, path('M6 12l10 6 9-12 15 10', yellow) + line(6, 29, 33, 29, violet) + dot(33, 29, 4, white)],
    ['Mental rotation', rotation, path('M19 10l18 4-5 18-17-5Z', violet, 2.5, dark) + dot(24, 17, 3, yellow) + path('M8 21A17 17 0 0 1 26 4m-5-3 5 3-4 4', white, 2)],
    ['Roll the wheel', wheel, line(4, 34, 44, 34, grey, 2) + dot(18, 20, 13, dark, violet, 3) + line(18, 20, 10, 10, yellow, 2) + dot(10, 10, 4, yellow) + path('M35 20h10m-5-5 5 5-5 5', white, 2)],
    ['Spot memory', position, dot(23, 20, 14, 'none', violet, 2.5) + dot(23, 20, 7, violet) + dot(34, 10, 4, yellow)],
    ['Colour recall', colour, dot(18, 23, 10, violet) + dot(30, 23, 10, '#79e1d4') + dot(24, 13, 10, yellow)],
    ['Dot count', count, [[12,12],[23,17],[36,9],[34,26],[16,30],[6,22],[26,6]].map(([x,y],i) => dot(x,y,3.6,i%2?yellow:violet)).join('')],
    ['True grey', contrast, rect(2, 10, 21, 21, '#080808', 3) + rect(25, 10, 21, 21, white, 3) + rect(9, 17, 7, 7, '#888') + rect(32, 17, 7, 7, '#888')],
    ['Tile memory', pattern, Array.from({length: 20}, (_, i) => rect(5 + i % 5 * 8, 5 + Math.floor(i / 5) * 8, 6, 6, [1,5,9,12,17].includes(i) ? yellow : violet, 1.5)).join('')],
    ['Stopwatch', stopwatch, path('M24 8V3m-4 0h8m6 9 3-3', white, 2.5) + dot(24, 22, 13, 'none', violet, 3) + path('M24 14v9l5 2', yellow, 2.5)],
    ['Hidden motion', motion, path('M6 16h8M4 23h7M38 9v22', grey) + dot(23, 20, 8, violet) + path('M38 8v9l-9-4Z', yellow, 1, yellow)],
    ['Rhythm', beat, [7,17,28,39].map((x,i) => line(x, [16,6,12,17][i], x, [24,34,28,23][i], i===1?yellow:violet, 5)).join('')],
    ['Follow the dot', follow, path('M6 28Q24 34 32 12', grey, 2, 'none', '2 4') + dot(32, 12, 6, yellow) + dot(12, 11, 5, violet) + dot(38, 29, 5, violet)],
    ['Find the current', current, path('M9 30L38 10m-12-1 12 1-3 12', yellow, 3) + [[8,17],[17,8],[25,31],[40,27],[12,9],[33,34]].map(p => dot(...p, 2.7, violet)).join('')],
    ['Balance', balance, path('M24 24l-7 10h14Z', yellow, 1, yellow) + line(5, 21, 43, 21, white) + rect(8, 11, 8, 8, violet, 1) + rect(32, 4, 8, 15, violet, 1)],
    ['Intersection', intersection, path('M5 9l15 13m23-13-15 13', yellow) + dot(24, 26, 5, violet)],
    ['Colour match', gradient, [violet, '#c296cb', '#dbaba0', yellow].map((color, i) => rect(4+i*10, 16, 10, 14, color)).join('') + dot(19, 8, 4, white)],
    ['One bounce', bounce, path('M4 6H44M4 34H44', grey, 2) + line(9, 23, 21, 6, yellow) + line(21, 6, 40, 34, violet, 2, 'none', '3 4') + dot(9, 23, 4, yellow)],
    ['Fit the gap', gap, path('M12 12L19 5 30 6 36 16 28 21 16 19Z', 'none', 0, yellow) + path('M4 30h10m20 0h10', violet, 5) + path('M14 25v10m20-10v10', white, 2)],
    ['Order the shades', shades, ['#dcd5ff', '#bcb0ff', '#9986f8', '#7967d8', '#5846a4'].map((fill, i) => rect(3 + i * 8.5, 9, 7, 22, fill, 2)).join('')],
    ['Find the glow', glow, [17, 13, 9, 5].map((r, i) => dot(24, 20, r, ['#393557', '#564e89', violet, yellow][i])).join('')],
    ['What changed?', change, dot(12, 20, 8, yellow) + path('M23 20h6m-4-4 4 4-4 4', white, 2) + path('M39 11l8 16H31Z', 'none', 0, violet)],
    ['Match the speed', speed, path('M5 12H21M28 28H43', grey, 2.5) + dot(31, 12, 7, yellow) + dot(17, 28, 7, violet)],
    ['Cast the shadow', shadow, dot(8, 7, 5, yellow) + line(24, 18, 24, 32, white, 3) + line(5, 33, 24, 33, grey, 2) + line(24, 33, 44, 33, violet, 4) + line(13, 11, 44, 33, yellow, 1.6, 'none', '3 4')],
    ['Match the proportions', proportions, rect(2, 14, 15, 11, yellow, 2) + '<g transform="rotate(-19 33 20)">' + rect(21, 11, 23, 17, dark, 2, violet, 2.5) + dot(44, 20, 3, white) + '</g>'],
    ['Continue the line', continuation, line(3, 32, 19, 22, yellow, 4) + line(29, 16, 45, 6, violet, 4) + rect(16, 3, 16, 34, dark, 3, grey, 1.5)],
    ['Blend the colours', blend, Array.from({length: 20}, (_, i) => rect(3 + i % 4 * 5, 8 + Math.floor(i / 4) * 5, 5, 5, (i + Math.floor(i / 4)) % 2 ? '#ff77b0' : '#4e8bff')).join('') + rect(26, 8, 19, 25, '#a782d8', 2)],
    ['Remember the sequence', sequence, [violet, yellow, violet, violet].map((c, i) => dot(6 + i * 12, 18, 5, c)).join('') + path('M15 7l-2-4m8 4 2-4', yellow, 2) + line(12, 31, 36, 31, grey, 2, 'none', '2 4')],
    ['Where will they meet?', meeting, line(3, 11, 12, 11, grey, 2.5) + dot(16, 11, 6, yellow) + line(35, 29, 45, 29, grey, 2.5) + dot(31, 29, 6, violet) + line(24, 4, 24, 36, white, 2, 'none', '3 4')],
    ['Predict the landing', landing, path('M4 23Q14 1 26 12', yellow, 2.5, 'none', '3 5') + dot(27, 13, 6, yellow) + line(4, 34, 44, 34, grey, 2.5) + dot(38, 34, 4.5, violet)]
  ];
  const categories = [
    ['Size & proportion', [fill, length, equal, split, gap, proportions]],
    ['Geometry', [angle, centre, mirror, intersection, rotation, continuation]],
    ['Colour & contrast', [gradient, contrast, colour, shades, glow, blend]],
    ['Memory & attention', [position, count, pattern, follow, change, sequence]],
    ['Time & motion', [stopwatch, beat, motion, current, speed, meeting]],
    ['Physics', [balance, pour, wheel, bounce, shadow, landing]]
  ].map(([name, types]) => ({
    name, entries: types.map(type => library.find(([, build]) => build === type))
  }));
  function random(seed) {
    return (min, max, skipMin, skipMax) => {
      let n;
      do {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        n = min + Math.floor(seed / 4294967296 * (max - min + 1));
      } while (n >= skipMin && n <= skipMax);
      return n;
    };
  }
  function create(entry, rand) {
    const [name, build, icon] = entry;
    return {name, icon, input: 'x', initial: 0, ...build(rand)};
  }
  function shuffle(cards, rand) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = rand(0, i);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }
  const mod = (n, size) => (n % size + size) % size;
  // Count appearances of one category, skipping its day off each rotation.
  function appearances(n, rest) {
    const size = categories.length;
    return n - Math.floor(n / size) - Number(mod(n, size) > rest);
  }
  function deal(entries, turn, seed, first) {
    const size = entries.length, batch = Math.floor(turn / size);
    const pack = n => {
      const opener = n <= 0 && first;
      const cards = shuffle(entries.filter(entry => entry !== opener), random(seed + n * 1597334677));
      if (opener) cards.unshift(opener);
      return cards;
    };
    const cards = pack(batch);
    // Keep the first two cards clear of the previous pack's last two.
    // Only swap within the first four so the last two remain predictable.
    const recent = pack(batch - 1).slice(-2);
    for (let i = 0; i < 2; i++) {
      if (!recent.includes(cards[i])) continue;
      const j = recent.includes(cards[2]) ? 3 : 2;
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards[mod(turn, size)];
  }
  function round(day, set) {
    const rand = random(173 + day * 2654435761 + set * 1597334677);
    const size = categories.length;
    const today = mod(day, size);
    const cards = [], nextPack = [];
    categories.forEach(({entries}, i) => {
      // Colour sits out on day zero, preserving the original opening five.
      const rest = mod(2 - i, size);
      const extraRest = mod(today - rest, size);
      if (set % size === extraRest) return;
      const seed = (i + 1) * 2654435761;
      const dailyTurn = appearances(day, rest);
      const daily = today === rest ? null : deal(entries, dailyTurn, seed, entries[0]);
      // Extras rotate the break backwards and shuffle around today's five.
      const turn = set ? appearances(set, extraRest) : dailyTurn;
      const entry = set ? deal(entries, turn, seed + day * 1597334677 + 173, daily) : daily;
      // A 36-card pack can end partway through a five-question round.
      const firstPack = Math.floor((set || day) * (size - 1) / library.length);
      const pile = Math.floor(turn / entries.length) === firstPack ? cards : nextPack;
      pile.push(create(entry, rand));
    });
    return day || set ? shuffle(cards, rand).concat(shuffle(nextPack, rand)) : cards;
  }
  const freshRandom = () => random(Math.floor(Math.random() * 4294967296));
  function practise(index) {
    return {index, ...create(library[index], freshRandom())};
  }
  function quiz(category) {
    const rand = freshRandom();
    return category.entries.map(entry => create(entry, rand));
  }
  function grade(q, g) {
    const [error, miss, detail] = q.input === 'time' ? timingResult(g, q.target) : q.evaluate(g);
    if (!Number.isFinite(error)) return null;
    // half is the miss that earns 50 points, measured in each challenge's own units.
    const score = q.score ? q.score(error) : Math.round(100 * 2 ** -((error / q.half) ** 1.5));
    return {score, miss: error < .000001 ? 'Spot on!' : miss, detail};
  }
  function timingResult(guess, target) {
    const error = Math.abs(Math.round(guess) - target);
    const amount = error < 1000 ? `${error} ms` : seconds(error);
    return [error, `${amount} ${guess < target ? 'early' : 'late'}`,
      `You stopped at ${seconds(guess)}. The target was ${seconds(target)}.`];
  }

  const defs = `<defs><pattern id="stripes" patternUnits="userSpaceOnUse" width="20" height="20">
    <rect width="20" height="20" fill="#8871fa"/>
    <path d="M-5 5L5 -5M-5 25L25 -5M15 25L25 15" stroke="#a390ff" stroke-width="7" opacity=".65"/>
    </pattern></defs>`;
  const newest = library.slice(-6).map(([name]) => name);
  return {library, newest, categories, round, practise, quiz, grade, clamp, defs, hue};
})();
