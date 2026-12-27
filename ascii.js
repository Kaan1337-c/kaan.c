// every drawing here is just letters in a trenchcoat
(() => {
  'use strict';
  const TONES = ['#4a4440', '#766e67', '#a39a90', '#cac1b5', '#e9e2d6', '#5c1020', '#861228', '#a81030', '#d0142f', '#ff3b4e'];
  // outfits for the letters
  const SETS = {
    midnight: ['#3d3d3d', '#6a6a6a', '#999999', '#c4c4c4', '#ffffff', '#3a3a3a', '#555555', '#727272', '#8f8f8f', '#c9c9c9'],
    graphite: ['#4b4d4d', '#757777', '#a0a2a2', '#c8caca', '#ffffff', '#474949', '#606262', '#7c7e7e', '#979999', '#cfd1d1'],
    paper: ['#c9c6c2', '#9a9691', '#6a6661', '#3c3936', '#0c0a09', '#e2b3b8', '#cf7f88', '#b84552', '#a01a2c', '#8a0416'],
  };
  const FAMILY = "Consolas,'Cascadia Mono',Menlo,'DejaVu Sans Mono',monospace", RAMP = ' .,:;=+*#%@';
  const art = window.ASCII_ART || {}, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || window.portfolioMotionPaused, code = c => c.charCodeAt(0) - 32, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const any = () => 1 + Math.floor(Math.random() * 93), atlases = new Map(), grids = [], pointer = { x: -1e4, y: -1e4, at: -1e9 };

  // fat letters so the titles look chonky
  function atlas(w, h, tight, tones = TONES) {
    const key = w + 'x' + h + (tight ? 't' : '') + tones[0];
    if (atlases.has(key)) return atlases.get(key);
    const sheet = document.createElement('canvas'), c = sheet.getContext('2d');
    sheet.width = w * 95; sheet.height = h * tones.length;
    c.font = `bold 100px ${FAMILY}`;
    const m = c.measureText('M'), up = m.fontBoundingBoxAscent ?? 78, down = m.fontBoundingBoxDescent ?? 22;
    const points = tight ? (w * 1.06) / m.width * 100 : Math.min((w + .3) / m.width, h * 1.12 / (up + down)) * 100, cap = (m.actualBoundingBoxAscent || 64) * points / 100, high = h * .86 / cap;
    c.font = `bold ${points}px ${FAMILY}`; c.textAlign = 'center';
    tones.forEach((tone, row) => {
      c.fillStyle = c.strokeStyle = tone; c.lineWidth = w * .05;
      for (let g = 1; g < 95; g++) { c.save(); c.beginPath(); c.rect(g * w, row * h, w, h); c.clip(); const l = String.fromCharCode(32 + g); if (tight) { c.translate((g + .5) * w, (row + .93) * h); c.scale(1, high); c.fillText(l, 0, 0); c.strokeText(l, 0, 0); } else c.fillText(l, (g + .5) * w, row * h + (h - (up + down) * points / 100) / 2 + up * points / 100); c.restore(); }
    });
    atlases.set(key, sheet);
    return sheet;
  }

  class Grid {
    constructor(canvas, picture) {
      Object.assign(this, { canvas, picture, c: canvas.getContext('2d'), cols: 0, rows: 0, seen: false, time: 0, wake: 0 });
      canvas.setAttribute('aria-hidden', canvas.getAttribute('role') ? 'false' : 'true');
      new IntersectionObserver(e => { this.seen = e[0].isIntersecting; }, { rootMargin: '60px' }).observe(canvas);
      grids.push(this);
    }
    size(cols, rows, cell, tall = cell * 1.875) {
      if (!(cell > 0)) return;                                                 // invisible things weigh nothing
      const r = devicePixelRatio || 1, w = Math.max(3, Math.round(cell * r)), h = Math.max(5, Math.round(tall * r));
      if (cols === this.cols && rows === this.rows && w === this.w && h === this.h) return;
      Object.assign(this, { cols, rows, w, h, cell: w / r, tall: h / r, sheet: atlas(w, h, this.picture.tight, this.tones), glyph: new Uint8Array(cols * rows), tone: new Uint8Array(cols * rows), drawn: new Uint16Array(cols * rows) });
      this.canvas.width = cols * w; this.canvas.height = rows * h;
      this.canvas.style.width = cols * w / r + 'px'; this.canvas.style.height = rows * h / r + 'px';
      this.picture.fill?.(this, 0);
      this.paint();
    }
    get tones() { return SETS[this.canvas.closest('[data-tones]')?.dataset.tones] || TONES; }
    dress() { if (!this.cols) return; this.sheet = atlas(this.w, this.h, this.picture.tight, this.tones); this.drawn.fill(65535); this.paint(); }
    clear() { this.glyph.fill(0); }
    put(x, y, glyph, tone) { if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) { const i = y * this.cols + x; this.glyph[i] = glyph; this.tone[i] = tone; } }
    text(x, y, s, tone) { for (let i = 0; i < s.length; i++) this.put(x + i, y, code(s[i]), tone); }
    paint(live) {
      const { c, w, h, cols, rows, glyph, tone, drawn } = this;
      let near = null;
      if (live && performance.now() - pointer.at < 1500) { const b = this.canvas.getBoundingClientRect(); near = { x: (pointer.x - b.left) / this.cell, y: (pointer.y - b.top) / this.tall, r: 46 / this.cell }; if (near.x < -near.r || near.x > cols + near.r || near.y < -near.r || near.y > rows + near.r) near = null; }
      for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
        let g = glyph[i], t = tone[i];
        if (g && near) { const d = Math.hypot(x - near.x, (y - near.y) * 1.875) / near.r; if (d < 1 && Math.random() > d) { g = any(); t = 9; } }
        const now = g ? g * 10 + t + 1 : 0;
        if (now === drawn[i]) continue;
        drawn[i] = now;
        c.clearRect(x * w, y * h, w, h);
        if (g) c.drawImage(this.sheet, g * w, t * h, w, h, x * w, y * h, w, h);
      }
    }
  }

  // big chunky titles made of themselves
  const shapes = new Map();
  function shape(letter) {
    if (shapes.has(letter)) return shapes.get(letter);
    if (letter === '%') return ['##..#', '##.#.', '..#..', '.#.##', '#..##'].map(r => [...r].map(c => c === '#'));
    if (letter === '4') return ['##.##', '##.##', '#####', '...##', '...##'].map(r => [...r].map(c => c === '#'));   // this 4 was cosplaying as a 9 so i drew my own
    const k = 16, p = document.createElement('canvas'), c = p.getContext('2d', { willReadFrequently: true });
    p.width = k * 12; p.height = k * 9;
    c.font = `700 ${k * 8}px Silkscreen`; c.fillText(letter, k, k * 7);
    const { data } = c.getImageData(0, 0, p.width, p.height), on = (x, y) => data[((Math.round((y + .5) * k)) * p.width + Math.round((x + .5) * k)) * 4 + 3] > 127;
    const rows = Array.from({ length: 5 }, (_, y) => Array.from({ length: 11 }, (_, x) => on(x, y + 2)));
    let a = 0, b = 10;
    while (a < 10 && !rows.some(r => r[a])) a++;
    while (b > a && !rows.some(r => r[b])) b--;
    const s = rows.map(r => r.slice(a, b + 1));
    shapes.set(letter, s);
    return s;
  }
  // titles can say other stuff too
  function heading(el) {
    if (el.big) return el.big;
    const canvas = document.createElement('canvas'), name = document.createElement('span'), cells = [], free = el.hasAttribute('data-free');
    let said = el.textContent.trim(), cols = 2;
    name.className = 'unseen'; name.textContent = said;
    const lay = words => {
      cells.length = 0; said = words;
      let x = 0;
      for (const l of words.toUpperCase().replace('’', "'")) { if (l === ' ') { x += 2; continue; } const s = shape(l); s.forEach((row, y) => row.forEach((on, i) => { if (on) cells.push([(x + i) * 2, y, code(l)], [(x + i) * 2 + 1, y, code(l)]); })); x += s[0].length + 1; }
      cols = Math.max(2, (x - 1) * 2);
    };
    lay(said);
    el.replaceChildren(name, canvas); el.classList.add('drawn');
    const grid = new Grid(canvas, { rate: 12, tight: true, fill(g) { g.clear(); for (const [a, b, l] of cells) g.put(a, b, l, el.big?.tone ?? 4); } });
    const fit = () => {
      const r = devicePixelRatio || 1, side = getComputedStyle(el), box = el.parentElement, pad = getComputedStyle(box);
      const room = free ? Infinity : (box.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - parseFloat(side.marginLeft) - parseFloat(side.marginRight)) / cols, cell = Math.max(free ? 2 * r : 3, Math.floor(Math.min(parseFloat(side.fontSize) / 16, room) * r)) / r;
      grid.size(cols, 5, cell, cell * 1.75);
    };
    el.big = { grid, canvas, fit, get said() { return said; }, set(words, tone) { if (words === said && tone === el.big.tone) return; el.big.tone = tone; lay(words); fit(); grid.picture.fill(grid); grid.paint(); } };
    fit(); addEventListener('resize', fit);
    return el.big;
  }

  window.asciiHeading = heading;

  // the tree with hair loss
  const tree = {
    rate: 12,
    fill(g) { const a = g.art; for (let i = 0; i < a.c.length; i++) { g.glyph[i] = a.c.charCodeAt(i) - 32; g.tone[i] = +a.t[i]; } },
    step(g, dt) {
      this.fill(g);
      g.petals ||= Array.from({ length: 16 }, () => ({ x: Math.random() * g.cols, y: Math.random() * g.rows, s: 2 + Math.random() * 3, p: Math.random() * 6, l: code("'*,.`"[Math.floor(Math.random() * 5)]) }));
      for (const p of g.petals) { p.y += p.s * dt; p.x -= p.s * dt * .9; if (p.y > g.rows || p.x < 0) { p.y = g.rows * .3 * Math.random(); p.x = g.cols * (.15 + .85 * Math.random()); } const x = Math.round(p.x + Math.sin(g.time + p.p) * 2), y = Math.floor(p.y); if (!g.glyph[y * g.cols + x]) g.put(x, y, p.l, 8); }
    },
  };

  // 3d stuff one ray per letter pray for the cpu
  const mark = (x, y) => { const m = art.mark, q = v => clamp((v / m.span + 1) / 2 * (m.n - 1), 0, m.n - 1.001), a = q(x), b = q(y), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, d = m.d, k = j * m.n + i; return ((d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + m.n] * (1 - u) + d[k + m.n + 1] * u) * v) / 100; };
  const round = (x, y, z, a, b, c, r) => { const i = Math.abs(x) - a + r, j = Math.abs(y) - b + r, k = Math.abs(z) - c + r; return Math.hypot(Math.max(i, 0), Math.max(j, 0), Math.max(k, 0)) + Math.min(Math.max(i, j, k), 0) - r; };
  let opened = 0;                                            // padlock with one leg out
  const SOLIDS = {
    lock: {
      far(x, y, z) { const top = y + .36 + opened * .24, ring = top > 0 ? Math.hypot(Math.abs(x) - .44, z) : Math.hypot(Math.hypot(x, top) - .44, z); return Math.min(round(x, y - .42, z, .74, .56, .30, .12), Math.max(ring - .125, y - (x > 0 ? .4 - opened * .86 : .4))); },
      paint: (x, y, z) => Math.abs(z) > .22 && (Math.hypot(x, y - .32) < .15 || (Math.abs(x) < .065 + (y - .32) * .10 && y > .32 && y < .70)) ? 1 : 0,
    },
    mark: { far: (x, y, z) => Math.max(mark(x, y), Math.abs(z) - .20) * .85, paint: () => 0 },
  };
  const solid = {
    rate: 18,
    fill(g) { this.step(g, 0); },
    step(g) {
      opened = g.name === 'lock' ? g.open || 0 : 0;
      const { far, paint } = SOLIDS[g.name], turn = still() && !g.time ? -.55 : Math.sin(g.time * .55 - .6) * .95, tip = .20 + Math.sin(g.time * .4) * .08;
      const cy = Math.cos(turn), sy = Math.sin(turn), cx = Math.cos(tip), sx = Math.sin(tip), zoom = 1.32, L = [-.50, -.62, .60];
      const dir = [-sy * cx, -sx, -cy * cx], spin = (x, y, z) => { const b = y * cx - z * sx, c = y * sx + z * cx; return [x * cy + c * sy, b, -x * sy + c * cy]; };
      const d = (() => { const a = spin(0, 0, 0), b = spin(0, 0, -1); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; })(), l = spin(...L);
      for (let r = 0, i = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++, i++) {
        const o = spin(((q + .5) / g.cols * 2 - 1) * zoom, ((r + .5) / g.rows * 2 - 1) * zoom * (g.rows * 1.875 / g.cols), 2);
        let t = .4, hit = 0;
        for (let n = 0; n < 30 && t < 3.6; n++) { const f = far(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (f < .012) { hit = 1; break; } t += f; }
        if (!hit) { g.glyph[i] = 0; continue; }
        const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, e = .02, f = far(x, y, z);
        let a = far(x + e, y, z) - f, b = far(x, y + e, z) - f, c = far(x, y, z + e) - f;
        const m = Math.hypot(a, b, c) || 1, sx2 = (q + .5) / g.cols - .5, sy2 = (r + .5) / g.rows - .5, lit = clamp((.14 + .96 * Math.max(0, (a * l[0] + b * l[1] + c * l[2]) / m)) * (1.02 - .75 * (sx2 + sy2 * .8)));
        g.glyph[i] = code(RAMP[1 + Math.min(9, Math.floor(lit * 9.6))]);
        g.tone[i] = Math.min(4, Math.floor(lit * 5.4));
        if (paint(x, y, z)) { g.glyph[i] = code('@'); g.tone[i] = 8; }
      }
    },
  };

  // the moon going for a swim
  const sea = {
    rate: 10,
    fill(g) { this.step(g, 0); },
    step(g) {
      const line = Math.round(g.rows * .56), r = Math.min(line / 1.3, g.cols * (g.cols < 110 ? .36 : .30) / 1.875), mx = g.cols * (g.cols < 110 ? .5 : .70), my = line - r * .22, t = g.time;
      g.clear();
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        if (y < line) {
          const a = (x + .5 - mx) / 1.875 / r, b = (y + .5 - my) / r, d = a * a + b * b;
          if (d < 1) { const lit = clamp(1.04 - Math.hypot(a + .34, b + .42) * .58); g.put(x, y, code(RAMP[3 + Math.min(7, Math.floor(lit * 8))]), 6 + Math.min(3, Math.floor(lit * 3.7))); }
        } else {
          const deep = (y - line) / (g.rows - line), wave = Math.sin(x * .16 / (.35 + deep) + t * 1.1 + y * 1.7) + Math.sin(x * .07 / (.35 + deep) - t * .8 + y * 2.9), path = Math.abs(x + .5 - mx + Math.sin(y * 1.3 + t * 1.4) * 3 * deep) / 1.875, wide = r * (.86 - .34 * deep);
          if (path < wide && wave > -.55 + deep * .8) g.put(x, y, code(wave > .9 ? '=' : wave > .2 ? '~' : '-'), wave > .8 ? 9 : wave > .1 ? 8 : 6);
          else if (wave > 1.25) g.put(x, y, code(wave > 1.6 ? '~' : '-'), deep > .5 ? 1 : 0);
        }
      }
    },
  };

  // wake everybody up
  const PICTURES = { tree, sea, lock: solid, mark: solid };
  function start() {
    document.querySelectorAll('[data-big]').forEach(heading);
    const mount = canvas => {
      // picture squeezes into its box like a cat
      const name = canvas.dataset.ascii, grid = new Grid(canvas, PICTURES[name]), box = canvas.parentElement;
      grid.name = name;
      const fit = () => {
        const w = box.clientWidth, h = box.clientHeight, r = devicePixelRatio || 1;
        // biggest letter that still fits
        const most = (cols, rows, wide = w) => { let n = Math.floor(Math.min(wide / cols, h / rows / 1.8) * r); while (n > 3 && rows * Math.round(n * 1.875) > h * r) n--; return Math.max(3, n) / r; };
        if (w <= 0 || h <= 0) return;
        if (name === 'tree') {                       // trunk may leave the page its fine
          const cell = a => most(a.w, a.h, w * 1.18), a = cell(art.tree) >= 4.4 ? art.tree : art.treeSmall;
          if (a !== grid.art) grid.petals = null;
          grid.art = a; grid.size(a.w, a.h, cell(a));
          canvas.style.right = Math.min(0, w - a.w * grid.cell) + 'px';
        }
        else if (name === 'sea') { const cell = w < 650 || h < 230 ? 6 : clamp(w / 190, 7, 11); grid.size(Math.ceil(w / cell), Math.ceil(h / cell / 1.875), cell); }
        else { const cols = w < 430 || h < 330 ? 50 : 66, rows = Math.round(cols * .50); grid.size(cols, rows, Math.min(14, most(cols, rows))); }
      };
      canvas.ascii = { grid, fit }; fit(); new ResizeObserver(fit).observe(box);
    };
    document.querySelectorAll('canvas[data-ascii]').forEach(mount);
    window.ascii = { Grid, TONES, RAMP, code, still, clamp, heading, mount, tonesOf: el => SETS[el.closest('[data-tones]')?.dataset.tones] || TONES, dress: root => grids.forEach(g => { if (root.contains(g.canvas)) g.dress(); }) }; document.dispatchEvent(new Event('ascii:ready'));
    let last = 0;
    const tick = now => {
      requestAnimationFrame(tick);
      if (document.hidden || /intro-(active|breaking)/.test(document.documentElement.className) || still()) { last = 0; return; }
      const dt = last ? Math.min(.12, (now - last) / 1000) : 0;
      last = now;
      for (const g of grids) {
        if (!g.seen || !g.cols || g.rest) continue;
        g.wake += dt;
        if (g.wake < 1 / (g.rate || g.picture.rate)) continue;
        const step = Math.min(.15, g.wake); g.wake = 0; g.time += step;
        g.picture.step?.(g, step); g.over?.(g);
        g.paint(true);
      }
    };
    requestAnimationFrame(tick);
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now() }); }, { passive: true });
  (document.fonts ? document.fonts.load('700 64px Silkscreen').catch(() => {}) : Promise.resolve()).then(start);

  // where the sad guy sits
  const stage = document.getElementById('sakura-scene');
  if (stage) {
    window.kanekiBox = () => { const w = stage.clientWidth, h = Math.min(stage.clientHeight, w * 501 / 399), s = h * 399 / 501; return { x: stage.offsetLeft + (innerWidth < 650 ? (w - s) / 2 : w - s), y: stage.offsetTop + stage.clientHeight - h, w: s, h }; };
    const move = () => document.dispatchEvent(new Event('kaneki:place'));
    new ResizeObserver(move).observe(stage); addEventListener('load', move);
  }
})();
