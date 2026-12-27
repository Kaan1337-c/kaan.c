// clock dashboard but all the numbers are fake
(() => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), two = n => String(n).padStart(2, '0'), MIN = 60000;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let P;                                                                        // borrowed from lock screen js

  const PAGES = {
    dashboard: ['Dashboard', 'Dashboard', 'Your lock, your day, and your PC at a glance.', ''],
    performance: ['Performance', 'Performance', 'CPU, memory, and disk over the last minute.', 'Windows 64-bit  ·  16 logical processors  ·  16.0 GB RAM'],
    applications: ['Applications', 'Applications', 'Running applications in your Windows session.', 'Select a column heading to sort. CPU is a share of the whole system.'],
    recent: ['Recent apps', 'Recent apps', 'Applications used while C LOCK is running.', 'Observed while C LOCK is running.'],
    applocks: ['App locks', 'App locks', 'Choose applications and their authentication method.', ''],
    appearance: ['Appearance', 'Appearance', 'Drag pictures and widgets in the preview. It saves by itself.', ''],
    security: ['Security', 'Security', 'Manage your password, seed phrase, and automatic lock.', ''],
  };
  const WIDGETS = [['clock', 'Clock'], ['cpu', 'CPU'], ['memory', 'Memory'], ['disk', 'Disk'], ['battery', 'Battery'], ['today', 'Time today'], ['locked', 'Lock']], PLACES = ['island', 'menu', 'tray', 'lock', 'dashboard'];
  const THEMES = ['ghoul', 'midnight', 'graphite', 'paper'], AUTO = [[0, 'Off'], [1, 'After 1 minute'], [3, 'After 3 minutes'], [5, 'After 5 minutes'], [10, 'After 10 minutes'], [15, 'After 15 minutes'], [30, 'After 30 minutes'], [60, 'After 1 hour']];
  const WORDS = 'amber anchor basil beacon birch bridge candle canyon cedar cinder clover copper coral crater dune ember falcon fern flint forest garnet glacier harbor hazel hollow indigo island ivory jasper juniper kettle lantern lemon linen maple marble meadow mirror mosaic nectar oak olive onyx orchid pebble pepper pine plum quartz raven ribbon river saffron shadow silver spruce stone summit thistle timber velvet violet walnut willow'.split(' ');
  const fresh = () => ({ lock: ['cpu', 'memory', 'battery', 'locked'], island: ['clock', 'cpu', 'memory', 'locked'], menu: ['cpu', 'memory', 'today', 'locked'], tray: ['clock', 'cpu', 'memory', 'today', 'locked'], dashboard: ['cpu', 'memory', 'disk', 'today', 'locked'] });
  const paper = () => ({ image: null, name: '', show: 'picture', letter: 1, zoom: 1, dim: 45, x: .5, y: .5, strength: 80 });

  const start = Date.now(), state = {
    page: 'dashboard', tab: 'lock', part: 'widgets', theme: 'ghoul', fps: false, startup: false, away: null,
    widgets: fresh(), lock: { look: 'tiles', at: { x: .5, y: 1 }, size: 1, back: 80, custom: false },
    pictures: { lock: paper(), dashboard: paper(), profile: paper(), island: paper() }, library: [],
    corner: 0, hover: true, notices: true, panels: true, glass: true, solid: 75, side: 224,
    password: '', seed: '', auto: 0, shortcut: false, open: true,
    since: start - 72 * MIN, locks: [{ at: start - 114 * MIN, long: 42 * MIN, by: 'Idle', wrong: 3 }, { at: start - 298 * MIN, long: 3 * MIN, by: 'Startup', wrong: 0 }],
    guarded: [], sort: 'cpu', down: true, search: '', chosen: null,
    apps: [['Browser', 'browser.exe', 1200, 4.2, 420, 154, 2], ['Editor', 'editor.exe', 1400, 1.1, 216, 88, 8], ['Music', 'music.exe', 2316, .6, 148, 42, 31], ['Notes', 'notes.exe', 3052, .1, 64, 18, 55], ['Terminal', 'terminal.exe', 3480, .3, 92, 0, 0], ['Mail', 'mail.exe', 4124, .2, 176, 0, 0], ['Files', 'files.exe', 912, .4, 88, 0, 0], ['Calendar', 'calendar.exe', 4660, .1, 71, 0, 0]].map(([name, exe, pid, cpu, memory, today, ago]) => ({ name, exe, pid, cpu, memory, today, ago })),
  };

  // fake numbers factory
  const sim = {
    cpu: [], memory: [], read: [], write: [], aim: .25, burst: 0, battery: .68,
    step() {
      const add = (list, v) => { list.push(v); if (list.length > 61) list.shift(); }, last = (list, d) => list.at(-1) ?? d;
      if (Math.random() < .14) this.aim = .12 + Math.random() ** 2 * .55;
      if (Math.random() < .05) this.burst = 1;
      add(this.cpu, clamp(last(this.cpu, .25) + (this.aim - last(this.cpu, .25)) * .28 + (Math.random() - .5) * .05, .03, .95));
      add(this.memory, clamp(last(this.memory, .42) + (Math.random() - .5) * .006 + (.42 - last(this.memory, .42)) * .05, .36, .5));
      add(this.read, Math.max(12, last(this.read, 200) * .72 + this.burst * (500 + Math.random() * 900) + Math.random() * 60)); add(this.write, Math.max(4, last(this.write, 60) * .8 + Math.random() * 40 + (Math.random() < .06 ? 300 : 0))); this.burst *= .55;
    },
    get now() { return { cpu: this.cpu.at(-1), memory: this.memory.at(-1), disk: this.read.at(-1) + this.write.at(-1) }; },
  };
  for (let i = 0; i < 61; i++) sim.step();
  const clock = (t = Date.now()) => { const d = new Date(t); return two(d.getHours()) + ':' + two(d.getMinutes()); };
  const spell = ms => { const m = Math.floor(ms / MIN); return m < 1 ? '<1 min' : m < 60 ? m + ' min' : Math.floor(m / 60) + 'h ' + two(m % 60) + 'm'; };
  const day = t => { const d = new Date(t), now = new Date(); return (d.toDateString() === now.toDateString() ? 'Today ' : 'Yesterday ') + clock(t); };
  const rate = kb => kb >= 1000 ? [(kb / 1000).toFixed(1), 'MB/s'] : [String(Math.round(kb)), 'KB/s'];
  const worked = () => (302 * MIN + Date.now() - start), today = list => list.filter(l => new Date(l.at).toDateString() === new Date().toDateString());
  // same fact everywhere no lies between friends
  function fact(kind, since) {
    P ||= window.lockParts;
    const n = sim.now, quiet = state.fps && 'cpu memory disk'.includes(kind);
    if (quiet) return { text: 'Paused', big: '--', unit: '' };
    if (kind === 'cpu' || kind === 'memory') { const v = Math.round(n[kind] * 100); return { text: v + '%', big: String(v), unit: '%', level: n[kind] }; }
    if (kind === 'battery') return { text: '68%', big: '68', unit: '%', level: .68 };
    if (kind === 'disk') { const [v, unit] = rate(n.disk); return { text: v + ' ' + unit, big: v, unit }; }
    if (kind === 'today') { const m = Math.floor(worked() / MIN), h = Math.floor(m / 60); return { text: h + 'h ' + two(m % 60) + 'm', big: h + ':' + two(m % 60), unit: 'h' }; }
    if (kind === 'clock') return { text: clock(), big: clock(), unit: '' };
    if (since) { const t = P.span((Date.now() - since) / 1000), [v, unit = ''] = t.split(' '); return { text: t, big: v, unit }; }
    return { text: spell(Date.now() - state.since), big: '', unit: '' };
  }

  // your picture but maybe letters
  function paint(canvas, pic, w, h, scale = 1) {
    P ||= window.lockParts;
    const r = Math.min(2, devicePixelRatio || 1), c = canvas.getContext('2d', { willReadFrequently: true });
    canvas.hidden = !pic.image; if (!pic.image || !(w > 0) || !(h > 0)) return;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
    const cover = (c, W, H) => { const s = Math.max(W / pic.image.width, H / pic.image.height) * pic.zoom, a = pic.image.width * s, b = pic.image.height * s; c.drawImage(pic.image, (W - a) * pic.x, (H - b) * pic.y, a, b); };
    if (pic.show === 'picture') { c.imageSmoothingQuality = 'high'; cover(c, canvas.width, canvas.height); return; }
    const cell = Math.max(2.2, 8 * pic.letter * scale), cols = Math.ceil(w / cell), rows = Math.ceil(h / cell / 1.875), small = document.createElement('canvas'), s = small.getContext('2d', { willReadFrequently: true });
    small.width = cols; small.height = rows; s.imageSmoothingQuality = 'high'; s.scale(1 / cell, 1 / cell / 1.875); cover(s, w, h);
    const { data } = s.getImageData(0, 0, cols, rows), lum = new Float32Array(cols * rows), tones = P.tones(canvas), ramp = ' .,:;=+*#%@';
    for (let i = 0; i < lum.length; i++) lum[i] = (.3 * data[i * 4] + .59 * data[i * 4 + 1] + .11 * data[i * 4 + 2]) / 255;
    const sorted = Float32Array.from(lum).sort(), low = sorted[Math.floor(sorted.length * .03)], high = Math.max(low + .1, sorted[Math.floor(sorted.length * .97)]);
    // white letters first then we splash color on them
    const rgb = tones.map(t => { c.fillStyle = t; return c.fillStyle.match(/[\da-f]{2}/g).map(v => parseInt(v, 16)); }), hues = s.createImageData(cols, rows), FAMILY = "Consolas,'Cascadia Mono',Menlo,monospace";
    c.scale(r, r); c.font = `bold 100px ${FAMILY}`; c.font = `bold ${cell * 100 / c.measureText('M').width}px ${FAMILY}`; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    for (let y = 0, i = 0; y < rows; y++) {
      let words = '';
      for (let x = 0; x < cols; x++, i++) {
        const v = clamp((lum[i] - low) / (high - low)), [a, b, d] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], top = Math.max(a, b, d, 1), lift = Math.min(255, 70 + top * .95) / top;
        words += ramp[Math.min(10, Math.floor((v ** .85) * 10.99))];
        const hue = pic.show === 'color' ? [a * lift, b * lift, d * lift] : rgb[a - Math.max(b, d) > 46 ? Math.min(9, 6 + Math.floor(v * 3.9)) : Math.min(4, Math.floor(v * 4.9))];
        hues.data.set([hue[0], hue[1], hue[2], 255], i * 4);
      }
      c.fillText(words, 0, (y + .5) * cell * 1.875);
    }
    s.putImageData(hues, 0, 0); c.globalCompositeOperation = 'source-in'; c.imageSmoothingEnabled = false; c.drawImage(small, 0, 0, cols * cell, rows * cell * 1.875);
  }

  // html soup
  const icon = n => P.icon(n), frame = (title, note, body, cls = '') => `<section class="ca-frame ${cls}"><h3>${title}</h3>${note === null ? '' : `<span class="ca-note">${note}</span>`}<div class="ca-in">${body}</div></section>`;
  const choice = (name, label, list, now) => `<div class="ca-choice" role="group" aria-label="${label}" data-choice="${name}">${list.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
  const check = (name, text, on, label) => `<label class="ca-check${text ? '' : ' alone'}"><input type="checkbox" data-check="${name}"${on ? ' checked' : ''}${label ? ` aria-label="${label}"` : ''}><i></i>${text ? `<span>${text}</span>` : ''}</label>`;
  const slider = (name, text, min, max, step, unit) => `<label class="ca-slider"><span>${text}</span><output></output><input type="range" data-slide="${name}" data-unit="${unit}" min="${min}" max="${max}" step="${step}"></label>`;
  const line = (name, text) => `<div><dt>${text}</dt><i aria-hidden="true"></i><dd data-f="${name}"></dd></div>`;
  const gauge = (v, n) => { const k = Math.round(clamp(v) * n); return `<span class="ca-gauge" aria-hidden="true"><i>${'#'.repeat(k)}</i><s>${'.'.repeat(n - k)}</s></span>`; };
  const meter = (kind, title) => frame(title, '', `<div class="ca-number"><b class="ca-big" data-free data-big-of="${kind}">0</b><span></span></div><div class="ca-chart" data-chart="${kind}"><canvas></canvas></div>`, 'ca-meter" data-card="' + kind);
  const PADLOCK = '   @@##**\n   @@   +=\n   @%    +=\n@@@%%%##*++\n@%%%#<i>#*</i>*++=\n@%%##<i>@@</i>+=:\n%%%##<i>@@</i>=:.\n%%###<i>*#</i>=:.\n ##**++=::.';

  const markup = () => `
    <canvas class="ca-wall" hidden></canvas>
    <aside class="ca-side">
      <div class="ca-brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 3h19v6H12v14h15v6H8v-4H4V7h4z" fill="var(--bone)"/><path d="M16 17v-4h2v-2h6v2h2v4h2v8H14v-8zm2 0h6v-4h-6z" fill="var(--lit)"/></svg><b>LOCK</b></div>
      <p class="ca-status">Example data</p>
      <nav aria-label="Pages of C LOCK"><h4>Pages</h4>${Object.entries(PAGES).map(([k, [t]]) => `<button type="button" data-page="${k}">${icon(k)}<span>${t}</span></button>`).join('')}</nav>
      <div class="ca-actions"><h4>Actions</h4><button type="button" role="switch" aria-checked="false" data-do="fps">${icon('bolt')}<span>FPS mode</span><i class="ca-switch"></i></button><button type="button" role="switch" aria-checked="false" data-do="startup">${icon('start')}<span>Run at startup</span><i class="ca-switch"></i></button><button type="button" data-do="windows">${icon('screen')}<span>Windows lock</span></button><button type="button" data-do="password">${icon('key')}<span>Change password</span></button></div>
      ${frame('Now', '', '', 'ca-now')}
      <div class="ca-out"><button type="button" data-do="exit">${icon('exit')}<span>Exit</span></button><button type="button" data-do="uninstall">${icon('trash')}<span>Uninstall</span></button></div>
    </aside>
    <div class="ca-main">
      <div class="ca-top"><div class="ca-island" tabindex="0" role="group" aria-label="Island"><canvas hidden></canvas><div class="ca-rest"><span><i>&gt;</i> <b>C LOCK</b> <s>/</s> guest</span><span class="ca-fact"></span></div><div class="ca-tiles"></div><p class="ca-tell" role="status"></p></div><button type="button" class="ca-min" data-do="minimize" aria-label="Minimize">[_]</button></div>
      <header class="ca-head"><div><h2 class="ca-title">Dashboard</h2><p></p></div><button type="button" class="ca-solid" data-do="lock">Lock PC</button></header>
      <div class="ca-gone" hidden><i>[!]</i><span></span><button type="button" class="ca-link" data-do="history">Show</button><button type="button" class="ca-quiet" data-do="dismiss">Dismiss</button></div>
      <div class="ca-pages">
        <div data-name="dashboard"><div class="ca-row ca-first">${frame('Lock', '', `<div class="ca-stand"><canvas data-ascii="lock"></canvas></div><dl class="ca-facts">${line('since', 'Unlocked since')}${line('locked', 'Locked today')}${line('wrong', 'Wrong attempts')}${line('auto', 'Automatic lock')}${line('guarded', 'Protected apps')}</dl>`, 'ca-locker" data-card="locked')}${frame('Today', '', '<ul class="ca-used"></ul>', '" data-card="today')}</div><div class="ca-row ca-three">${meter('cpu', 'CPU')}${meter('memory', 'Memory')}${meter('disk', 'Disk')}</div><p class="ca-none" hidden>Every card is hidden. Choose them in Appearance, Widgets.</p></div>
        <div data-name="performance">${frame('CPU', '', '<div class="ca-chart" data-chart="cpu"><canvas></canvas></div>', '" data-note="cpu')}<div class="ca-row">${frame('Memory', '', '<div class="ca-chart" data-chart="memory"><canvas></canvas></div>', '" data-note="memory')}${frame('Disk', '', '<div class="ca-chart" data-chart="disk"><canvas></canvas></div><p class="ca-key"><i>#</i> Read &nbsp; <b>~</b> Write</p>', '" data-note="disk')}</div></div>
        <div data-name="applications">${frame('Running', '', `<div class="ca-bar"><input type="search" placeholder="Search" aria-label="Search applications" maxlength="60" autocomplete="off" spellcheck="false"><button type="button" class="ca-link" data-do="guard" disabled>Lock app</button><button type="button" class="ca-link" data-do="refresh">Refresh</button></div><div class="ca-scroll"><table class="ca-table"><thead><tr>${[['name', 'Application'], ['pid', 'PID'], ['cpu', 'CPU'], ['memory', 'Memory']].map(([k, t]) => `<th data-k="${k}"><button type="button">${t}</button></th>`).join('')}</tr></thead><tbody></tbody></table></div>`, 'ca-list')}</div>
        <div data-name="recent">${frame('Recently used', '', '<div class="ca-scroll"><table class="ca-table"><thead><tr><th>Application</th><th>Today</th><th>Last used</th></tr></thead><tbody></tbody></table></div>', 'ca-list')}${frame('Application starts', null, '<div class="ca-scroll"><table class="ca-table"><thead><tr><th>Application</th><th>Event</th><th>Observed at</th></tr></thead><tbody></tbody></table></div>', 'ca-list')}</div>
        <div data-name="applocks">${frame('Protected applications', null, '<div class="ca-bar ca-left"><button type="button" class="ca-link" data-do="add">Add application</button><button type="button" class="ca-link" data-do="edit">Edit</button><button type="button" class="ca-link" data-do="remove">Remove</button><button type="button" class="ca-link" data-do="run">Open</button></div><div class="ca-scroll"><table class="ca-table"><thead><tr><th>Application</th><th>Executable</th><th>Authentication</th></tr></thead><tbody></tbody></table><p class="ca-none">No protected applications yet.</p></div>', 'ca-list')}</div>
        <div data-name="appearance"><div class="ca-tabs">${choice('tab', 'What to change', [['lock', 'Lock screen'], ['dashboard', 'Dashboard'], ['profile', 'Profile'], ['island', 'Island'], ['theme', 'Theme'], ['widgets', 'Widgets']], 'lock')}<span role="status">Saved</span></div>
          <div class="ca-studio" data-studio="picture">${frame('Preview', '', '<div class="ca-host"><div class="ca-stage"></div></div>', 'ca-preview')}${frame('Your pictures', null, `<div class="ca-library"><button type="button" class="ca-add" data-do="choose" aria-label="Add a picture">+</button><span class="ca-shelf"></span></div><input type="file" accept="image/*" hidden>`, 'ca-shots')}
            ${frame('Settings', null, `<div class="ca-part">${choice('part', 'Part of the lock screen', [['picture', 'Picture'], ['widgets', 'Widgets']], 'widgets')}</div>
              <div class="ca-set" data-set="widgets"><div class="ca-checks">${WIDGETS.map(([k, t]) => check('lock.' + k, k === 'locked' ? 'Time locked' : t)).join('')}</div>${choice('look', 'Look of the widgets', [['tiles', 'Tiles'], ['panel', 'Panel'], ['big', 'Big'], ['line', 'Line']], 'tiles')}${slider('size', 'Size', .7, 1.8, .1, '×')}${slider('back', 'Background', 0, 100, 1, '%')}<button type="button" class="ca-quiet" data-do="center">Reset widgets</button><p>Lock the PC to see them in place. Anyone near it can read them without your password.</p></div>
              <div class="ca-set" data-set="picture"><button type="button" class="ca-solid" data-do="choose">Choose picture</button><div class="ca-pair"><button type="button" class="ca-quiet" data-do="place">Reset position</button><button type="button" class="ca-quiet" data-do="clear">Remove</button></div><div class="ca-with"><p class="ca-label">Show as</p>${choice('show', 'Show as', [['picture', 'Picture'], ['ascii', 'ASCII'], ['color', 'ASCII color']], 'picture')}${slider('letter', 'Letter size', .6, 2.4, .1, '×')}${slider('zoom', 'Zoom', 1, 3, .05, '×')}${slider('dim', 'Dim', 0, 85, 1, '%')}${slider('strength', 'Picture strength', 0, 100, 1, '%')}</div><p class="ca-about"></p></div>`, 'ca-settings')}</div>
          <div class="ca-studio ca-theme" data-studio="theme">${frame('Theme', null, `<div class="ca-themes">${THEMES.map(t => `<button type="button" data-theme="${t}" data-tones="${t}" aria-pressed="false"><span class="ca-face"><b>09:41</b><i></i><i></i></span><pre aria-hidden="true">${PADLOCK}</pre><em>${t[0].toUpperCase() + t.slice(1)}</em></button>`).join('')}</div>`)}${frame('Panels', null, `<div class="ca-set">${check('glass', 'Wallpaper through panels')}${slider('solid', 'Panels', 40, 100, 1, '%')}${slider('side', 'Sidebar width', 200, 280, 1, ' px')}${check('panels', 'Animate panels')}<button type="button" class="ca-quiet" data-do="plain">Reset appearance</button></div>`)}</div>
          <div class="ca-studio ca-where" data-studio="widgets">${frame('Where they appear', null, `<div class="ca-scroll"><table class="ca-table ca-grid"><thead><tr><th></th>${PLACES.map(p => `<th>${p === 'dashboard' ? 'Dash<span>board</span>' : p[0].toUpperCase() + p.slice(1)}</th>`).join('')}</tr></thead><tbody>${WIDGETS.map(([k, t]) => `<tr><td>${icon(k)}${t}<span data-live="${k}"></span></td>${PLACES.map(p => `<td>${p === 'dashboard' && !fresh().dashboard.includes(k) ? '' : check(p + '.' + k, '', false, t + ', ' + p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)}${frame('Island and motion', null, `<div class="ca-set">${slider('corner', 'Round corners', 0, 22, 1, ' px')}${check('hover', 'Open under pointer')}${check('notices', 'Show notices')}${check('panels', 'Animate panels')}<button type="button" class="ca-solid" data-do="try">Try the island</button><button type="button" class="ca-quiet" data-do="defaults">Default widgets</button><button type="button" class="ca-quiet" data-do="arrange">Arrange on lock screen</button></div>`)}</div></div>
        <div data-name="security">${frame('Current method', null, '<div><b class="ca-method"></b><p class="ca-how"></p></div><div class="ca-stack"><button type="button" class="ca-link" data-do="methods">Configure security</button><button type="button" class="ca-link" data-do="password">Change password</button></div>', 'ca-current')}<div class="ca-row ca-two">${frame('Automatic lock', null, `<div class="ca-set"><select aria-label="Automatic lock">${AUTO.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><p class="ca-autotext"></p>${check('shortcut', 'Lock with Ctrl + Alt + L')}${check('open', 'Open dashboard on unlock')}</div>`)}${frame('Lock history', null, '<div class="ca-scroll"><table class="ca-table"><thead><tr><th>Locked</th><th>For</th><th>By</th><th>Wrong</th></tr></thead><tbody></tbody></table></div>', 'ca-list')}</div>${frame('Available methods', null, [['[**]', 'Password', 'The password you created for C LOCK.'], ['[12]', 'Seed phrase', 'Twelve generated words. Keep them where you can reach them while the PC is locked.'], ['[6]', 'Authenticator', 'A six-digit code from your phone. Combine it with another method for two factors.']].map(([s, t, d]) => `<div><i>${s}</i><b>${t}</b><p>${d}</p></div>`).join(''), 'ca-ways')}</div>
      </div>
      <footer class="ca-foot"><span></span><button type="button" class="ca-quiet" data-do="info" aria-label="About this copy">[i]</button></footer>
    </div>
    <div class="ca-tray" hidden><div class="ca-panel"><p></p><div class="ca-traylist"></div><button type="button" class="ca-solid" data-do="restore">Open dashboard</button></div></div>
    <dialog class="ca-dialog"></dialog>`;

  class App {
    // phone line to the lock screen
    constructor(el, hooks) {
      P = window.lockParts;
      Object.assign(this, { el, hooks, charts: [], turn: 0, seconds: 0, idle: Date.now(), wrong: 0, sets: {} });
      el.classList.add('ca'); el.innerHTML = markup();
      this.$ = s => el.querySelector(s); this.$$ = s => [...el.querySelectorAll(s)];
      this.title = this.$('.ca-title'); P.heading(this.title); this.$$('.ca-big').forEach(P.heading); this.$$('canvas[data-ascii]').forEach(P.mount);
      this.stand = this.$('.ca-stand canvas').ascii.grid;
      for (const box of this.$$('.ca-chart')) { const grid = new P.Grid(box.firstChild, { rate: 1e-6 }); this.charts.push({ box, grid, kind: box.dataset.chart }); new ResizeObserver(() => this.plot(box)).observe(box); }
      this.file = this.$('input[type=file]'); this.dialog = this.$('dialog'); this.stage = this.$('.ca-stage'); this.host = this.$('.ca-host');
      new ResizeObserver(() => this.fit()).observe(el); new ResizeObserver(() => this.fitStage()).observe(this.host);
      this.listen(); this.samples(); this.fit(); this.apply(); this.go('dashboard', false);
      setInterval(() => this.tick(), 1000);
    }
    get awake() { return !document.hidden && !this.el.closest('[inert]'); }
    fit() {
      const w = this.el.clientWidth, h = this.el.clientHeight, short = h < 400, small = w < 780 || short, u = short ? clamp(h / 23, 12, 14) : small ? clamp(w / 27, 13, 17) : clamp(Math.min(w / 1200, h / 745) * 14, 11.5, 24);
      if (!w || !h) return;
      this.small = small; this.el.classList.toggle('is-small', small); this.el.classList.toggle('is-short', short); this.tight = !small && w < u * 82; this.el.classList.toggle('is-tight', this.tight); this.el.classList.toggle('is-low', !small && h < u * 51); this.el.classList.toggle('is-lower', !small && h < u * 43);
      this.el.style.fontSize = u.toFixed(2) + 'px';
      this.title.big.fit(); this.$$('.ca-big').forEach(b => b.big.fit()); this.wallpaper(); this.islandPicture();
    }

    // pages
    go(page, glide = true) {
      const old = state.page, still = P.still() || !state.panels, from = glide && !still && old !== page ? P.cells(this.title.big.grid, this.hooks.air.base) : [];
      state.page = page; this.hooks.air.finish();
      const [, title, lead, foot] = PAGES[page];
      this.title.big.set(title); this.title.classList.remove('ls-ghost'); this.$('.ca-head p').textContent = lead; this.$('.ca-foot span').textContent = foot;
      this.$$('[data-page]').forEach(b => { if (b.dataset.page === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      this.$$('.ca-pages>div').forEach(p => { const on = p.dataset.name === page; p.hidden = !on; p.classList.remove('is-new'); if (on && glide && !still) { void p.offsetWidth; p.classList.add('is-new'); } });
      const tab = this.$('[aria-current]'), side = this.$('.ca-side'); if (this.small) side.scrollTo({ left: tab.offsetLeft - (side.clientWidth - tab.offsetWidth) / 2, behavior: glide && !still ? 'smooth' : 'instant' });
      this.stand.rest = page !== 'dashboard'; this.$('.ca-pages').scrollTop = 0;
      if (page === 'appearance') this.studio(); else this.leaveStage();
      this.fill();
      if (from.length) this.hooks.air.fly(from, P.cells(this.title.big.grid, this.hooks.air.base), { el: this.title, long: 560, spread: 200, bend: .6 });
    }
    fill() {
      const set = (s, t) => { const e = typeof s === 'string' ? this.$(s) : s; if (e && e.textContent !== t) e.textContent = t; }, n = sim.now, page = state.page;
      const gb = (n.memory * 16).toFixed(1), peak = l => Math.max(...l);
      if (page === 'dashboard') {
        const mine = today(state.locks), wrong = mine.reduce((a, l) => a + l.wrong, 0), f = k => this.$(`[data-f=${k}]`);
        set(f('since'), clock(state.since)); set(f('locked'), mine.length ? spell(mine.reduce((a, l) => a + l.long, 0)) + (this.small || this.tight ? '' : ', ' + mine.length + (mine.length > 1 ? ' times' : ' time')) : 'Not yet'); set(f('wrong'), wrong ? wrong + ' today' : 'None today'); f('wrong').classList.toggle('is-red', wrong > 0);
        set(f('auto'), AUTO.find(a => a[0] === state.auto)[1].replace(/minutes?/, 'min').replace(this.small ? 'After ' : '-', '')); set(f('guarded'), state.guarded.length ? String(state.guarded.length) : 'None');
        set('.ca-locker .ca-note', this.method()); set('[data-card=today] .ca-note', fact('today').text);
        const used = state.apps.filter(a => a.today).slice(0, 4), most = Math.max(...used.map(a => a.today)), html = used.map(a => `<li>${icon('applications')}<span>${a.name}</span>${gauge(a.today / most, 10)}<b>${spell(a.today * MIN)}</b></li>`).join('');
        if (this.usedHtml !== html) this.$('.ca-used').innerHTML = this.usedHtml = html;
        for (const kind of ['cpu', 'memory', 'disk']) { const v = fact(kind), b = this.$(`[data-big-of=${kind}]`); b.big.set(kind === 'disk' ? v.big : v.text === 'Paused' ? '--' : v.text); set(b.parentElement.querySelector(':scope>span'), kind === 'disk' ? v.unit : ''); set(`.ca-meter[data-card=${kind}] .ca-note`, state.fps ? 'Paused' : kind === 'cpu' ? 'peak ' + Math.round(peak(sim.cpu) * 100) + '%' : kind === 'memory' ? gb + ' of 16.0 GB' : 'peak ' + rate(peak(sim.read)).join(' ')); }
        set('.ca-foot span', 'Up ' + spell(Date.now() - start + 138 * MIN));
      }
      if (page === 'performance') { const paused = 'FPS mode · Monitoring paused'; set('[data-note=cpu] .ca-note', state.fps ? paused : (n.cpu * 100).toFixed(1) + '% · 16 logical processors'); set('[data-note=memory] .ca-note', state.fps ? paused : gb + ' of 16.0 GB · ' + (n.memory * 100).toFixed(1) + '%'); set('[data-note=disk] .ca-note', state.fps ? paused : 'Read ' + rate(sim.read.at(-1)).join(' ') + ' · Write ' + rate(sim.write.at(-1)).join(' ')); }
      if (page === 'applications') this.running();
      if (page === 'recent') this.recent();
      if (page === 'applocks') this.guards();
      if (page === 'security') this.secure();
      if (page === 'appearance') this.$$('[data-live]').forEach(e => set(e, fact(e.dataset.live).text));
      this.charts.forEach(c => { if (c.box.closest('[data-name]').dataset.name === page) this.plot(c.box); });
      this.now(); set('.ca-status', state.fps ? 'FPS mode. Graphs are paused.' : 'Example data');
    }
    now() {
      const row = k => { const f = fact(k), name = k === 'locked' ? 'Unlocked' : k === 'today' ? 'Today' : WIDGETS.find(w => w[0] === k)[1]; return `<p><span>${name}</span>${f.level === undefined ? '' : gauge(f.level, 7)}<b>${f.text}</b></p>`; };
      const box = this.$('.ca-now'), list = state.widgets.menu; box.hidden = !list.length;
      box.querySelector('.ca-note').textContent = list.includes('clock') ? clock() : ''; box.querySelector('.ca-in').innerHTML = list.filter(k => k !== 'clock').map(row).join('');
      this.$('.ca-traylist').innerHTML = state.widgets.tray.map(row).join('');
    }
    plot(box) {
      const c = this.charts.find(c => c.box === box), w = box.clientWidth, h = box.clientHeight, cell = Math.max(5, parseFloat(getComputedStyle(box).fontSize) * .5);
      if (!c || !w || !h) return;
      const g = c.grid; g.size(Math.max(8, Math.floor(w / cell)), Math.max(3, Math.floor(h / cell / 1.875)), cell); g.clear();
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) if (y === g.rows - 1) g.put(x, y, P.code('-'), 1); else if (y % 3 === 0 && x % 6 === 0) g.put(x, y, P.code('.'), 0);
      const trace = (list, most, area) => {
        for (let x = 0; x < g.cols; x++) {
          const at = list.length - 1 - (g.cols - 1 - x) * 59 / (g.cols - 1); if (at < 0) continue;
          const i = Math.floor(at), v = list[i] + ((list[i + 1] ?? list[i]) - list[i]) * (at - i), level = clamp(v / most) * (g.rows - 1), top = g.rows - 1 - Math.ceil(level - .001), rest = level - Math.floor(level);
          if (level <= .02) { g.put(x, g.rows - 1, P.code(area ? '_' : '-'), area ? 8 : 2); continue; }
          g.put(x, top, P.code(!area ? (rest > 0 && rest < .5 ? '-' : '~') : rest <= 0 || rest > .8 ? '#' : rest > .55 ? '*' : rest > .3 ? '=' : '_'), area ? 4 : 2);
          if (area) for (let y = top + 1; y < g.rows; y++) { const deep = (y - top) / Math.max(1, g.rows - top); g.put(x, y, P.code(deep < .25 ? '#' : deep < .5 ? '%' : deep < .75 ? '+' : ':'), 8 - Math.floor(deep * 3.9)); }
        }
      };
      if (c.kind === 'disk') { const most = Math.max(400, ...sim.read, ...sim.write) * 1.08; trace(sim.read, most, true); trace(sim.write, most, false); } else trace(sim[c.kind], 1, true);
      g.paint(false);
    }

    // lists
    rows(body, list, html, key, chosen) { const now = list.map(html).join(''); if (body.kept !== now + chosen) { body.kept = now + chosen; const had = document.activeElement?.closest?.('tr')?.dataset.key; body.innerHTML = now; if (key) [...body.rows].forEach((r, i) => { r.dataset.key = list[i][key]; r.tabIndex = 0; r.setAttribute('aria-selected', String(list[i][key] === chosen)); }); if (had) [...body.rows].find(r => r.dataset.key === had)?.focus({ preventScroll: true }); } }
    running() {
      const k = state.sort, list = state.apps.filter(a => a.name.toLowerCase().includes(state.search.toLowerCase())).sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) : a[k] - b[k]) * (state.down ? -1 : 1)), page = this.$('[data-name=applications]');
      page.querySelector('.ca-note').textContent = state.fps ? 'FPS mode · Application sampling paused' : list.length + (list.length === 1 ? ' process' : ' processes');
      page.querySelectorAll('th').forEach(t => { t.firstChild.dataset.way = t.dataset.k === k ? state.down ? 'v' : '^' : ''; t.setAttribute('aria-sort', t.dataset.k === k ? state.down ? 'descending' : 'ascending' : 'none'); });
      this.rows(page.querySelector('tbody'), list, a => `<tr><td>${icon('applications')}${a.name}</td><td>${a.pid}</td><td>${a.cpu.toFixed(1)}%</td><td>${a.memory.toFixed(1)} MB</td></tr>`, 'exe', state.chosen);
      page.querySelector('[data-do=guard]').disabled = !list.some(a => a.exe === state.chosen);
    }
    recent() {
      const [a, b] = this.$('[data-name=recent]').querySelectorAll('tbody'), used = state.apps.filter(a => a.today), most = Math.max(...used.map(a => a.today)), gone = Math.floor((Date.now() - start) / MIN);
      this.$('[data-name=recent] .ca-note').textContent = fact('today').text + (this.small ? '' : ' in total today');
      this.rows(a, used, x => `<tr><td>${icon('applications')}${x.name}</td><td>${gauge(x.today / most, 10)} ${spell(x.today * MIN)}</td><td>${x.ago + gone} min ago</td></tr>`);
      this.rows(b, [['Browser', 'Started', 18], ['Music', 'Started', 47], ['Editor', 'Already running', 138], ['Notes', 'Already running', 138]], ([n, e, m]) => `<tr><td>${icon('applications')}${n}</td><td>${e}</td><td>${clock(start - m * MIN)}</td></tr>`);
    }
    guards() {
      const page = this.$('[data-name=applocks]'), list = state.guarded;
      this.rows(page.querySelector('tbody'), list, a => `<tr><td>${a.name}</td><td>C:\\Program Files\\${a.name}\\${a.exe}</td><td>${a.own ? 'Own password' : 'Global method'}</td></tr>`, 'exe', state.chosen);
      page.querySelector('.ca-none').hidden = list.length > 0; page.querySelectorAll('[data-do=edit],[data-do=remove],[data-do=run]').forEach(b => { b.disabled = !list.some(a => a.exe === state.chosen); });
      this.$('.ca-foot span').textContent = list.length ? list.length + (list.length === 1 ? ' application' : ' applications') + ' protected' : 'Choose an application and its authentication method.';
    }
    method() { return state.seed ? 'Password or seed phrase' : 'Password'; }
    secure() {
      const text = (s, t) => { this.$(s).textContent = t; };
      text('.ca-method', this.method()); text('.ca-how', state.password ? 'Your demo password opens the lock and protected settings.' : 'No password is set in this copy, so anything you type opens it.');
      this.checks(); this.$('select').value = state.auto; text('.ca-autotext', state.auto ? (state.fps ? 'Paused in FPS mode.' : 'Locks ' + AUTO.find(a => a[0] === state.auto)[1].toLowerCase() + ' without a key or the pointer.') : 'Automatic lock is off.');
      this.rows(this.$('[data-name=security] tbody'), [...state.locks].sort((a, b) => b.at - a.at), l => `<tr><td>${day(l.at)}</td><td>${l.long < MIN ? Math.max(1, Math.round(l.long / 1000)) + ' s' : spell(l.long)}</td><td>${l.by}</td><td class="is-red">${l.wrong || ''}</td></tr>`);
    }

    // the island no palm trees
    tell(text, name = 'note', alert = false) {
      if (!state.notices) return;
      const i = this.$('.ca-island'), t = this.$('.ca-tell'); clearTimeout(this.told);
      t.innerHTML = icon(name) + `<span>${esc(text)}</span>`; i.classList.add('is-telling'); i.classList.toggle('is-alert', alert);
      this.told = setTimeout(() => i.classList.remove('is-telling', 'is-alert'), 2600);
    }
    facts(roll) {
      const list = state.widgets.island, k = list[this.turn % Math.max(1, list.length)], el = this.$('.ca-fact'), title = n => n === 'locked' ? 'Unlocked' : WIDGETS.find(w => w[0] === n)[1];
      const text = k ? `${k === 'clock' ? '' : title(k) + ' '}<b>${fact(k).text}</b>` : '';
      if (el.innerHTML !== text) el.innerHTML = text;
      if (roll) { el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new'); }
      const tiles = list.map(n => { const f = fact(n); return `<div>${icon(n)}<span>${title(n)}</span><b>${f.text}</b><i style="transform:scaleX(${f.level ?? 0})"></i></div>`; }).join(''); if (this.tilesHtml !== tiles) this.$('.ca-tiles').innerHTML = this.tilesHtml = tiles;
    }
    unfold(on) { this.$('.ca-island').classList.toggle('is-open', on && state.widgets.island.length > 0); }

    // runs every second like a gym bro
    tick() {
      this.seconds++; if (!state.fps) sim.step();
      if (!state.fps && this.seconds % 3 === 0) for (const a of state.apps) { a.cpu = clamp(a.cpu + (Math.random() - .5) * (a.cpu * .5 + .2), .1, 18); a.memory = Math.max(20, a.memory + (Math.random() - .5) * 3); }
      if (this.awake && !state.away) { const s = state; if (s.auto && !s.fps && Date.now() - this.idle > s.auto * MIN) { this.lock('Idle'); return; } if (this.seconds % 5 === 0) this.turn++; this.facts(this.seconds % 5 === 0); this.fill(); }
      else if (state.away) this.now();
    }

    // make it pretty
    samples() { for (const { name, src } of window.LOCK_PICTURES || []) { const image = new Image(), entry = { name, image }; state.library.push(entry); image.onload = () => this.shelf(); image.src = src; } }
    shelf() {
      const box = this.$('.ca-shelf'), now = state.pictures[state.tab]?.image;
      box.replaceChildren(...state.library.filter(e => e.image.width).map(e => { const b = document.createElement('button'), c = document.createElement('canvas'); b.type = 'button'; b.setAttribute('aria-label', e.name); b.setAttribute('aria-pressed', String(e.image === now)); b.append(c); paint(c, { ...paper(), image: e.image }, 118, 66); b.onclick = () => this.wear(e.image); return b; }));
    }
    wear(image) { const p = state.pictures[state.tab]; if (!p) return; Object.assign(p, { image, x: .5, y: .5, zoom: 1 }); if (state.tab === 'lock' && p.show === 'picture') p.show = 'ascii'; this.saved(); this.studio(); this.pictures(); }
    async choose(file) {
      if (!file) return;
      if (!file.type.startsWith('image/') || file.size > 20 * 1048576) { this.tell('Choose a picture up to 20 MB', 'cross', true); return; }
      try { const full = await createImageBitmap(file), s = Math.min(1, 1920 / Math.max(full.width, full.height)), c = document.createElement('canvas'); c.width = Math.max(1, full.width * s); c.height = Math.max(1, full.height * s); c.getContext('2d').drawImage(full, 0, 0, c.width, c.height); state.library.unshift({ name: file.name, image: c }); this.wear(c); }
      catch { this.tell('This picture could not be read', 'cross', true); }
    }
    pictures() { this.wallpaper(); this.islandPicture(); this.hooks.changed(); }
    wallpaper() { const p = state.pictures.dashboard, c = this.$('.ca-wall'); paint(c, p, this.el.clientWidth, this.el.clientHeight); c.style.opacity = 1 - p.dim / 100; this.el.classList.toggle('has-wall', !!p.image); }
    islandPicture() { const p = state.pictures.island, i = this.$('.ca-island'), c = i.querySelector('canvas'); paint(c, p, i.clientWidth, i.clientHeight, .6); c.style.opacity = p.strength / 100 * .7; }
    saved() { const s = this.$('.ca-tabs [role=status]'); s.textContent = 'Saving'; clearTimeout(this.saving); this.saving = setTimeout(() => { s.textContent = 'Saved'; }, 420); }
    apply() {                                                                   // spread the settings everywhere
      const v = this.el.closest('.ls-view'), d = state.widgets.dashboard;
      if (v.dataset.tones !== state.theme) { v.dataset.tones = state.theme; P.dress(v); this.pictures(); }
      this.el.style.setProperty('--side', state.side); this.el.style.setProperty('--panel', state.glass ? state.solid + '%' : '100%'); this.$('.ca-island').style.borderRadius = state.corner + 'px'; this.el.classList.toggle('is-still', !state.panels);
      this.$$('[data-card]').forEach(c => { c.hidden = !d.includes(c.dataset.card); }); this.$$('[data-name=dashboard]>.ca-row').forEach(r => { r.hidden = [...r.children].every(c => c.hidden); }); this.$('[data-name=dashboard]>.ca-none').hidden = d.length > 0;
      this.$$('[role=switch]').forEach(b => b.setAttribute('aria-checked', String(state[b.dataset.do])));
      this.facts(); this.now();
    }
    // right knobs for the right tab
    studio() {
      const { tab, part } = state, kind = tab === 'theme' || tab === 'widgets' ? tab : 'picture', pic = state.pictures[tab], set = kind === 'picture' && tab === 'lock' ? part : 'picture';
      this.$$('[data-studio]').forEach(s => { s.hidden = s.dataset.studio !== kind; }); this.$('.ca-part').hidden = tab !== 'lock';
      this.$$('.ca-settings [data-set]').forEach(s => { s.hidden = s.dataset.set !== set; });
      this.$('.ca-settings h3').textContent = set === 'widgets' ? 'Widgets' : 'Picture'; this.$('.ca-preview .ca-note').textContent = 'Drag to move';
      if (pic) {
        this.$('.ca-with').hidden = !pic.image; this.$$('[data-do=place],[data-do=clear]').forEach(b => { b.disabled = !pic.image; });
        this.$('.ca-about').textContent = (tab === 'lock' ? pic.image ? 'The picture takes the place of the padlock.' : 'Without a picture, the turning padlock stands on the lock screen.' : tab === 'dashboard' ? 'A picture behind the dashboard.' : tab === 'profile' ? 'Shown above your password on the lock screen.' : 'A picture inside the island.') + ' Pictures never leave your browser.';
        const has = { letter: pic.show !== 'picture', dim: tab === 'lock' || tab === 'dashboard', strength: tab === 'island' }; for (const k in has) this.$(`[data-slide=${k}]`).parentElement.hidden = !has[k];
      }
      const values = { tab, part, look: state.lock.look, show: pic?.show }; this.$$('[data-choice]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === values[g.dataset.choice]))));
      this.$$('[data-slide]').forEach(i => { const k = i.dataset.slide, v = k === 'size' || k === 'back' ? state.lock[k] : k in state ? state[k] : pic?.[k]; if (v !== undefined) { i.value = v; this.slid(i); } });
      this.checks(); this.$('[data-slide=solid]').parentElement.hidden = !state.glass;
      this.$$('[data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === state.theme)));
      this.shelf(); if (kind === 'picture') this.scene(); else this.leaveStage();
    }
    checks() { this.$$('[data-check]').forEach(i => { const [a, b] = i.dataset.check.split('.'); i.checked = b ? state.widgets[a].includes(b) : state[a]; }); }
    slid(i) { const v = +i.value; i.style.setProperty('--part', (v - i.min) / (i.max - i.min)); i.parentElement.querySelector('output').textContent = (i.dataset.unit === '×' ? v.toFixed(+i.step < .1 ? 2 : 1) : Math.round(v)) + i.dataset.unit; }

    // baby lock screen
    leaveStage() { if (this.mini) { this.mini.padlock.ascii.grid.rest = true; } }
    scene() {
      const tab = state.tab, first = !this.sets[tab], set = this.sets[tab] ||= document.createElement('div');
      if (this.stage.firstChild !== set) { this.stage.replaceChildren(set); this.stage.dataset.tab = tab; }
      if (first) {
        set.innerHTML = tab === 'lock' ? `<div class="ca-mini"><canvas class="ls-wall" hidden></canvas><div class="ca-says"><b class="ca-time" data-free>${clock()}</b><p>${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p><canvas class="ls-face" hidden></canvas><strong>Enter your password</strong><i></i><u>Unlock</u></div><div class="ca-room"><div class="lw-room"><canvas data-ascii="lock"></canvas></div></div></div>`
          : tab === 'dashboard' ? `<canvas class="ls-wall" hidden></canvas><div class="ca-dummy"><i></i><i></i><i></i><i></i><i></i><i></i></div>` : tab === 'profile' ? `<div class="ca-card"><p>${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p><div class="ca-hole"><canvas hidden></canvas></div><strong>Enter your password</strong></div>` : `<div class="ca-card"><div class="ca-hole ca-long"><canvas hidden></canvas><span><i>&gt;</i> <b>C LOCK</b> / guest</span><b>${clock()}</b></div></div>`;
        set.insertAdjacentHTML('beforeend', '<p class="ca-drop">' + (matchMedia('(pointer:coarse)').matches ? 'Tap to choose a picture' : 'Drop a picture here, or click to choose one') + '</p>');
        if (tab === 'lock') { P.heading(this.$('.ca-time')); P.mount(this.$('.ca-room canvas')); this.mini = new P.Board(this.$('.ca-room'), null, { source: k => k === 'locked' ? { text: '3 min', big: '3', unit: 'min' } : fact(k) }); this.mini.show(true); this.mini.moved = () => { state.lock.at = this.mini.at; state.lock.custom = true; this.saved(); }; this.mini.ended = () => this.hooks.changed(); }
      }
      this.fitStage(); this.refresh();
    }
    // refresh the baby
    refresh(glide = false) {
      const tab = state.tab, pic = state.pictures[tab]; if (!pic) return;
      const hole = this.stage.querySelector(tab === 'profile' || tab === 'island' ? '.ca-hole' : tab === 'dashboard' ? '.ls-wall' : '.ca-mini'), k = tab === 'dashboard' ? this.stage : hole, w = k.clientWidth, h = k.clientHeight, c = tab === 'lock' || tab === 'dashboard' ? this.stage.querySelector('.ls-wall') : hole.querySelector('canvas'), real = tab === 'lock' ? this.hooks.size().w : this.el.clientWidth;
      paint(c, pic, w, h, tab === 'lock' || tab === 'dashboard' ? w / real : 1); c.style.opacity = tab === 'island' ? pic.strength / 100 * .7 : tab === 'profile' ? 1 : 1 - pic.dim / 100;
      this.stage.querySelector('.ca-drop').hidden = !!pic.image || (tab === 'lock' && state.part === 'widgets');
      if (tab === 'lock') { const m = this.mini, face = this.$('.ca-says .ls-face'); this.$('.ca-mini').classList.toggle('has-wall', !!pic.image); m.padlock.ascii.grid.rest = !!pic.image; m.dress(state.widgets.lock, state.lock); m.turn(state.lock.look, state.lock.at, glide); m.el.classList.toggle('is-picked', state.part === 'widgets'); m.el.inert = state.part !== 'widgets'; paint(face, state.pictures.profile, 90, 90); }
    }
    fitStage() {
      const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
      const real = this.hooks.size(), a = state.tab === 'lock' ? clamp(real.w / real.h, .5, 2.2) : state.tab === 'dashboard' ? clamp(this.el.clientWidth / this.el.clientHeight, .5, 2.2) : 16 / 9, s = this.stage, W = Math.min(w, h * a);
      s.style.width = W + 'px'; s.style.height = W / a + 'px';
      const mini = this.stage.querySelector('.ca-mini'); if (mini) { const wide = a < 1 ? 460 : 1180; mini.classList.toggle('is-tall', a < 1); mini.style.width = wide + 'px'; mini.style.height = wide / a + 'px'; mini.style.transform = `scale(${W / wide})`; }
      this.refresh();
    }

    // popups the polite kind
    ask(html, done) {
      const d = this.dialog; d.innerHTML = `<form method="dialog">${html}</form>`; d.showModal();
      d.querySelector('form').onsubmit = e => { e.preventDefault(); const problem = done?.(Object.fromEntries([...d.querySelectorAll('[name]')].map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value]))); if (typeof problem === 'string') d.querySelector('.ca-problem').textContent = problem; else d.close(); };
      d.querySelector('[data-no]')?.addEventListener('click', () => d.close());
    }
    field(name, label, extra = '') { return `<label>${label}<input name="${name}" type="text" class="ca-secret" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" ${extra}></label>`; }
    // password please
    confirm(title, text, then, own) {
      const key = own ?? state.password;
      this.ask(`<h3>${title}</h3><p>${text}</p>${key ? this.field('word', own ? 'Password of this application' : 'Password') : ''}<p class="ca-problem" role="alert"></p><button class="ca-solid" type="submit">Confirm</button><button class="ca-quiet" type="button" data-no>Cancel</button>`, v => { if (key && v.word !== key) return 'Wrong password. Try again.'; then(); });
    }
    guardForm(app) {
      const free = state.apps.filter(a => app ? a.exe === app.exe : !state.guarded.some(g => g.exe === a.exe));
      if (!free.length) { this.tell('Every application is protected', 'locked'); return; }
      this.ask(`<h3>Application lock</h3><p>C LOCK asks for a credential before the application opens.</p><label>Application<select name="exe"${app ? ' disabled' : ''}>${free.map(a => `<option value="${a.exe}"${a.exe === state.chosen ? ' selected' : ''}>${a.name}</option>`).join('')}</select></label><label>Authentication<select name="way"><option value="global">Global security method</option><option value="own"${app?.own ? ' selected' : ''}>Own password</option></select></label>${this.field('word', 'Password for this application')}<p class="ca-small">Used only with "Own password", and only until you leave this page. Do not use a real one.</p><p class="ca-problem" role="alert"></p><button class="ca-solid" type="submit">Save application lock</button><button class="ca-quiet" type="button" data-no>Cancel</button>`, v => {
        if (v.way === 'own' && !v.word) return 'Type a password for this application.';
        const a = app || free.find(a => a.exe === v.exe), entry = { name: a.name, exe: a.exe, own: v.way === 'own' ? v.word : undefined }, i = state.guarded.findIndex(g => g.exe === a.exe);
        if (i < 0) state.guarded.push(entry); else state.guarded[i] = entry;
        state.chosen = a.exe; this.tell(a.name + ' is locked', 'locked'); this.go('applocks', state.page !== 'applocks');
      });
    }

    // what every button does
    act(name) {
      const pic = state.pictures[state.tab], app = state.guarded.find(a => a.exe === state.chosen);
      ({
        lock: () => this.lock('You'), minimize: () => this.leave('tray'), restore: () => this.back(),
        fps: () => { state.fps = !state.fps; this.apply(); this.fill(); this.tell(state.fps ? 'FPS mode is on' : 'FPS mode is off', 'bolt'); this.hooks.changed(); },
        startup: () => { state.startup = !state.startup; this.apply(); this.tell(state.startup ? 'Starts with Windows' : 'Does not start with Windows', 'start'); },
        windows: () => this.tell('Only the installed app can do this', 'screen'),
        password: () => this.ask(`<h3>Change password</h3><p>Try the lock with a word of your own. It stays in this page until you leave; do not use a real password.</p>${state.password ? this.field('old', 'Current password') : ''}${this.field('word', 'New password')}${this.field('again', 'Confirm new password')}<p class="ca-problem" role="alert"></p><button class="ca-solid" type="submit">Save password</button>${state.password ? '<button class="ca-quiet" type="submit" name="none">Remove password</button>' : ''}<button class="ca-quiet" type="button" data-no>Cancel</button>`, v => { const off = document.activeElement?.name === 'none'; if (state.password && v.old !== state.password) return 'The current password is wrong.'; if (off) { state.password = ''; this.tell('Password removed', 'key'); } else { if (v.word.length < 4) return 'Use at least 4 characters.'; if (v.word !== v.again) return 'The passwords do not match.'; state.password = v.word; this.tell('Password changed', 'key'); } this.hooks.changed(); this.fill(); }),
        methods: () => { let words = state.seed || Array.from({ length: 12 }, () => WORDS[Math.floor(Math.random() * WORDS.length)]).join(' '); this.ask(`<h3>Security settings</h3><p>Choose the credentials that open the lock. Any enabled method can unlock.</p><label class="ca-check"><input type="checkbox" checked disabled><i></i><span>Password</span></label><label class="ca-check"><input type="checkbox" name="seed"${state.seed ? ' checked' : ''}><i></i><span>Seed phrase</span></label><ol class="ca-words">${words.split(' ').map(w => `<li>${w}</li>`).join('')}</ol><label class="ca-check"><input type="checkbox" disabled><i></i><span>Authenticator (needs the installed app)</span></label><p class="ca-problem" role="alert"></p><button class="ca-solid" type="submit">Save security settings</button><button class="ca-quiet" type="button" data-no>Cancel</button>`, v => { state.seed = v.seed ? words : ''; this.tell('Security settings saved', 'security'); this.hooks.changed(); this.fill(); }); },
        exit: () => this.confirm('Exit C LOCK', 'The PC stays unlocked and nothing is watched until you open C LOCK again.', () => this.leave('closed')),
        uninstall: () => this.confirm('Uninstall C LOCK', 'The real app would now remove itself from Windows. This copy only closes.', () => this.leave('removed')),
        history: () => { this.$('.ca-gone').hidden = true; this.go('security'); }, dismiss: () => { this.$('.ca-gone').hidden = true; },
        refresh: () => { for (const a of state.apps) a.cpu = clamp(a.cpu * (.5 + Math.random()), .1, 18); this.running(); this.tell('Applications refreshed', 'applications'); },
        guard: () => this.guardForm(state.guarded.find(a => a.exe === state.chosen)), add: () => { state.chosen = null; this.guardForm(); }, edit: () => app && this.guardForm(app),
        remove: () => app && this.confirm('Remove application lock', app.name + ' will open without a credential.', () => { state.guarded = state.guarded.filter(a => a !== app); state.chosen = null; this.guards(); this.tell(app.name + ' is not locked any more', 'unlock'); }),
        run: () => app && this.confirm(app.name + ' is locked', 'Enter the password to open it.', () => this.tell(app.name + ' opened', 'unlock'), app.own),
        choose: () => this.file.click(), place: () => { Object.assign(pic, { x: .5, y: .5, zoom: 1 }); this.saved(); this.studio(); this.pictures(); }, clear: () => { pic.image = null; this.saved(); this.studio(); this.pictures(); },
        center: () => { Object.assign(state.lock, { look: 'tiles', at: { x: .5, y: 1 }, size: 1, back: 80, custom: true }); state.widgets.lock = fresh().lock; this.saved(); this.studio(); this.hooks.changed(); },
        plain: () => { Object.assign(state, { theme: 'ghoul', glass: true, solid: 75, side: 224, panels: true }); this.apply(); this.saved(); this.studio(); },
        defaults: () => { state.widgets = fresh(); Object.assign(state, { corner: 0, hover: true, notices: true }); this.apply(); this.saved(); this.studio(); this.hooks.changed(); },
        arrange: () => { state.tab = 'lock'; state.part = 'widgets'; this.studio(); },
        try: () => { this.unfold(true); clearTimeout(this.trying); this.trying = setTimeout(() => { this.unfold(false); this.tell('This is a notice'); }, 2200); },
        info: () => this.ask('<h3>About this copy</h3><p>C LOCK is a Windows app. This is its dashboard, rebuilt for the browser so that you can try it.</p><p>It measures nothing and sends nothing: the numbers are examples, and what you change is forgotten when you leave the page.</p><button class="ca-solid" type="submit">Close</button>'),
      })[name]?.();
    }
    lock(by) { if (this.dialog.open) this.dialog.close(); this.unfold(false); this.hooks.lock(by); }
    leave(how) {
      state.away = how; const t = this.$('.ca-tray'); t.hidden = false; this.el.classList.add('is-away'); this.$('.ca-main').inert = this.$('.ca-side').inert = true;
      t.querySelector('p').textContent = how === 'tray' ? 'C LOCK is in the tray.' : how === 'closed' ? 'C LOCK is closed.' : 'C LOCK is gone from this page.'; t.querySelector('.ca-traylist').hidden = how !== 'tray'; t.querySelector('button').textContent = how === 'removed' ? 'Bring it back' : 'Open dashboard'; this.now(); if (this.awake) t.querySelector('button').focus({ preventScroll: true });
    }
    back() { state.away = null; this.$('.ca-tray').hidden = true; this.el.classList.remove('is-away'); this.$('.ca-main').inert = this.$('.ca-side').inert = false; this.go(state.page, true); }
    // you opened it so here is the gossip
    opened(session) {
      this.idle = Date.now();
      if (session) { state.locks.push(session); state.since = Date.now(); if (session.wrong) { this.$('.ca-gone span').textContent = session.wrong + (session.wrong === 1 ? ' wrong attempt' : ' wrong attempts') + (this.small ? '' : ' while the PC was locked.'); this.$('.ca-gone').hidden = false; } }
      if (!state.open && session) this.leave('tray'); else if (state.away) this.back();
      this.fill(); this.facts();
    }

    listen() {
      const { el } = this;
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        const d = b.dataset;
        if (d.page) this.go(d.page); else if (d.do) this.act(d.do); else if (d.theme) { state.theme = d.theme; this.apply(); this.saved(); this.studio(); }
        else if (b.closest('th[data-k]')) { const k = b.parentElement.dataset.k; if (state.sort === k) state.down = !state.down; else Object.assign(state, { sort: k, down: k !== 'name' }); this.running(); }
        else if (b.closest('[data-choice]')) { const c = b.closest('[data-choice]').dataset.choice; if (c === 'tab') { state.tab = d.v; this.studio(); if (!P.still() && state.panels) { const s = this.$('.ca-studio:not([hidden])'); s.classList.remove('is-new'); void s.offsetWidth; s.classList.add('is-new'); } } else if (c === 'part') { state.part = d.v; this.studio(); } else if (c === 'look') { Object.assign(state.lock, { look: d.v, custom: true }); this.saved(); this.studio(); this.refresh(true); this.hooks.changed(); } else if (c === 'show') { state.pictures[state.tab].show = d.v; this.saved(); this.studio(); this.pictures(); } }
      });
      el.addEventListener('input', e => {
        const i = e.target, d = i.dataset, pic = state.pictures[state.tab];
        if (i.type === 'search') { state.search = i.value; this.running(); }
        else if (i === this.$('select') && !i.closest('dialog')) { state.auto = +i.value; this.idle = Date.now(); this.secure(); this.tell(state.auto ? 'Locks ' + AUTO.find(a => a[0] === state.auto)[1].toLowerCase() : 'Automatic lock is off', 'clock'); }
        else if (d.slide) { const k = d.slide, v = +i.value; if (k === 'size' || k === 'back') { state.lock[k] = v; state.lock.custom = true; } else if (k in state) state[k] = v; else pic[k] = v; this.slid(i); this.saved(); if (k in state) this.apply(); else { cancelAnimationFrame(this.soon); this.soon = requestAnimationFrame(() => { this.refresh(); clearTimeout(this.later); this.later = setTimeout(() => this.pictures(), 160); }); } }
        else if (d.check) { const [a, b] = d.check.split('.'); if (b) { const list = state.widgets[a], order = WIDGETS.map(w => w[0]); state.widgets[a] = i.checked ? order.filter(k => list.includes(k) || k === b) : list.filter(k => k !== b); if (a === 'lock') state.lock.custom = true; } else state[a] = i.checked; this.apply(); this.saved(); this.studio(); this.hooks.changed(); if (a === 'shortcut' || a === 'open') this.secure(); }
      });
      this.file.addEventListener('change', () => { this.choose(this.file.files[0]); this.file.value = ''; });
      el.addEventListener('click', e => { const r = e.target.closest('tr[data-key]'); if (r) { state.chosen = r.dataset.key; this.fill(); } });
      el.addEventListener('keydown', e => { const r = e.target.closest?.('tr[data-key]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state.chosen = r.dataset.key; this.fill(); } });
      const isle = this.$('.ca-island'); isle.addEventListener('pointerenter', e => { if (state.hover && e.pointerType === 'mouse') this.over = setTimeout(() => this.unfold(true), 160); }); isle.addEventListener('pointerleave', () => { clearTimeout(this.over); this.unfold(false); });
      isle.addEventListener('click', () => this.unfold(!isle.classList.contains('is-open'))); isle.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.unfold(!isle.classList.contains('is-open')); } if (e.key === 'Escape') this.unfold(false); }); isle.addEventListener('blur', () => this.unfold(false));
      // throw a picture here
      const s = this.stage; let hold = null;
      s.addEventListener('dragover', e => { e.preventDefault(); s.classList.add('is-over'); }); s.addEventListener('dragleave', () => s.classList.remove('is-over')); s.addEventListener('drop', e => { e.preventDefault(); s.classList.remove('is-over'); this.choose(e.dataTransfer.files[0]); });
      s.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.lw')) return; const p = state.pictures[state.tab]; if (state.tab === 'lock' && state.part === 'widgets') return; hold = { x: e.clientX, y: e.clientY, px: p.x, py: p.y, far: 0 }; s.setPointerCapture(e.pointerId); });
      s.addEventListener('pointermove', e => {
        if (!hold) return; const p = state.pictures[state.tab], dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.far = Math.max(hold.far, Math.hypot(dx, dy)); if (!p.image) return;
        const box = (s.querySelector('.ca-hole') || s).getBoundingClientRect(), k = Math.max(box.width / p.image.width, box.height / p.image.height) * p.zoom, fx = box.width - p.image.width * k, fy = box.height - p.image.height * k;
        p.x = Math.abs(fx) < 1 ? .5 : clamp(hold.px + dx / fx); p.y = Math.abs(fy) < 1 ? .5 : clamp(hold.py + dy / fy); cancelAnimationFrame(this.soon); this.soon = requestAnimationFrame(() => this.refresh());
      });
      s.addEventListener('pointerup', () => { if (!hold) return; const h = hold; hold = null; if (h.far < 5) { if (!state.pictures[state.tab].image) this.file.click(); } else { this.saved(); this.pictures(); } }); s.addEventListener('pointercancel', () => { hold = null; });
      for (const type of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'wheel']) addEventListener(type, () => { this.idle = Date.now(); }, { passive: true });
      addEventListener('keydown', e => { if (state.shortcut && e.ctrlKey && e.altKey && e.code === 'KeyL' && this.awake) { e.preventDefault(); this.lock('Shortcut'); } });
    }
  }

  window.CLock = { state, sim, fact, paint, create: (el, hooks) => new App(el, hooks) };
})();
