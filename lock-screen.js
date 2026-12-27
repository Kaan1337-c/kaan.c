// the lock screen but letters fly around like mosquitos
(() => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, ease = u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
  const any = () => String.fromCharCode(33 + Math.floor(Math.random() * 93)), pick = list => list[Math.floor(Math.random() * list.length)];
  let A, code;                                                                  // stuff borrowed from ascii js

  // where is this letter and what is it wearing
  const styles = new WeakMap(), sprites = new Map();
  const ruler = document.createElement('canvas').getContext('2d');
  function painted(el) {
    const s = getComputedStyle(el), key = s.fontWeight + s.fontSize + s.color, known = styles.get(el);
    if (known?.key === key) return known;
    const font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    ruler.font = font;
    const paint = { key, font, colour: s.color, up: ruler.measureText('M').fontBoundingBoxAscent ?? parseFloat(s.fontSize) * .8 };
    styles.set(el, paint);
    return paint;
  }
  function sprite(p, say, colour) {
    const key = p.font + '|' + p.w.toFixed(1) + '|' + colour + '|' + say;
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size > 4000) sprites.clear();
    const r = Math.min(2, devicePixelRatio || 1), k = document.createElement('canvas'), c = k.getContext('2d');
    k.width = Math.ceil(p.w * 1.5 * r); k.height = Math.ceil(p.h * r);
    c.scale(r, r); c.font = p.font; c.textAlign = 'center'; c.fillStyle = colour; c.fillText(say, p.w * .75, p.up);
    sprites.set(key, k);
    return k;
  }
  function letters(root, base, unseen) {
    const found = [], range = document.createRange(), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node; (node = walk.nextNode());) {
      const el = node.parentElement;
      if (!node.data.trim() || el.closest('.unseen, svg') || !el.getClientRects().length || unseen?.(el)) continue;
      const paint = painted(el);
      for (let i = 0; i < node.data.length; i++) {
        if (/\s/.test(node.data[i])) continue;
        range.setStart(node, i); range.setEnd(node, i + 1);
        const b = range.getBoundingClientRect();
        if (b.width) found.push({ x: b.left + b.width / 2 - base.left, y: b.top + b.height / 2 - base.top, w: b.width, h: b.height, say: node.data[i], font: paint.font, up: paint.up, colour: paint.colour });
      }
    }
    for (const h of root.matches?.('.drawn') ? [root] : root.querySelectorAll('.drawn')) if (h.big && h.getClientRects().length && !unseen?.(h)) found.push(...cells(h.big.grid, base));
    return found;
  }
  function cells(grid, base, share = 1) {
    const b = grid.canvas.getBoundingClientRect(), w = b.width / grid.cols, h = b.height / grid.rows, found = [];
    for (let y = 0, i = 0; y < grid.rows; y++) for (let x = 0; x < grid.cols; x++, i++) if (grid.glyph[i] && (share === 1 || Math.random() < share)) found.push({ x: b.left + (x + .5) * w - base.left, y: b.top + (y + .5) * h - base.top, w, h, say: String.fromCharCode(32 + grid.glyph[i]), sheet: grid.sheet, cw: grid.w, ch: grid.h, tone: grid.tone[i] });
    return found;
  }

  // air traffic control for letters
  class Air {
    constructor(view) {
      Object.assign(this, { view, tones: null, canvas: Object.assign(document.createElement('canvas'), { className: 'ls-air' }), flights: [], frame: 0 });
      this.canvas.setAttribute('aria-hidden', 'true'); view.append(this.canvas); this.c = this.canvas.getContext('2d');
      this.loop = this.loop.bind(this);
    }
    get base() { return this.view.getBoundingClientRect(); }
    // real text hides until every letter lands
    fly(from, to, { el, start = 0, long = 900, spread = 380, bend = 1, when, gone, done } = {}) {
      if (!from.length || !to.length) { done?.(); return; }
      const born = performance.now() + start, order = list => list.map(p => [p.x + p.y * .35 + Math.random() * 30, p]).sort((a, b) => a[0] - b[0]).map(p => p[1]), a = order(from), b = order(to), used = new Set(), parts = [];
      const left = Math.min(...b.map(p => p.x)), wide = Math.max(1, Math.max(...b.map(p => p.x)) - left);
      b.forEach((q, i) => {
        const at = Math.min(a.length - 1, Math.floor((i + Math.random()) * a.length / b.length)), p = a[at];
        used.add(at);
        parts.push(this.part(p, q, born + (when ? when(q, p) : (q.x - left) / wide * spread + Math.random() * 130), long * (.85 + Math.random() * .3), bend));
      });
      // extra letters fall off the planet
      a.forEach((p, i) => { if (!used.has(i) && Math.random() < .6) parts.push({ ...this.part(p, { ...p, x: p.x + (Math.random() - .5) * 70, y: p.y + 60 + Math.random() * 150 }, born + Math.random() * 260, 620, 0), ash: true }); });
      el?.classList.add('ls-ghost');
      this.add({ parts, end: Math.max(...parts.filter(p => !p.ash).map(p => p.at + p.long)), gone, done: () => { el?.classList.remove('ls-ghost'); done?.(); } });
    }
    part(p, q, at, long, bend) { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, off = bend * (d * .20 + 16) * (Math.random() * 1.5 - .5); return { p, q, at, long, nx: -dy / d * off, ny: dx / d * off, seed: Math.random() * 1000 }; }
    // fire touches letter and letter leaves
    blast(from, heart, speed, start = 0) {
      const born = performance.now() + start;
      this.add({ parts: from.map(p => { const dx = p.x - heart.x, dy = p.y - heart.y, d = Math.hypot(dx, dy) || 1, far = 70 + Math.random() * 190; return { ...this.part(p, { ...p, x: p.x + dx / d * far + (Math.random() - .5) * 60, y: p.y + dy / d * far + 30 * Math.random() }, born + speed(d), 420 + Math.random() * 380, .4), ash: true }; }), end: born + 2600 });
    }
    add(flight) { this.tones = A.tonesOf(this.view); this.flights.push(flight); if (!this.frame) this.frame = requestAnimationFrame(this.loop); }
    finish() { const left = this.flights; this.flights = []; cancelAnimationFrame(this.frame); this.frame = 0; this.c.clearRect(0, 0, this.canvas.width, this.canvas.height); left.forEach(f => f.done?.()); }
    loop(now) {
      const r = Math.min(2, devicePixelRatio || 1), w = Math.round(this.view.clientWidth * r), h = Math.round(this.view.clientHeight * r), c = this.c;
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w / r, h / r);
      for (const f of this.flights) for (const p of f.parts) this.draw(p, now, f);
      const landed = this.flights.filter(f => now >= f.end && !f.landed), over = f => now >= f.end && f.parts.every(p => !p.ash || now > p.at + p.long);
      landed.forEach(f => { f.landed = true; f.done?.(); });
      this.flights = this.flights.filter(f => !over(f));
      this.frame = this.flights.length ? requestAnimationFrame(this.loop) : 0;
      if (!this.frame) c.clearRect(0, 0, w / r, h / r);
    }
    draw(f, now, flight) {
      const u = clamp((now - f.at) / f.long);
      if (flight.landed && !f.ash) return;
      if (f.ash && u >= 1) return;
      const e = f.ash ? 1 - (1 - u) ** 2 : ease(u), arc = Math.sin(Math.PI * u), { p, q } = f, x = lerp(p.x, q.x, e) + f.nx * arc, y = lerp(p.y, q.y, e) + f.ny * arc, k = e < .5 ? p : q, scale = lerp(p.h, q.h, e) / k.h;
      const mixed = u > .12 && u < .74, say = mixed ? String.fromCharCode(33 + Math.floor((f.seed + now / 55) * 7.3) % 93) : u < .5 ? p.say : q.say;
      const heat = f.ash ? (u < .1 ? null : u < .4 ? 9 : u < .75 ? 8 : 6) : flight.gone && u > .8 ? 7 : u < .06 || u > .86 ? null : u < .30 ? 9 : 8;
      this.stamp(k, say, heat, x, y, scale);
    }
    stamp(k, say, heat, x, y, scale) {
      const c = this.c, w = k.w * scale, h = k.h * scale;
      if (k.sheet) { const g = say.charCodeAt(0) - 32; if (g > 0 && g < 95) c.drawImage(k.sheet, g * k.cw, (heat ?? k.tone) * k.ch, k.cw, k.ch, x - w / 2, y - h / 2, w, h); }
      else c.drawImage(sprite(k, say, heat === null ? k.colour : this.tones[heat]), x - w * .75, y - h / 2, w * 1.5, h);
    }
  }

  // widgets in four outfits
  const ICONS = {
    dashboard: '###.### ###.### ###.### ....... ###.### ###.### ###.###', performance: '......# ......# ...#..# ...#..# #..#..# #..#..# #..#..#', applications: '####### ####### #.....# #.....# #.....# #.....# #######', recent: '.#####. #..#..# #..#..# #..##.# #.....# #.....# .#####.',
    applocks: '..###.. .#...#. .#...#. ####### ###.### ###.### #######', appearance: '####### #.....# #.#...# #...#.# #..#### #.##### #######', security: '####### #.....# #..#..# #.###.# .#.#.#. ..#.#.. ...#...', key: '....... .##.... #..#### #..#.## .##..#. ....... .......',
    screen: '####### #.....# #.....# #.....# ####### ...#... .#####.', bolt: '...##.. ..##... .##.... .#####. ...##.. ..##... .##....', start: '...#... ..###.. .#####. ...#... ...#... ....... #######', exit: '...#... .#.#.#. #..#..# #..#..# #.....# .#...#. ..###..',
    trash: '..###.. ####### ....... .#####. .#.#.#. .#.#.#. .#####.', clock: '.#####. #..#..# #..#..# #..##.# #.....# #.....# .#####.', cpu: '.#.#.#. ####### .#...#. ##.#.## .#...#. ####### .#.#.#.', memory: '....... ####### #.#.#.# #.#.#.# ####### #.#.#.# .......',
    disk: '.#####. #.....# ####### #.....# ####### #...#.# #######', battery: '....... ######. #.....# #.....# #.....# ######. .......', today: '.#...#. ####### #.....# #.#.#.# #.....# #.#...# #######', locked: '..###.. .#...#. .#...#. ####### ###.### ###.### #######',
    unlock: '..###.. .#...#. .#..... ####### ###.### ###.### #######', cross: '#.....# ##...## .##.##. ..###.. .##.##. ##...## #.....#', note: '...##.. ...##.. ...##.. ...##.. ....... ...##.. ...##..',
  };
  const NAMES = [['clock', 'Clock'], ['cpu', 'CPU'], ['memory', 'Memory'], ['disk', 'Disk'], ['battery', 'Battery'], ['today', 'Today'], ['locked', 'Locked']], GAUGE = 11;
  const icon = name => `<svg class="px" viewBox="0 0 7 7" aria-hidden="true"><path d="${ICONS[name].split(' ').map((row, y) => [...row].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
  const span = seconds => seconds < 60 ? Math.floor(seconds) + ' s' : seconds < 3600 ? Math.floor(seconds / 60) + ' min' : Math.floor(seconds / 3600) + ' h';

  // no air no flying it just teleports
  class Board {
    constructor(box, air, { source, kinds = ['cpu', 'memory', 'battery', 'locked'] } = {}) {
      const room = box.querySelector('.lw-room'), el = document.createElement('div');
      Object.assign(this, { box, air, room, el, source, padlock: room.querySelector('canvas'), look: 'tiles', at: { x: .5, y: 1 }, shown: false, since: Date.now(), ones: {} });
      el.className = 'lw'; el.tabIndex = 0; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Widgets. Drag them, or move them with the arrow keys');
      for (const [kind, name] of NAMES) {
        const one = document.createElement('div');
        one.className = 'lw-one'; one.dataset.kind = kind;
        one.innerHTML = `${icon(kind)}<span class="lw-name">${name}</span><span class="lw-gauge" aria-hidden="true"><i></i><s></s></span><b class="lw-value"></b><span class="lw-figure" aria-hidden="true"><b class="lw-big" data-free>0</b><span class="lw-unit"></span></span><span class="lw-bar" aria-hidden="true"><i></i></span>`;
        el.append(one);
        this.ones[kind] = { one, value: one.querySelector('.lw-value'), big: one.querySelector('.lw-big'), unit: one.querySelector('.lw-unit'), full: one.querySelector('.lw-gauge i'), empty: one.querySelector('.lw-gauge s'), bar: one.querySelector('.lw-bar i') };
      }
      box.append(el);
      Object.values(this.ones).forEach(o => A.heading(o.big));
      this.dress(kinds, { size: 1, back: 80 }); this.set('tiles', this.at);
      new ResizeObserver(() => { Object.values(this.ones).forEach(o => o.big.big.fit()); this.place(); this.makeRoom(false); }).observe(box);
      this.drag();
    }
    dress(kinds, { size, back }) {
      this.kinds = kinds;
      for (const kind in this.ones) this.ones[kind].one.hidden = !kinds.includes(kind);
      this.el.style.setProperty('--size', size); this.el.style.setProperty('--back', back + '%'); Object.values(this.ones).forEach(o => o.big.big.fit()); this.write();
    }
    write() {
      for (const kind of this.kinds) {
        const o = this.ones[kind], { text, big, unit, level } = this.source(kind, this.since);
        if (o.value.textContent !== text) o.value.textContent = text;
        o.big.big.set(big); if (o.unit.textContent !== unit) o.unit.textContent = unit;
        o.one.classList.toggle('plain', level === undefined);
        if (level === undefined) continue;
        const n = Math.round(level * GAUGE);
        o.full.textContent = '#'.repeat(n); o.empty.textContent = '.'.repeat(GAUGE - n); o.bar.style.transform = `scaleX(${level})`;
      }
    }
    letters() { return this.shown ? letters(this.el, this.air.base) : []; }
    show(on) { this.shown = on; this.el.classList.toggle('is-shown', on); this.el.inert = !on; }
    set(look, at) { this.look = look; this.at = { ...at }; this.el.dataset.look = look; this.place(); }
    // tiny preview has tiny pixels
    get scale() { return this.box.getBoundingClientRect().width / this.box.clientWidth || 1; }
    place() {
      const free = { x: Math.max(0, this.box.clientWidth - this.el.offsetWidth), y: Math.max(0, this.box.clientHeight - this.el.offsetHeight) };
      Object.assign(this, { free, left: Math.round(free.x * this.at.x), top: Math.round(free.y * this.at.y) });
      this.el.style.transform = `translate(${this.left}px,${this.top}px)`;
    }
    // padlock runs to the emptiest corner
    makeRoom(glide) {
      const W = this.box.clientWidth, H = this.box.clientHeight, size = (w, h) => Math.min(w / 66, h / 33 / 1.875), full = size(W, H), gap = 14, w = this.el.offsetWidth, h = this.el.offsetHeight;
      let best = [0, 0, 0, 0];
      if (this.shown && W > 0 && this.kinds.length) {
        const sides = [[this.top - gap, W, [0, 0, H - this.top + gap, 0]], [H - this.top - h - gap, W, [this.top + h + gap, 0, 0, 0]], [H, this.left - gap, [0, W - this.left + gap, 0, 0]], [H, W - this.left - w - gap, [0, 0, 0, this.left + w + gap]]].map(([tall, wide, inset]) => ({ size: size(wide * 1.32, tall), inset })).sort((a, b) => b.size - a.size);
        if (sides[0].size > full * .36) best = sides[0].inset;
      }
      const key = best.join(), lock = this.padlock;
      if (key === this.key) return;
      this.key = key;
      const before = lock.getBoundingClientRect(), s = this.scale;
      this.moving?.cancel();
      this.room.style.inset = best.map(v => v + 'px').join(' ');
      // padlock can stick out its skinny
      this.room.style.setProperty('--over', best[1] || best[3] ? '-16%' : '0px');
      lock.ascii?.fit();
      const after = lock.getBoundingClientRect();
      if (!glide || A.still() || !before.width || !after.width) return;
      const k = before.width / after.width, dx = (before.left + before.width / 2 - after.left - after.width / 2) / s, dy = (before.top + before.height / 2 - after.top - after.height / 2) / s;
      this.moving = lock.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: 'none' }], { duration: 800, easing: 'cubic-bezier(.6,0,.15,1)' });
    }
    // everybody change seats
    turn(look, at, glide = true) {
      const from = glide && this.air && !A.still() ? this.letters() : [];
      this.air?.finish(); this.set(look, at); this.makeRoom(glide);
      if (from.length) this.air.fly(from, this.letters(), { el: this.el, long: 760, spread: 260 });
    }
    // born from the padlock
    appear() { this.show(true); this.place(); this.makeRoom(true); if (!A.still()) this.air.fly(cells(this.padlock.ascii.grid, this.air.base, .25), this.letters(), { el: this.el, long: 900, spread: 420, start: 60 }); }
    drag() {
      const { el } = this;
      let hold = null;
      const move = (x, y) => { this.at = { x: this.free.x ? clamp(x / this.free.x) : 0, y: this.free.y ? clamp(y / this.free.y) : 0 }; this.place(); this.makeRoom(true); this.moved?.(); };
      el.addEventListener('pointerdown', e => { if (e.button) return; this.air?.finish(); const s = this.scale; hold = { s, x: e.clientX / s - this.left, y: e.clientY / s - this.top }; el.setPointerCapture(e.pointerId); el.classList.add('is-held'); });
      el.addEventListener('pointermove', e => { if (hold) move(e.clientX / hold.s - hold.x, e.clientY / hold.s - hold.y); });
      for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => { if (hold) this.ended?.(); hold = null; el.classList.remove('is-held'); });
      el.addEventListener('keydown', e => { const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!way) return; e.preventDefault(); move(this.left + way[0] * 16, this.top + way[1] * 16); this.ended?.(); });
    }
  }

  // home page widgets take turns
  function home(box) {
    const v = { cpu: .25, memory: .42, battery: .68 }, source = (kind, since) => { if (kind === 'locked') { const text = span((Date.now() - since) / 1000), [big, unit] = text.split(' '); return { text, big, unit }; } const n = String(Math.round(v[kind] * 100)); return { text: n + '%', big: n, unit: '%', level: v[kind] }; };
    const small = innerWidth < 900 || innerWidth < innerHeight, board = new Board(box, new Air(box), { source, kinds: small ? ['cpu', 'memory', 'locked'] : undefined }), turns = [['tiles', { x: .5, y: .94 }], ['big', { x: .5, y: .07 }], ['panel', { x: 0, y: .6 }], ['line', { x: .5, y: .92 }]];
    let seen = false, turn = 0, wait = 0;
    board.show(false); board.set(...turns[0]);
    board.moved = () => { wait = -12; };                                          // someone is holding it dont touch
    new IntersectionObserver(e => { seen = e[0].isIntersecting; }, { threshold: .45 }).observe(box);
    setInterval(() => {
      if (!seen || document.hidden || /intro-(active|breaking)/.test(document.documentElement.className)) return;
      if (!board.shown) { board.since = Date.now(); board.write(); if (A.still()) { board.show(true); board.place(); board.makeRoom(false); } else board.appear(); wait = 0; return; }
      if (A.still()) return;
      v.cpu = clamp(v.cpu + (Math.random() - .5) * .16 + (.27 - v.cpu) * .18, .1, .74); v.memory = clamp(v.memory + (Math.random() - .5) * .014, .38, .47); board.write();
      if (++wait < 5) return;
      wait = 0; turn = (turn + 1) % turns.length; board.turn(...turns[turn]);
    }, 1000);
  }

  // dashboard hides here while its on fire
  class Desk {
    constructor(el) { Object.assign(this, { el, canvas: el.querySelector('.ls-sketch'), inside: el.querySelector('.ls-desk-in'), app: el.querySelector('.ls-app') }); this.grid = new A.Grid(this.canvas, { rate: 1e-6 }); }
    ready(heart, base) {
      const { grid, inside } = this, b = inside.getBoundingClientRect(), cell = clamp(b.width / 165, 5.5, 11), w = Math.ceil(b.width / cell), h = Math.ceil(b.height / cell / 1.875), n = w * h, glyph = this.glyph = new Uint8Array(n), tone = this.tone = new Uint8Array(n);
      grid.size(w, h, b.width / w, b.height / h); this.canvas.style.width = this.canvas.style.height = '100%';
      const put = (x, y, g, t) => { const i = Math.floor(x / b.width * w), j = Math.floor(y / b.height * h); if (i >= 0 && j >= 0 && i < w && j < h) { glyph[j * w + i] = g; tone[j * w + i] = t; } };
      // skip what nobody can see
      const away = this.app.classList.contains('is-away'), sheet = this.app.querySelector('.ca-pages'), page = sheet.getBoundingClientRect(), unseen = el => { if (el.closest('.ca-tiles,.ca-tell,.ca-drop') || (away && el.closest('.ca-main,.ca-side'))) return true; if (!sheet.contains(el)) return false; const r = el.getBoundingClientRect(); return r.bottom < page.top + 2 || r.top > page.bottom - 2; };
      const dash = code('-'), pipe = code('|'), hash = code('#'), cw = b.width / w, ch = b.height / h;
      for (const f of this.app.querySelectorAll('.ca-side, .ca-frame, .ca-island, .ca-solid, .ca-stage')) {
        const r = f.getBoundingClientRect(), x0 = r.left - b.left, x1 = r.right - b.left - 1, y0 = r.top - b.top, y1 = Math.min(r.bottom, sheet.contains(f) ? page.bottom : r.bottom) - b.top - 1; if (!r.width || unseen(f)) continue;
        if (f.classList.contains('ca-solid')) { for (let y = y0 + ch / 2; y < y1; y += ch) for (let x = x0; x < x1; x += cw) put(x, y, hash, 4); continue; }
        for (let x = x0; x <= x1; x += cw) { put(x, y0, dash, 1); put(x, y1, dash, 1); } for (let y = y0; y <= y1; y += ch) { put(x0, y, pipe, 1); put(x1, y, pipe, 1); }
      }
      const shade = new Map(), read = colour => { if (!shade.has(colour)) { const [r, g, b] = colour.match(/[\d.]+/g).map(Number), v = (r + g + b) / 765; shade.set(colour, r - (g + b) / 2 > 60 ? 8 : this.light ? Math.round((1 - v) * 4) : Math.round(v * 4)); } return shade.get(colour); };
      this.light = this.app.closest('[data-tones]')?.dataset.tones === 'paper';
      for (const l of [...letters(this.app, b, unseen), ...[...this.app.querySelectorAll('canvas')].filter(c => c.ascii && c.getClientRects().length && !unseen(c)).flatMap(c => cells(c.ascii.grid, b, .6))]) put(l.x, l.y, code(l.say), l.sheet ? l.tone : read(l.colour));
      this.heart = { x: heart.x - (b.left - base.left), y: heart.y - (b.top - base.top) };
      this.far = Float32Array.from({ length: n }, (_, i) => Math.hypot((i % w + .5) * cw - this.heart.x, (Math.floor(i / w) + .5) * ch - this.heart.y) + Math.random() * 46);
    }
    // dashboard then letters then fire in that order
    wave(reach, belt = 210) {
      const { grid, far, glyph, tone } = this;
      for (let i = 0; i < far.length; i++) {
        const d = reach - far[i];
        if (d < 0 || d > belt) grid.glyph[i] = 0;
        else if (d < 34) { grid.glyph[i] = Math.random() < .72 ? any().charCodeAt(0) - 32 : 0; grid.tone[i] = d < 12 ? 4 : 9; }
        else { grid.glyph[i] = glyph[i] || (Math.random() < .035 ? 14 : 0); grid.tone[i] = d < 80 ? 5 + Math.min(4, tone[i] % 5 + 1) : tone[i]; }
      }
      grid.paint(false);
      this.app.style.clipPath = `circle(${Math.max(0, reach - belt + 24)}px at ${this.heart.x}px ${this.heart.y}px)`;
    }
    rest() { this.app.style.clipPath = ''; if (this.grid.cols) { this.grid.clear(); this.grid.paint(false); } }
    letters(base, many) {
      const b = this.inside.getBoundingClientRect(), { cols: w, rows: h, sheet, w: cw, h: ch } = this.grid, on = [];
      this.glyph.forEach((g, i) => { if (g) on.push(i); });
      return Array.from({ length: on.length ? many : 0 }, () => { const i = pick(on); return { x: b.left - base.left + (i % w + .5) * b.width / w, y: b.top - base.top + (Math.floor(i / w) + .5) * b.height / h, w: b.width / w, h: b.height / h, say: String.fromCharCode(32 + this.glyph[i]), sheet, cw, ch, tone: this.tone[i] }; });
    }
  }

  // clock page
  function scene(section) {
    const { state, fact, paint } = window.CLock, $ = s => section.querySelector(s), view = $('.ls-view'), head = $('h1'), form = $('form[data-face]'), input = form.querySelector('input'), press = $('.ls-unlock'), island = $('.ls-island'), note = $('.ls-note'), wall = $('.ls-scene>.ls-wall') || $('.ls-wall'), face = form.querySelector('.ls-face');
    const faces = { title: $('[data-face=title]'), locked: form }, feet = { locked: $('[data-foot=locked]'), open: $('[data-foot=open]') }, looks = [...feet.locked.querySelectorAll('[data-pick]')], air = new Air(view);
    if (innerWidth < 900 || innerWidth < innerHeight) state.widgets.lock = ['cpu', 'memory', 'locked'];       // phones get three tiles sorry
    const board = new Board($('.picture'), air, { source: fact, kinds: state.widgets.lock }), lock = board.padlock.ascii.grid;
    const app = window.CLock.create($('.ls-app'), { air, lock: by => shut(by), changed: () => wear(), size: () => ({ w: view.clientWidth, h: view.clientHeight }) }), desk = new Desk($('.ls-desk'));
    // one scroll spot for each mood
    const AT = [0, .19, .36, .53, .8], EDGE = [.1, .28, .45, .62], STEPS = [{ state: 'title' }, { state: 'locked', look: 'tiles', at: { x: .5, y: 1 } }, { state: 'locked', look: 'big', at: { x: .5, y: 0 } }, { state: 'locked', look: 'panel', at: { x: 0, y: .62 } }, { state: 'open' }];
    let index = -1, now = { state: 'title' }, own = null, job = null, shownAt = '', noteTimer = 0, by = 'You', wrongs = 0, lockedAt = 0;
    // you moved it so it stays there
    const styled = next => next.state === 'locked' && state.lock.custom ? { ...next, look: state.lock.look, at: state.lock.at } : next;
    if (!head.big) A.heading(head);

    const time = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const say = (text, { alert = false, busy = false, long = 0 } = {}) => { clearTimeout(noteTimer); island.classList.toggle('is-telling', !!text); island.classList.toggle('is-alert', alert); island.classList.toggle('is-busy', busy); if (text) note.textContent = text; if (long) noteTimer = setTimeout(() => say(''), long); };
    const pause = (j, ms) => new Promise(r => setTimeout(() => j.alive && r(), ms));
    const tween = (j, ms, each) => new Promise(r => { const from = performance.now(), go = t => { if (!j.alive) return; const u = clamp((t - from) / ms); each(u); if (u < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); });
    const heart = () => { const p = $('.picture').getBoundingClientRect(), b = state.pictures.lock.image ? p : board.padlock.getBoundingClientRect(), base = air.base; return { x: b.left - base.left + b.width / 2, y: b.top - base.top + b.height * .66 }; };
    const span4 = h => { const base = air.base; return Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot(h.x - x * base.width, h.y - y * base.height))); };
    // padlock burns from the keyhole
    const burn = reach => g => { for (let y = 0, i = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++, i++) { const d = Math.hypot((x + .5 - g.cols / 2) * g.cell, (y + .5 - g.rows * .66) * g.tall) + ((x * 73856093 ^ y * 19349663) >> 5 & 15) * 2.4; if (d < reach - 34) g.glyph[i] = 0; else if (d < reach && (g.glyph[i] || Math.random() < .2)) { g.glyph[i] = any().charCodeAt(0) - 32; g.tone[i] = d > reach - 10 ? 4 : 9; } } };
    const hole = (h, r) => { if (!wall.hidden) wall.style.maskImage = r > 0 ? `radial-gradient(circle at ${h.x}px ${h.y}px,transparent ${r}px,#000 ${r + 26}px)` : ''; };
    const redraw = () => { lock.picture.step(lock, 0); lock.over?.(lock); lock.paint(false); };

    // dashboard tells the lock screen what to wear
    function wear() {
      const p = state.pictures.lock, size = Math.round(face.parentElement.clientWidth ? Math.min(96, view.clientHeight * .13) : 0);
      board.dress(state.widgets.lock, state.lock);
      paint(wall, p, view.clientWidth, view.clientHeight); wall.style.opacity = 1 - p.dim / 100;
      paint(face, state.pictures.profile, size, size); face.style.width = face.style.height = size + 'px';
      view.classList.toggle('has-wall', !!p.image); $('.ls-ask').textContent = 'Enter your password' + (state.seed ? ' or seed phrase' : ''); input.placeholder = state.password || state.seed ? 'The one you chose' : 'Anything opens this one';
      if (now.state === 'locked') { now = styled(now); board.set(now.look, now.at); board.makeRoom(false); }
    }

    // everybody freeze
    function rest(next, glide = false) {
      now = next; view.dataset.state = next.state;
      const locked = next.state === 'locked', open = next.state === 'open';
      head.big.set(locked ? (shownAt = time()) : 'C LOCK');
      for (const name in faces) { const on = name === (locked ? 'locked' : 'title'); faces[name].classList.toggle('is-shown', on && !open); faces[name].inert = !on || open; }
      for (const name in feet) { feet[name].classList.toggle('is-shown', name === next.state); feet[name].inert = name !== next.state; }
      if (locked) board.set(next.look, next.at);
      board.show(locked); board.makeRoom(glide);
      looks.forEach(b => b.setAttribute('aria-pressed', String(locked && b.dataset.pick === next.look)));
      lock.open = open ? 1 : 0; lock.over = null; lock.rate = 0; lock.rest = open || (locked && !!state.pictures.lock.image); hole(null, 0); desk.rest(); desk.el.inert = !open; app.stand.rest = !open || state.page !== 'dashboard';
      press.classList.remove('is-pressed'); if (!locked) input.value = '';
      redraw();
    }
    function cut() { const old = job; job = null; if (old) old.alive = false; section.classList.remove('is-burning'); island.classList.remove('is-away'); air.finish(); if (old) { rest(old.next); say(''); if (old.after) old.after(); } }
    const begin = () => { lockedAt = board.since = Date.now(); wrongs = 0; board.write(); };
    // write it in the diary
    const finish = () => { const s = lockedAt && { at: lockedAt, long: Date.now() - lockedAt, by, wrong: wrongs }; lockedAt = 0; by = 'You'; app.opened(s || null); };

    function change(wanted, glide = true) {
      cut();
      const old = now, next = styled(wanted);
      if (next.state === 'open' && old.state === 'open') return;
      if (next.state === 'locked' && old.state !== 'locked') begin();
      if (!glide || A.still()) { if (next.state !== 'open' && lockedAt && next.state === 'title') lockedAt = 0; rest(next); say(''); if (next.state === 'open') finish(); return; }
      if (next.state === 'open') { unlock(next); return; }
      if (next.state === 'title') lockedAt = 0;
      if (old.state === 'open') { relock(next); return; }
      if (old.state === next.state) { if (old.look === next.look && old.at.x === next.at.x && old.at.y === next.at.y) return; board.turn(next.look, next.at); now = next; looks.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === next.look))); return; }
      const which = s => faces[s.state], was = { head: letters(head, air.base), face: letters(which(old), air.base), board: board.letters(), lock: cells(lock, air.base, .22) };
      rest(next, true);
      air.fly(was.head, letters(head, air.base), { el: head, long: 1050, spread: 460 });
      air.fly(was.face, letters(which(next), air.base), { el: which(next), long: 950, spread: 420, start: 140 });
      if (next.state === 'locked') air.fly(was.lock, board.letters(), { el: board.el, long: 950, spread: 420, start: 320 });
      else if (was.board.length) air.fly(was.board, was.lock, { long: 700, spread: 200, gone: true });
    }

    async function unlock(next) {
      const j = job = { alive: true, next, after: finish }, auto = !input.value && now.state === 'locked', seconds = (Date.now() - board.since) / 1000;
      if (auto) { await pause(j, 260); for (let i = 0; i < 9; i++) { input.value += '*'; await pause(j, 45 + Math.random() * 40); } await pause(j, 160); }
      if (now.state === 'locked') { press.classList.add('is-pressed'); say('Checking', { busy: true }); await pause(j, 420); }
      lock.rate = 60;
      await tween(j, 300, u => { lock.open = 1 - (1 - u) ** 3; });
      const h = heart(), base = air.base, total = span4(h) + 270, long = 1250, speed = d => long * Math.sqrt(clamp(d / total));
      if (!state.open) app.leave('tray');
      desk.ready(h, base);
      air.blast([...letters(head, base), ...letters(faces[now.state], base), ...board.letters(), ...(now.state === 'locked' ? letters(feet.locked, base) : [])], h, speed);
      desk.wave(0); section.classList.add('is-burning'); view.dataset.state = 'opening';
      if (now.state === 'locked') say('Unlocked after ' + span(seconds)); else say('');
      await tween(j, long, u => { const r = total * u * u; lock.over = burn(r); hole(h, r); desk.wave(r); if (u > .5 && island.classList.contains('is-telling')) { say(''); island.classList.add('is-away'); } });
      job = null; section.classList.remove('is-burning'); rest(next); say(''); island.classList.remove('is-away'); finish();
      // jump to the end so a tiny scroll wont lock you out
      if (next.byHand) { own = null; to(STEPS.length - 1); index = STEPS.length - 1; }
      if (next.byHand && !state.away) section.querySelector('.ca-head .ca-solid').focus({ preventScroll: true });
    }

    async function relock(next) {
      const j = job = { alive: true, next };
      rest(next); view.dataset.state = 'closing';
      const h = heart(), base = air.base, total = span4(h) + 270, long = 950;
      desk.ready(h, base);
      const land = (el, start) => { const to = letters(el, base); air.fly(desk.letters(base, Math.ceil(to.length * .8)), to, { el, long: 900, start, when: (q, p) => long * .55 * (1 - Math.hypot(p.x - h.x, p.y - h.y) / total) + Math.random() * 160 }); };
      land(head, 60); land(faces[next.state], 160); if (next.state === 'locked') land(board.el, 260);
      lock.rate = 60; lock.open = 1;
      await tween(j, long, u => { const r = total * (1 - u) ** 1.4; desk.wave(r); hole(h, r); lock.over = burn(r); });
      desk.rest(); hole(null, 0); lock.over = null; view.dataset.state = next.state;
      await tween(j, 240, u => { lock.open = (1 - u) ** 2; });
      job = null; lock.open = 0; lock.rate = 0;
    }

    function step(i, glide) {
      if (i === index) return;
      const down = i > index; index = i;
      if (own?.state === 'open' && down) { if (i === STEPS.length - 1) own = null; return; }
      own = null;
      change(STEPS[i], glide);
    }

    // scroll stuff
    section.classList.add('is-live');
    let want = 0, timer = 0;
    const read = () => { const room = section.offsetHeight - view.offsetHeight, part = room <= 0 ? 0 : -section.getBoundingClientRect().top / room; return EDGE.filter(e => part >= e).length; };
    const to = i => { scrollTo({ top: section.offsetTop + (section.offsetHeight - view.offsetHeight) * AT[i], behavior: 'instant' }); clearTimeout(timer); want = i; };
    addEventListener('scroll', () => { const i = read(); if (i === want) return; want = i; clearTimeout(timer); timer = setTimeout(() => step(i, true), 80); }, { passive: true });
    wear(); want = read(); step(want, false);
    if (!want && !A.still()) { const base = air.base; for (const el of [head, faces.title]) { const list = letters(el, base); air.fly(cells(lock, base, .3), list, { el, long: 1000, spread: 420, start: el === head ? 80 : 260 }); } }
    new ResizeObserver(() => { if (!job) wear(); }).observe(view);

    // clicky stuff
    $('.ls-start').addEventListener('click', e => { e.preventDefault(); to(1); step(1, true); });
    $('.ls-look').addEventListener('click', () => { to(4); step(4, true); });
    looks.forEach(b => b.addEventListener('click', () => { if (now.state !== 'locked' || b.dataset.pick === now.look) return; Object.assign(state.lock, { custom: true, look: b.dataset.pick, at: b.dataset.pick === 'big' ? { x: .5, y: 0 } : b.dataset.pick === 'panel' ? { x: 0, y: .62 } : { x: .5, y: 1 } }); change({ state: 'locked' }); }));
    board.moved = () => { Object.assign(state.lock, { custom: true, look: board.look, at: board.at }); now = { state: 'locked', look: board.look, at: board.at }; };
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (now.state !== 'locked' || job) return;
      const word = input.value.trim();
      if (!word) { wrong('Type a password first'); return; }
      if ((state.password || state.seed) && input.value !== state.password && (!state.seed || word.toLowerCase().replace(/\s+/g, ' ') !== state.seed)) { wrongs++; input.value = ''; wrong('Wrong password'); return; }
      own = { state: 'open', byHand: true }; change(own);
    });
    function wrong(text) {
      say(text, { alert: true, long: 2200 }); input.focus({ preventScroll: true });
      if (A.still()) return;
      const from = performance.now(); lock.rate = 40; form.classList.remove('is-wrong'); void form.offsetWidth; form.classList.add('is-wrong');
      lock.over = g => {
        const strength = 1 - (performance.now() - from) / 460;
        if (strength <= 0) { lock.over = null; lock.rate = 0; return; }
        for (let y = 0; y < g.rows; y++) { const a = y * g.cols, shift = Math.random() < .55 * strength ? Math.round((Math.random() * 2 - 1) * 9 * strength) : 0, row = g.glyph.slice(a, a + g.cols), tone = g.tone.slice(a, a + g.cols); for (let x = 0; x < g.cols; x++) { const f = x - shift, inside = f >= 0 && f < g.cols; g.glyph[a + x] = inside ? row[f] : 0; g.tone[a + x] = inside ? (strength > .22 && tone[f] < 5 ? tone[f] + 5 : tone[f]) : 0; } }
      };
    }
    // lock orders from the dashboard
    function shut(reason) {
      if (job || now.state !== 'open') return;
      by = reason; own = null;
      if (index === STEPS.length - 1) { to(1); index = 1; }
      change(STEPS[Math.max(1, index)]); if (reason === 'You' && matchMedia('(pointer:fine)').matches) input.focus({ preventScroll: true });
    }
    $('.ls-again').addEventListener('click', () => { if (state.away) app.back(); shut('You'); });

    // tick tock
    setInterval(() => {
      if (document.hidden || now.state !== 'locked' || job) return;
      board.write(); $('.ls-fact b').textContent = span((Date.now() - board.since) / 1000);
      if (time() !== shownAt && !air.flights.length) head.big.set(shownAt = time());
    }, 1000);
    $('.ls-date').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }

  function start() {
    A = window.ascii; const { code: c } = A; code = c;
    window.lockParts = { icon, span, letters, cells, Board, Grid: A.Grid, code, heading: A.heading, mount: A.mount, dress: A.dress, still: A.still, tones: A.tonesOf };
    document.querySelectorAll('.picture[data-lock]').forEach(home);
    if (window.CLock) document.querySelectorAll('.ls').forEach(scene);
  }
  if (window.ascii) start(); else document.addEventListener('ascii:ready', start, { once: true });
})();
