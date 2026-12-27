// you click a link and a kagune beats it up
(() => {
  'use strict';
  const kit = window.kaguneAscii, links = [...document.querySelectorAll('a[data-strike]')];
  if (!kit || !links.length) return;
  const { SUB_X, SUB_Y, GLYPHS } = kit, NODES = 30, STRIDE = 5;
  // seconds after the click
  const READY = .55, COILED = 1.04, CONTACT = 1.13, OPEN = CONTACT + 1.95;
  // seconds after the first punch
  const PUSH = .54, FALL = 1.12, PULL = 1.0, GONE = 1.46, NAME = .98;
  const PAUSE = .32, REWIND = 2.1, KEY = 'portfolio-strike';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // letters

  const canvas = document.createElement('canvas');
  let gl, dead = false, programs, textures, buffers, quad, bodies, bodyData, full = 1, cols = 0, rows = 0, cellW = 0, cellH = 0, ratio = 1, W = 0, H = 0;
  const mesh = new Float32Array(STRIDE * 24000);
  let count = 0;
  const put = (x, y, s, v, kind) => { if (count * STRIDE + STRIDE <= mesh.length) mesh.set([x, y, s, v, kind], count++ * STRIDE); };

  // warm up when the mouse gets close
  function prepare() {
    if (dead) return false;
    try {
      if (!gl) {
        gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
        if (!gl) throw new Error('no WebGL');
        programs = { body: kit.build(gl, kit.BODY_F, kit.BODY_V), cells: kit.build(gl, kit.CELLS), draw: kit.build(gl, kit.DRAW) };
        quad = gl.createVertexArray();
        gl.bindVertexArray(quad);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        bodies = gl.createVertexArray();
        gl.bindVertexArray(bodies);
        bodyData = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, bodyData);
        [[0, 2, 0], [1, 3, 8]].forEach(([i, n, from]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, from); });
        textures = { scene: kit.texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), ink: kit.texture(gl, gl.NEAREST), atlas: kit.texture(gl, gl.NEAREST), features: kit.texture(gl, gl.NEAREST) };
        canvas.addEventListener('webglcontextlost', () => { dead = true; if (run) leave(); });
      }
      W = document.documentElement.clientWidth; H = innerHeight;
      ratio = Math.min(devicePixelRatio || 1, 2);
      const w = Math.max(5, Math.round((W < 480 ? 4.5 : 6) * ratio)), h = Math.round(w * 1.875), across = Math.ceil(W * ratio / w), down = Math.ceil(H * ratio / h);
      if (w !== cellW) {
        const letters = kit.glyphTable(cellW = w, cellH = h);
        full = letters.full;
        gl.bindTexture(gl.TEXTURE_2D, textures.atlas);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters.sheet);
        gl.bindTexture(gl.TEXTURE_2D, textures.features);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 8, GLYPHS, 0, gl.RGBA, gl.FLOAT, letters.table);
      }
      if (across !== cols || down !== rows || canvas.width !== across * w) {
        cols = across; rows = down;
        canvas.width = cols * w; canvas.height = rows * h;
        canvas.style.width = cols * w / ratio + 'px'; canvas.style.height = rows * h / ratio + 'px';
        for (const [t, x, y] of [[textures.scene, cols * SUB_X, rows * SUB_Y], [textures.ink, cols, rows]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
        buffers?.forEach(b => gl.deleteFramebuffer(b));
        buffers = [kit.target(gl, textures.scene), kit.target(gl, textures.ink)];
        render();
      }
      return true;
    } catch (error) { dead = true; console.warn(error.message); return false; }
  }
  function use({ program, at }, bindings) {
    gl.useProgram(program);
    Object.entries(bindings).forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at[name], i); });
    return at;
  }
  function render() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[0]);
    gl.viewport(0, 0, cols * SUB_X, rows * SUB_Y);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) {
      gl.bindVertexArray(bodies);
      gl.bindBuffer(gl.ARRAY_BUFFER, bodyData);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, count * STRIDE), gl.DYNAMIC_DRAW);
      gl.uniform2f(use(programs.body, {}).uSpan, cols * cellW / ratio, rows * cellH / ratio);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(quad);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    let u = use(programs.cells, { uScene: textures.scene, uFeatures: textures.features });
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[1]);
    gl.viewport(0, 0, cols, rows);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform1f(u.uFull, full);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = use(programs.draw, { uScene: textures.scene, uInk: textures.ink, uAtlas: textures.atlas });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform2i(u.uCell, cellW, cellH);
    gl.uniform1i(u.uTall, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // the violence part

  let run = null, frame = 0;

  function start(link, returning = false) {
    const r = link.getBoundingClientRect(), near = Math.min(W, H), hit = [r.left + r.width * .5, r.top + r.height * .5];
    const up = hit[1] > H * .34 ? -1 : 1, base = clamp(near * .050, 18, 56);
    const layer = document.createElement('div');
    layer.className = 'strike';
    layer.append(canvas);
    // comes from the right like a bad driver
    const reach = clamp(near * .44, 130, 440), root = [W + base * 1.6, clamp(hit[1] + up * H * .16, H * .12, H * .88)], ready = [Math.min(hit[0] + reach * .86, W - base * 2), hit[1] + up * reach * .52];
    const far = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - hit[0], y - hit[1])));
    run = { link, layer, hit, up, base, near, root, ready, far, phase: returning ? 'held' : 'in', t: returning ? OPEN : 0, last: 0, struck: false, pushed: false, nodes: Array.from({ length: NODES }, () => ({ x: root[0], y: root[1], vx: 0, vy: 0 })), letters: [], splinters: [], glass: shatter(hit, far) };
    title(link, layer);
    document.body.append(layer);
    pieces(link);
    if (returning) pose(OPEN, 0);
    else link.animate([0, 1, -1, 1.5, -1.5, 1, 0].map(x => ({ transform: `translate(${x}px,${-x * .6}px)` })), { duration: (CONTACT - COILED + .22) * 1000, delay: (COILED - .22) * 1000 });
    layer.addEventListener('pointerdown', () => { if (run?.phase === 'in') open(); else if (run?.phase === 'back') leave(); });       // click again if you have no patience
    layer.addEventListener('pointermove', () => { if (run?.tab && performance.now() - run.at > 900) close(); });                       // new tab opens behind this mess
    layer.addEventListener('wheel', event => event.preventDefault(), { passive: false });
    layer.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
    frame = requestAnimationFrame(tick);
  }

  // the title survives everything
  function title(link, layer) {
    let from = link.closest('.project')?.querySelector('[data-big] canvas');
    const copy = document.createElement('canvas');
    copy.className = 'strike-name';
    if (!from) {
      const el = Object.assign(document.createElement('h3'), { textContent: link.dataset.strike }), hold = Object.assign(document.createElement('div'), { className: 'strike-hold' });
      el.dataset.big = '';
      hold.append(el); document.body.append(hold);
      window.asciiHeading?.(el);
      from = el.querySelector('canvas');
      hold.remove();
      run.born = true;
    }
    if (!from?.width) return;
    copy.width = from.width; copy.height = from.height;
    copy.getContext('2d').drawImage(from, 0, 0);
    const w = parseFloat(from.style.width), h = parseFloat(from.style.height), to = [Math.round((innerWidth - w) / 2), Math.round(H * .47 - h / 2)], r = run.born ? { left: to[0], top: to[1] + 26 } : from.getBoundingClientRect();
    Object.assign(copy.style, { width: w + 'px', height: h + 'px', visibility: 'hidden' });
    const note = link.target === '_blank' && Object.assign(document.createElement('p'), { className: 'strike-note', textContent: 'Opening ' + new URL(link.href).hostname.replace(/^www\./, '') });
    layer.append(copy);
    if (note) { note.style.top = to[1] + h + 22 + 'px'; layer.append(note); }
    Object.assign(run, { from: run.born ? null : from, copy, note, start: [r.left, r.top], to, under: !run.born && r.top < (document.querySelector('.header')?.offsetHeight || 0) });   // menu covers this now
  }

  // page goes crunch like real glass
  function shatter(hit, far) {
    const N = 13, RINGS = 8, turn = rnd(0, Math.PI * 2), at = [], panes = [], lines = [];
    for (let i = 0; i < N; i++) {
      let a = turn + (i + rnd(-.3, .3)) / N * Math.PI * 2;
      at.push(Array.from({ length: RINGS + 1 }, (_, j) => { const r = j ? far * 1.25 * Math.pow(j / RINGS, 1.55) * (j < RINGS ? rnd(.86, 1.14) : 1) : 0; if (j) a += rnd(-.09, .09); return [hit[0] + Math.cos(a) * r, hit[1] + Math.sin(a) * r, r]; }));
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < RINGS; j++) {
      const a = at[i], b = at[(i + 1) % N], corners = j ? [a[j], a[j + 1], b[j + 1], b[j]] : [a[0], a[1], b[1]];
      const middle = [0, 1, 2].map(n => corners.reduce((sum, c) => sum + c[n], 0) / corners.length);
      panes.push({ corners, middle, late: clamp(.70 * Math.pow(middle[2] / far, .8) + rnd(-.06, .07), 0, .72), spin: rnd(-.9, .9), lit: rnd(.45, 1), edge: corners.map(() => rnd(.6, 1)) });
      lines.push({ a: a[j], b: a[j + 1], w: lerp(2.6, 1.2, j / RINGS) });
      if (j && Math.random() < .8) lines.push({ a: a[j], b: b[j], w: 1.1, from: a[j][2] * 1.15 });
    }
    return { panes, lines };
  }

  // every letter gets its own flight ticket
  function pieces(link) {
    const { hit, near, layer } = run, r = link.getBoundingClientRect(), words = '[ ' + link.textContent.trim() + ' ]', cw = r.width / words.length;
    run.letters = []; run.splinters = [];
    [...words].forEach((c, i) => {
      if (c === ' ') return;
      const el = Object.assign(document.createElement('span'), { textContent: c, className: 'strike-letter' }), x = r.left + cw * i, dx = x + cw / 2 - hit[0], away = Math.sign(dx) || 1;
      layer.append(el);
      run.letters.push({ el, x, y: r.top, vx: dx * rnd(2, 4.5) + away * rnd(30, 170), vy: -rnd(160, 600), spin: rnd(-10, 10) });
    });
    for (let i = 0; i < 80; i++) { const second = i >= 44, a = rnd(0, Math.PI * 2), v = near * rnd(.5, second ? 2.6 : 1.9); run.splinters.push({ from: second ? PUSH : 0, x: hit[0] + rnd(-.5, .5) * r.width, y: hit[1] + rnd(-.4, .4) * r.height, vx: Math.cos(a) * v, vy: Math.sin(a) * v - near * .25, a, spin: rnd(-14, 14), size: rnd(3, 11), life: rnd(.45, .95) }); }
  }
  function strike(on) {                            // link is fine or link is confetti
    run.struck = on;
    run.link.style.visibility = on ? 'hidden' : '';
    if (run.from) run.from.style.visibility = on ? 'hidden' : '';
    if (run.copy) run.copy.style.visibility = on ? 'visible' : 'hidden';
  }
  function shake(force) {
    const { hit, ready, near } = run, x = (hit[0] - ready[0]) / near * force, y = (hit[1] - ready[1]) / near * force;
    document.querySelector('main')?.animate([0, 1, -.55, .3, 0].map(k => ({ transform: `translate(${x * k}px,${y * k}px)` })), { duration: 280, easing: 'ease-out' });
  }

  // sways like a snake then stabs like a snake
  function tipAt(t) {
    const { ready, hit, near } = run, away = [(ready[0] - hit[0]), (ready[1] - hit[1])], l = Math.hypot(...away) || 1, ax = away[0] / l, ay = away[1] / l;
    const poised = t => { const u = smooth((t - READY * .8) / (COILED - READY * .8)), side = Math.sin((t - READY * .8) * 8.5) * near * .032 * Math.min(1, u * 3), shiver = Math.sin(t * 95) * 1.7 * u * u; return [ready[0] + ax * near * .15 * u - ay * side + shiver, ready[1] + ay * near * .15 * u + ax * side - shiver]; };
    if (t < COILED) return poised(t);
    if (t < CONTACT) { const u = Math.pow((t - COILED) / (CONTACT - COILED), 2.2), from = poised(COILED); return [lerp(from[0], hit[0], u), lerp(from[1], hit[1], u)]; }
    const s = t - CONTACT, ring = s => s > 0 ? near * .022 * Math.sin(s * 38) * Math.exp(-s * 13) : 0, off = ring(s) + ring(s - PUSH) + near * .075 * smooth((s - .18) / .22) * (1 - Math.pow(clamp((s - PUSH + .08) / .08), 2));
    return [hit[0] + ax * off, hit[1] + ay * off];
  }

  function moveKagune(t, dt) {
    const { root, hit, near, up, nodes } = run, tip = tipAt(t), out = clamp((t - CONTACT - PULL) / (GONE - PULL)), steps = 4, h = dt / steps;
    // slides out and back on the same road
    const grown = t < READY ? 1 - Math.pow(1 - t / READY, 2.4) : 1 - Math.pow(out, 1.9);
    let hx = hit[0] - tip[0], hy = hit[1] - tip[1];
    const l = Math.hypot(hx, hy);
    if (l > 8) run.aim = [hx / l, hy / l];
    const aim = run.aim || [-1, 0], long = Math.hypot(tip[0] - root[0], tip[1] - root[1]), coil = smooth((t - READY * .6) / (COILED - READY * .6)) * (1 - smooth((t - COILED) / (CONTACT - COILED)));
    const p1 = [root[0] - long * .46, root[1] + up * (near * .10 + long * (.16 + .12 * coil))], p2 = [tip[0] - aim[0] * long * .36, tip[1] - aim[1] * long * .36 + up * near * (.05 + .10 * coil)];
    const stiff = t < COILED ? 1 : t < CONTACT + .1 ? 2.6 : 1.4;
    for (let k = 0; k < steps; k++) nodes.forEach((p, i) => {
      const part = i / (NODES - 1), s = part * grown, q = 1 - s, wave = near * .024 * smooth(s * 3) * (1 - smooth((s - .7) / .3)) * Math.sin(s * 7 - t * 9);
      const x = q * q * q * root[0] + 3 * q * q * s * p1[0] + 3 * q * s * s * p2[0] + s * s * s * tip[0], y = q * q * q * root[1] + 3 * q * q * s * p1[1] + 3 * q * s * s * p2[1] + s * s * s * tip[1] + wave;
      const f = lerp(46, 28, smooth(part * 1.6)) * stiff;
      if (t < READY || out || i === NODES - 1 || !dt) { p.x = x; p.y = y; return; }
      // spring math that never explodes i checked
      const e = Math.exp(-f * h), dx = p.x - x, dy = p.y - y, ax = p.vx + f * dx, ay = p.vy + f * dy;
      p.x = x + (dx + ax * h) * e; p.y = y + (dy + ay * h) * e; p.vx = (p.vx - f * ax * h) * e; p.vy = (p.vy - f * ay * h) * e;
    });
  }

  const ribbon = (x0, y0, x1, y1, w0, w1, s0, s1, kind) => {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    put(x0 + nx * w0, y0 + ny * w0, s0, 1, kind); put(x0 - nx * w0, y0 - ny * w0, s0, -1, kind); put(x1 + nx * w1, y1 + ny * w1, s1, 1, kind);
    put(x1 + nx * w1, y1 + ny * w1, s1, 1, kind); put(x0 - nx * w0, y0 - ny * w0, s0, -1, kind); put(x1 - nx * w1, y1 - ny * w1, s1, -1, kind);
  };

  // hole is how open split is how cracked
  function paint(hole, split, kagune, t) {
    const { far, glass, base, near } = run, reach = split * far * 1.3;
    count = 0;
    if (split > 0) for (const { a, b, w, from = 0 } of glass.lines) {
      if (from ? reach < from : reach <= a[2]) continue;
      const u = from ? clamp((reach - from) / (far * .08)) : Math.min(1, (reach - a[2]) / (b[2] - a[2])), hot = 1 - .5 * clamp((reach - Math.max(a[2], from)) / (far * .8));
      ribbon(a[0], a[1], lerp(a[0], b[0], u), lerp(a[1], b[1], u), w, w * .8, hot, hot, 4);
    }
    // broken glass becomes letters somehow
    if (hole >= 1) for (const [x, y] of [[0, 0], [W, 0], [0, H], [0, H], [W, 0], [W, H]]) put(x * 1.1, y * 1.1, 0, 0, 3);
    else if (hole > 0) {
      const loose = glass.panes.filter(p => hole > p.late), fan = (c, kind, light) => { for (let i = 1; i + 1 < c.length; i++) for (const n of [0, i, i + 1]) put(c[n][0], c[n][1], light ? light(n) : 0, 0, kind); };
      for (const p of loose) fan(p.corners, 3);
      for (const p of loose) {
        const u = (hole - p.late) / .28;
        if (u >= 1) continue;
        const [mx, my, r] = p.middle, k = 1 - .5 * u, c = Math.cos(p.spin * u) * k, s = Math.sin(p.spin * u) * k, ax = (mx - run.hit[0]) / (r || 1) * near * .10 * u, ay = (my - run.hit[1]) / (r || 1) * near * .10 * u + near * .16 * u * u;
        fan(p.corners.map(([x, y]) => [mx + ax + (x - mx) * c - (y - my) * s, my + ay + (x - mx) * s + (y - my) * c]), 4, n => p.lit * p.edge[n] * (1 - u));
      }
    }
    for (const p of run.splinters) {
      const s = t - CONTACT - p.from, shine = 1 - s / p.life;
      if (s <= 0 || shine <= 0) continue;
      const slow = (1 - Math.exp(-1.8 * s)) / 1.8, px = p.x + p.vx * slow, py = p.y + (p.vy - 500) * slow + 500 * s, turn = p.a + p.spin * s;
      for (let i = 0; i < 3; i++) { const a = turn + i * 2.1 + (i === 2 ? .5 : 0), r = p.size * (i === 1 ? .5 : 1); put(px + Math.cos(a) * r, py + Math.sin(a) * r, .35 + .65 * shine, 0, 5); }
    }
    if (kagune) kit.body(put, run.nodes, { base, side: run.up < 0 ? 1 : -1, clock: t * 6, taper: 2.5, blunt: .13 * smooth((t - CONTACT) / .05) * (1 - smooth((t - CONTACT - PULL) / .08)) });
    render();
  }

  function place(u) {                              // title walks to the middle
    if (!run.copy) return;
    const [ax, ay] = run.start, [bx, by] = run.to, r = devicePixelRatio || 1;
    run.copy.style.transform = `translate(${Math.round(lerp(ax, bx, u) * r) / r}px,${Math.round(lerp(ay, by, u) * r) / r}px)`;
  }

  // the whole drama at one moment
  function pose(t, dt) {
    const s = t - CONTACT, { copy, note } = run, burst = (s, long) => 1 - Math.pow(1 - clamp(s / long), 2.4);
    if (s >= 0 !== run.struck) strike(s >= 0);
    moveKagune(t, dt);
    for (const p of run.letters) {
      p.el.style.opacity = s < 0 ? 0 : clamp(1.6 - s * 1.9);
      if (s >= 0) p.el.style.transform = `translate(${p.x + p.vx * s}px,${p.y + p.vy * s + 700 * s * s}px) rotate(${p.spin * s}rad)`;
    }
    const way = smooth((s - NAME) / .62);
    place(way);
    if (copy) copy.style.opacity = run.born ? smooth((s - NAME - .22) / .36) : run.under ? smooth((s - NAME + .1) / .34) : 1;
    if (note) note.style.opacity = smooth((s - 1.52) / .22);
    // first it cracks then it really cracks
    const split = s <= 0 ? 0 : s < PUSH ? .40 * burst(s, .22) + .05 * clamp((s - .2) / .3) : lerp(.45, 1, burst(s - PUSH, .28));
    paint(s < PUSH ? 0 : .01 + .99 * Math.pow(clamp((s - PUSH) / FALL), 1.45), split, s < GONE, t);
  }

  function tick(now) {
    if (!run) return;
    frame = requestAnimationFrame(tick);
    const dt = run.last ? Math.min(.034, (now - run.last) / 1000) : 0;
    run.last = now;
    if (run.phase === 'held') return;
    run.t += dt;
    if (run.phase === 'back') {                    // dramatic pause then rewind
      const u = clamp((run.t - PAUSE) / REWIND);
      pose(OPEN * (1 - lerp(u, smooth(u), .6)), dt);
      if (u >= 1) leave();
      return;
    }
    if (run.t >= CONTACT && !run.struck) shake(26);
    if (run.t >= CONTACT + PUSH && !run.pushed) { run.pushed = true; shake(38); }
    pose(run.t, dt);
    if (run.t >= OPEN) open();
  }

  // go there and come back

  function open() {
    if (!run || run.phase !== 'in') return;
    const { link, copy, note } = run, to = link.href;
    run.phase = 'held';
    run.at = performance.now();
    pose(OPEN, 0);
    const here = () => {                           // leave a note for later us
      try { sessionStorage.setItem(KEY, JSON.stringify({ name: link.dataset.strike, y: scrollY })); } catch { /* fine we go without it */ }
      run.timer = setTimeout(close, 8000);
      location.assign(to);
    };
    if (link.target !== '_blank') { here(); return; }
    const next = window.open('about:blank', '_blank');
    if (!next) { here(); return; }
    run.tab = true;
    let gone = false;
    const travel = () => { if (gone) return; gone = true; if (!next.closed) next.location.replace(to); };
    try {
      next.opener = null;
      const page = next.document;
      page.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title><style>html{height:100%;background:#0c0809;color-scheme:dark}body{margin:0;color:#a39a90;font:17px/1.65 ui-monospace,"Cascadia Mono",Consolas,Menlo,"DejaVu Sans Mono",monospace;overflow:hidden}canvas{position:fixed;left:50%;transform:translateX(-50%)}p{position:fixed;left:0;right:0;margin:0;text-align:center}</style></head><body></body></html>');
      page.close();
      page.title = link.dataset.strike;
      if (copy) {
        const same = page.createElement('canvas'), line = page.createElement('p');
        same.width = copy.width; same.height = copy.height;
        same.getContext('2d').drawImage(copy, 0, 0);
        Object.assign(same.style, { width: copy.style.width, height: copy.style.height, top: run.to[1] + 'px' });
        line.textContent = note.textContent; line.style.top = note.style.top;
        page.body.append(same, line);
      }
      next.requestAnimationFrame(() => next.requestAnimationFrame(travel));   // already seen it
    } catch { /* just decoration dont cry */ }
    setTimeout(travel, 350);
  }
  function close() {
    if (!run || run.phase !== 'held') return;
    clearTimeout(run.timer);
    try { sessionStorage.removeItem(KEY); } catch { /* nothing to clean */ }
    Object.assign(run, { phase: 'back', t: 0, last: 0 });
  }
  function leave() {
    if (!run) return;
    cancelAnimationFrame(frame);
    clearTimeout(run.timer);
    run.link.style.visibility = '';
    if (run.from) run.from.style.visibility = '';
    run.layer.remove();
    run = null;
    count = 0;
    if (!dead) render();
  }

  for (const link of links) {
    for (const event of ['pointerenter', 'focus', 'touchstart']) link.addEventListener(event, () => { if (!run && !reduced.matches && !window.portfolioMotionPaused) prepare(); }, { passive: true });
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || reduced.matches || window.portfolioMotionPaused) return;
      if (run) { event.preventDefault(); open(); return; }
      if (!prepare()) return;
      event.preventDefault();
      start(link);
    });
  }
  addEventListener('keydown', event => {
    if (!run) return;
    if (event.key === 'Escape') { event.preventDefault(); if (run.phase !== 'held' || run.tab) leave(); }
    else if (/^(Arrow|Page|Home|End| )/.test(event.key)) { event.preventDefault(); event.stopImmediatePropagation(); }   // page stays put good page
  }, true);
  addEventListener('resize', () => { if (run && document.documentElement.clientWidth !== W) leave(); });
  // welcome back
  const returned = () => { if (run?.tab && !document.hidden && performance.now() - run.at > 400) close(); };
  document.addEventListener('visibilitychange', returned);
  addEventListener('focus', returned);
  addEventListener('pageshow', event => { if (event.persisted) close(); });

  // came back from another page so put everything where it was
  (() => {
    let left = null;
    try { left = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch { /* no way back */ }
    const type = performance.getEntriesByType('navigation')[0]?.type, link = left && links.find(a => a.dataset.strike === left.name);
    if (!link || reduced.matches || window.portfolioMotionPaused || document.documentElement.classList.contains('intro-active')) return;
    if (type === 'reload' || (type !== 'back_forward' && !['#projects', '#contact'].includes(location.hash))) return;
    const veil = Object.assign(document.createElement('div'), { className: 'strike strike-veil' }), since = performance.now(), named = () => !link.closest('.project') || link.closest('.project').querySelector('[data-big] canvas');
    document.body.append(veil);
    const begin = () => {
      if ((document.readyState !== 'complete' || !named()) && performance.now() - since < 2500) { setTimeout(begin, 40); return; }
      scrollTo({ top: left.y, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(() => { scrollTo({ top: left.y, behavior: 'instant' }); if (prepare()) { start(link, true); close(); } veil.remove(); }));
    };
    begin();
  })();
})();
