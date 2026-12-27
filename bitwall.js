// a wall that gets bullied all day
(() => {
  'use strict';
  const canvas = document.querySelector('canvas[data-wall]'), kit = window.kaguneAscii;
  if (!canvas) return;
  const box = canvas.parentElement, { SUB_X, SUB_Y, GLYPHS, HEAD } = kit || {}, NODES = 26, HITS = 3;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), still = () => reduced.matches || window.portfolioMotionPaused;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const BRICK = { w: 1, h: .47, d: .30, gap: .08, slit: .115, bevel: .06 }, FAR = 11;

  // the wall

  // each brick brings its own cement
  const WALL_V = HEAD ? HEAD + `
layout(location=0)in vec3 aSide;layout(location=1)in vec3 aIn;layout(location=2)in vec3 aNormal;
layout(location=3)in vec3 aAt;layout(location=4)in vec3 aHalf;layout(location=5)in float aSeed;
uniform vec2 uSpan,uMiddle;uniform float uScale;uniform vec4 uTurn;uniform vec3 uHit[${HITS}];
out vec3 vNormal,vWall;out float vSeed;
float push(vec2 p){
  float z=0.;
  for(int i=0;i<${HITS};i++){
    float t=uHit[i].z,r=distance(p*vec2(1.,1.25),uHit[i].xy*vec2(1.,1.25));if(t<0.||t>4.)continue;
    z-=.42*exp(-r*r*1.5)*smoothstep(0.,.045,t)*exp(-3.*t)*cos(9.5*t);
    z+=.13*sin(6.5*r-15.*t)*exp(-1.7*t)*exp(-.35*r)*smoothstep(-.4,.2,t*5.5-r)*smoothstep(0.,.1,t);
  }
  return z;
}
void main(){
  vec3 p=aSide*(aHalf-aIn*${BRICK.bevel}),n=aNormal;
  // bricks lean on their weaker friends
  float e=.12,z=push(aAt.xy);vec2 lean=vec2(push(aAt.xy+vec2(e,0.))-push(aAt.xy-vec2(e,0.)),push(aAt.xy+vec2(0.,e))-push(aAt.xy-vec2(0.,e)))/(2.*e)*.8;
  p.z+=dot(p.xy,lean);n=normalize(n-vec3(lean,0.)*n.z);
  p+=aAt;p.z+=z;vWall=p;vSeed=aSeed;
  vec3 q=vec3(p.x*uTurn.x+p.z*uTurn.y,p.y,p.z*uTurn.x-p.x*uTurn.y),m=vec3(n.x*uTurn.x+n.z*uTurn.y,n.y,n.z*uTurn.x-n.x*uTurn.y);
  q=vec3(q.x,q.y*uTurn.z-q.z*uTurn.w,q.y*uTurn.w+q.z*uTurn.z);vNormal=vec3(m.x,m.y*uTurn.z-m.z*uTurn.w,m.y*uTurn.w+m.z*uTurn.z);
  float w=1.-q.z/${FAR}.;
  gl_Position=vec4(2./uSpan*(vec2(q.x,-q.y)*uScale+(uMiddle-uSpan*.5)*w),2.333*w-2.,w);
}` : '';
  const WALL_F = HEAD ? HEAD + `
in vec3 vNormal,vWall;in float vSeed;
uniform vec3 uHit[${HITS}],uTip;uniform vec2 uSize;
out vec4 o;
const vec3 RED=vec3(.784,.063,.180),BONE=vec3(.914,.886,.839);
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  float heat=0.;
  for(int i=0;i<${HITS};i++){
    float t=uHit[i].z,r=distance(vWall.xy,uHit[i].xy);if(t<0.||t>4.)continue;
    heat+=exp(-1.5*t)*exp(-r*r*1.5)+.8*exp(-pow(r-t*4.6,2.)*7.)*exp(-1.9*t)*smoothstep(0.,.05,t);
  }
  vec3 away=vWall-uTip;float glow=1./(1.+4.5*dot(away,away));
  if(vSeed<0.){o=vec4(BONE*.012+RED*(1.5*min(heat,1.2)+.30*glow),1.);return;}
  vec3 n=normalize(vNormal);float lit=max(0.,dot(n,normalize(vec3(.30,.72,.70))));
  vec2 p=vWall.xy*7.+vSeed*31.;
  float worn=.90+.16*noise(p*.8),own=.66+.40*fract(vSeed*7.31),fall=clamp(1.+.22*vWall.x/uSize.x+.42*vWall.y/uSize.y,.5,1.3);
  worn*=1.-.45*smoothstep(.78,.86,noise(p*.9+9.));                                    // tiny holes
  vec3 c=BONE*own*worn*fall*(.03+1.22*pow(lit,1.35));
  c=mix(c,RED*(.45+1.1*lit)*worn,clamp(heat*1.15,0.,.92));
  c+=RED*glow*(.35+.65*lit)*.9;
  o=vec4(c,1.);
}` : '';

  function cutBox() {                                // math for the brick sides
    const v = [], corner = (s, n, inset) => v.push(...s, ...inset, ...n);
    const quad = (a, b, c, d, n) => { for (const [s, i] of [a, b, c, c, b, d]) corner(s, n, i); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, at = (x, y) => { const p = [0, 0, 0], i = [1, 1, 1]; p[a] = s; i[a] = 0; p[b] = x; p[c] = y; return [p, i]; }, n = [0, 0, 0];
      n[a] = s;
      quad(at(-1, -1), at(1, -1), at(-1, 1), at(1, 1), n);
      for (const r of [-1, 1]) {                     // sliced corners
        const m = [0, 0, 0], e = (z, on) => { const p = [0, 0, 0], i = [1, 1, 1]; p[a] = s; p[b] = r; p[c] = z; i[on] = 0; return [p, i]; };
        m[a] = s * Math.SQRT1_2; m[b] = r * Math.SQRT1_2;
        quad(e(-1, a), e(1, a), e(-1, b), e(1, b), m);
      }
    }
    for (let k = 0; k < 8; k++) { const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1], n = s.map(x => x / Math.sqrt(3)); for (const i of [0, 1, 2]) corner(s, n, [1, 1, 1].map((_, j) => j === i ? 0 : 1)); }
    return new Float32Array(v);
  }
  // brick laying simulator 2026
  function lay(across, courses) {
    const list = [], { w, h, d, gap, slit } = BRICK, seed = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return .01 + .98 * (s - Math.floor(s)); };
    for (let y = 0; y < courses; y++) {
      const odd = y % 2, n = across - odd, from = -across / 2 + odd / 2 + .5;
      for (let i = 0; i < n; i++) {
        if (y === courses - 1 && (i === 0 || i >= n - 2) || y === courses - 2 && i === n - 1) continue;
        list.push({ x: (from + i) * w, y: (y + .5 - courses / 2) * h, seed: seed(i, y) });
      }
    }
    const data = [];
    for (const b of list) data.push(b.x, b.y, 0, w / 2 - slit / 2, h / 2 - gap / 2, d, b.seed, b.x, b.y, -.075, w / 2, h / 2, d - .02, -1);
    return { list, data: new Float32Array(data), across, courses, wide: across * w, high: courses * h };
  }

  // paint job

  let gl, dead = false, programs, textures, buffers, quad, solid, wallCount = 0, wallData, boxes = 0, bodies, bodyData, full = 1;
  let cols = 0, rows = 0, cellW = 0, cellH = 0, ratio = 1, W = 0, H = 0, wall = null, scale = 1, middle = [0, 0], base = 20;
  let seen = false, clock = 0, last = 0, turn = [1, 0, 1, 0];
  const mesh = new Float32Array(5 * 16000), pointer = { x: -1e4, y: -1e4, at: -1e9 };
  let count = 0, mask = false;
  const put = (x, y, s, v, kind) => { if (count * 5 + 5 <= mesh.length) mesh.set([x, y, s, v, mask ? 3 : kind], count++ * 5); };

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
    if (!gl) throw new Error('no WebGL');
    programs = { wall: kit.build(gl, WALL_F, WALL_V), body: kit.build(gl, kit.BODY_F, kit.BODY_V), cells: kit.build(gl, kit.CELLS), draw: kit.build(gl, kit.DRAW) };
    const array = (list, stride, data) => {
      const v = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (const [i, n, from] of list) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from * 4); }
      return [v, b];
    };
    [quad] = array([[0, 2, 0]], 2, new Float32Array([-1, -1, 3, -1, -1, 3]));
    [bodies, bodyData] = array([[0, 2, 0], [1, 3, 2]], 5);
    const shape = cutBox();
    boxes = shape.length / 9;
    [solid] = array([[0, 3, 0], [1, 3, 3], [2, 3, 6]], 9, shape);
    wallData = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wallData);
    for (const [i, n, from] of [[3, 3, 0], [4, 3, 3], [5, 1, 6]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from * 4); gl.vertexAttribDivisor(i, 1); }
    textures = { scene: kit.texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), ink: kit.texture(gl, gl.NEAREST), atlas: kit.texture(gl, gl.NEAREST), features: kit.texture(gl, gl.NEAREST) };
    cellW = cols = 0;
  }

  function resize() {
    const wide = box.clientWidth, tall = Math.min(box.clientHeight, wide * (wide < 560 ? .98 : .80));
    if (dead || !wide || tall < 40) return;
    ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(5, Math.round((wide < 480 ? 4.5 : 6) * ratio)), h = Math.round(w * 1.875), across = Math.ceil(wide * ratio / w), down = Math.floor(tall * ratio / h);
    if (across === cols && down === rows && w === cellW) return;
    if (w !== cellW) {
      const letters = kit.glyphTable(cellW = w, cellH = h);
      full = letters.full;
      gl.bindTexture(gl.TEXTURE_2D, textures.atlas);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters.sheet);
      gl.bindTexture(gl.TEXTURE_2D, textures.features);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 8, GLYPHS, 0, gl.RGBA, gl.FLOAT, letters.table);
    }
    cols = across; rows = down;
    canvas.width = cols * w; canvas.height = rows * h;
    W = cols * w / ratio; H = rows * h / ratio;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const sx = cols * SUB_X, sy = rows * SUB_Y;
    for (const [t, x, y] of [[textures.scene, sx, sy], [textures.ink, cols, rows]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    if (buffers) { buffers.frames.forEach(b => gl.deleteFramebuffer(b)); buffers.stores.forEach(b => gl.deleteRenderbuffer(b)); }
    const smoothed = gl.createFramebuffer(), stores = [gl.createRenderbuffer(), gl.createRenderbuffer()];
    gl.bindFramebuffer(gl.FRAMEBUFFER, smoothed);
    [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([kind, at], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, stores[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, kind, sx, sy); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, stores[i]); });
    buffers = { frames: [smoothed, kit.target(gl, textures.scene), kit.target(gl, textures.ink)], stores };
    // wall moves over so the kagune has space
    const small = wide < 560, next = small ? lay(3, 7) : lay(4, 8);
    if (wall?.across !== next.across) { wall = next; wallCount = wall.data.length / 7; gl.bindBuffer(gl.ARRAY_BUFFER, wallData); gl.bufferData(gl.ARRAY_BUFFER, wall.data, gl.STATIC_DRAW); }
    scale = 1; middle = [0, 0];                      // measure first cry later
    const ends = [];
    for (const t of [4.76, 14.28]) { look(t); for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) ends.push(project(x * wall.wide / 2, y * wall.high / 2, z * BRICK.d)); }
    const [left, top] = [0, 1].map(i => Math.min(...ends.map(p => p[i]))), [right, bottom] = [0, 1].map(i => Math.max(...ends.map(p => p[i])));
    scale = Math.min(H * .92 / (bottom - top), W * .60 / (right - left));
    middle = [W * (small ? .05 : .04) - left * scale, H * .5 - (top + bottom) / 2 * scale];
    base = clamp(H * .050, 14, 32);
    kagune.nodes = null;
    settle();
    render();
  }

  // wall land to screen land
  function look(t) { const a = .64 + .07 * Math.sin(t * .33), b = .17 + .025 * Math.sin(t * .27 + 1); turn = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; }
  function project(x, y, z) {
    const [c, s, d, e] = turn, a = x * c + z * s, b = z * c - x * s, w = 1 - (y * e + b * d) / FAR;
    return [middle[0] + a * scale / w, middle[1] - (y * d - b * e) * scale / w];
  }

  function use({ program, at }, bindings) {
    gl.useProgram(program);
    Object.entries(bindings).forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at[name], i); });
    return at;
  }
  function render() {
    if (dead || !cols) return;
    const sx = cols * SUB_X, sy = rows * SUB_Y, [smoothed, scene, ink] = buffers.frames;
    gl.bindFramebuffer(gl.FRAMEBUFFER, smoothed);
    gl.viewport(0, 0, sx, sy);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let u = use(programs.wall, {});
    gl.uniform2f(u.uSpan, W, H); gl.uniform2f(u.uMiddle, ...middle); gl.uniform1f(u.uScale, scale); gl.uniform4f(u.uTurn, ...turn);
    gl.uniform3fv(u['uHit[0]'], hits.flatMap(h => [h.x, h.y, clock - h.at]));
    gl.uniform3f(u.uTip, ...kagune.near); gl.uniform2f(u.uSize, wall.wide, wall.high);
    gl.bindVertexArray(solid);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, boxes, wallCount);
    gl.disable(gl.DEPTH_TEST);
    pieces();
    gl.bindVertexArray(bodies);
    gl.bindBuffer(gl.ARRAY_BUFFER, bodyData);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, count * 5), gl.DYNAMIC_DRAW);
    gl.uniform2f(use(programs.body, {}).uSpan, W, H);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smoothed);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene);
    gl.blitFramebuffer(0, 0, sx, sy, 0, 0, sx, sy, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(quad);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    u = use(programs.cells, { uScene: textures.scene, uFeatures: textures.features });
    gl.bindFramebuffer(gl.FRAMEBUFFER, ink);
    gl.viewport(0, 0, cols, rows);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform1f(u.uFull, full);
    const spot = over();
    gl.uniform4f(u.uTouch, spot ? spot[0] / W * cols : 0, spot ? spot[1] / H * rows : 0, spot && !still() ? 46 / (cellW / ratio) : 0, Math.floor(clock * 16));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = use(programs.draw, { uScene: textures.scene, uInk: textures.ink, uAtlas: textures.atlas });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform2i(u.uCell, cellW, cellH);
    gl.uniform1i(u.uTall, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // the bully

  const hits = Array.from({ length: HITS }, () => ({ x: 0, y: 0, at: -99 })), chips = [];
  const kagune = { nodes: null, near: [0, 0, 9], phase: 'wait', since: 0, long: 1.1, aim: { x: .6, y: .2 }, blunt: 0, from: null, flat: [-1, 0] };
  let struck = 0;

  const over = () => { if (performance.now() - pointer.at > 2500) return null; const b = canvas.getBoundingClientRect(), x = pointer.x - b.left, y = pointer.y - b.top; return x > -50 && y > -50 && x < W + 50 && y < H + 50 ? [x, y] : null; };
  const idle = t => [W * (.715 + .020 * Math.sin(t * .9)), H * (.34 + .040 * Math.sin(t * 1.25 + 1))];
  const face = BRICK.d;

  function choose() {                                // hits the brick you are looking at
    const spot = over(), at = b => project(b.x, b.y, face);
    if (spot) { const best = wall.list.map(b => [Math.hypot(at(b)[0] - spot[0], (at(b)[1] - spot[1]) * 1.6), b]).sort((a, b) => a[0] - b[0])[0]; if (best[0] < scale * .8) return best[1]; }
    const fit = wall.list.filter(b => Math.abs(b.y) < wall.high * .36 && b.x > -wall.wide * .22 && b.x < wall.wide * .44 && Math.hypot(b.x - kagune.aim.x, b.y - kagune.aim.y) > .9);
    return fit[Math.floor(Math.random() * fit.length)] || wall.list[0];
  }

  // wait aim stab regret repeat
  function step(dt) {
    const k = kagune, phase = (name, long) => Object.assign(k, { phase: name, since: 0, long, from: k.tip.slice() });
    k.since += dt;
    const u = clamp(k.since / k.long), rest = idle(clock), hit = project(k.aim.x, k.aim.y, face - .16 * Math.exp(-3 * k.since) * (k.phase === 'lean')), to = [rest[0] - hit[0], rest[1] - hit[1]], l = Math.hypot(...to) || 1, away = [to[0] / l, to[1] / l];
    k.tip ||= rest.slice();
    if (k.phase === 'wait') {
      const e = smooth(u * 1.6); k.tip = [0, 1].map(i => lerp((k.from || rest)[i], rest[i], e));
      if (u >= 1 && !document.querySelector('.strike')) { k.aim = choose(); phase('coil', .62); }
    } else if (k.phase === 'coil') {
      const e = smooth(u), shiver = Math.sin(clock * 90) * 1.5 * u * u, back = H * .11;
      k.tip = [lerp(k.from[0], rest[0] + away[0] * back, e) + shiver, lerp(k.from[1], rest[1] + away[1] * back - H * .03, e) - shiver];
      if (u >= 1) phase('stab', .085);
    } else if (k.phase === 'stab') {
      const e = Math.pow(u, 1.8); k.tip = [0, 1].map(i => lerp(k.from[i], hit[i], e));
      if (u >= 1) { impact(hit, away); phase('lean', .42); }
    } else if (k.phase === 'lean') {
      const ring = Math.sin(k.since * 40) * Math.exp(-k.since * 12) * H * .02;
      k.tip = [hit[0] + away[0] * ring, hit[1] + away[1] * ring];
      if (u >= 1) phase('thrown', .60);
    } else {
      const e = 1 - Math.pow(1 - u, 3), far = Math.sin(u * Math.PI) * H * .10;
      k.tip = [lerp(k.from[0], rest[0], e) + away[0] * far, lerp(k.from[1], rest[1], e) + away[1] * far - far * .5];
      if (u >= 1) phase('wait', rnd(1.0, 2.1));
    }
    // tip grows back free healthcare
    k.blunt = k.phase === 'lean' ? .15 : Math.max(0, k.blunt - dt * (k.phase === 'thrown' ? .02 : .13));
    const close = clamp(1 - Math.hypot(k.tip[0] - hit[0], k.tip[1] - hit[1]) / l);
    k.near = [lerp(wall.wide * .62, k.aim.x, close), lerp(wall.high * .12, k.aim.y, close), lerp(1.5, face + .12, close)];
    body(dt);
    for (let i = chips.length; i--;) { const c = chips[i]; c.age += dt; if (c.age > c.life) { chips.splice(i, 1); continue; } c.vy += H * 2.1 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.spin * dt; }
  }
  function impact(at, away) {
    Object.assign(hits[struck++ % HITS], { x: kagune.aim.x, y: kagune.aim.y, at: clock });
    for (let i = 0; i < 58; i++) { const a = Math.atan2(away[1], away[0]) + rnd(-1.35, 1.35), v = H * rnd(.25, 1.25), red = i % 5 < 2; chips.push({ x: at[0] + rnd(-6, 6), y: at[1] + rnd(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - H * .22, a, spin: rnd(-13, 13), size: rnd(2.5, red ? 9 : 7) * base / 24, life: rnd(.5, 1.15), age: 0, red }); }
  }
  function body(dt) {
    const k = kagune, tip = k.tip, root = [W + base * 1.7, H * .60], fresh = !k.nodes;
    k.nodes ||= Array.from({ length: NODES }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
    const hit = project(k.aim.x, k.aim.y, face), l = Math.hypot(hit[0] - tip[0], hit[1] - tip[1]);
    if (l > 10) { const e = 1 - Math.exp(-dt * 14); k.flat = [lerp(k.flat[0], (hit[0] - tip[0]) / l, fresh ? 1 : e), lerp(k.flat[1], (hit[1] - tip[1]) / l, fresh ? 1 : e)]; }
    const long = Math.hypot(tip[0] - root[0], tip[1] - root[1]), coil = k.phase === 'coil' ? smooth(k.since / k.long) : 0, stiff = k.phase === 'stab' || k.phase === 'lean' ? 2.8 : 1, steps = 4, h = dt / steps;
    const p1 = [root[0] - long * .10, root[1] - H * (.56 + .06 * coil)], p2 = [tip[0] - k.flat[0] * long * .46, tip[1] - k.flat[1] * long * .46 - H * (.10 + .08 * coil)];   // scorpion mode
    for (let n = 0; n < steps; n++) k.nodes.forEach((p, i) => {
      const s = i / (NODES - 1), q = 1 - s, wave = H * .022 * smooth(s * 3) * (1 - smooth((s - .7) / .3)) * Math.sin(s * 7 - clock * 3.1);
      const x = q * q * q * root[0] + 3 * q * q * s * p1[0] + 3 * q * s * s * p2[0] + s * s * s * tip[0], y = q * q * q * root[1] + 3 * q * q * s * p1[1] + 3 * q * s * s * p2[1] + s * s * s * tip[1] + wave;
      if (fresh || !dt || i === NODES - 1) { p.x = x; p.y = y; return; }
      const f = lerp(42, 22, smooth(s * 1.6)) * stiff, e = Math.exp(-f * h), dx = p.x - x, dy = p.y - y, ax = p.vx + f * dx, ay = p.vy + f * dy;
      p.x = x + (dx + ax * h) * e; p.y = y + (dy + ay * h) * e; p.vx = (p.vx - f * ax * h) * e; p.vy = (p.vy - f * ay * h) * e;
    });
  }
  function pieces() {                                // dark outline so it looks expensive
    const k = kagune, shape = { side: 1, clock: clock * 2.2, taper: 2.3, blunt: k.blunt };
    count = 0;
    mask = true; kit.body(put, k.nodes, { ...shape, base: base * 1.28 });
    mask = false; kit.body(put, k.nodes, { ...shape, base });
    for (const c of chips) { const shine = 1 - c.age / c.life; for (let i = 0; i < 3; i++) { const a = c.a + i * 2.1 + (i === 2 ? .5 : 0), r = c.size * (i === 1 ? .5 : 1); put(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, .35 + .65 * shine, 0, c.red ? 4 : 5); } }
  }

  // when stuff happens

  function settle() { look(clock); if (!kagune.nodes) { kagune.tip = null; Object.assign(kagune, { phase: 'wait', since: 0, long: 1.1, from: null, blunt: 0 }); step(0); } }
  function frame(now) {
    requestAnimationFrame(frame);
    if (dead || !cols || !seen || document.hidden || still() || /intro-(active|breaking)/.test(document.documentElement.className)) { last = 0; return; }
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    look(clock);
    step(dt);
    render();
  }
  // no webgl so here is a text wall
  function plain() {
    dead = true;
    const copy = canvas.cloneNode(false), c = copy.getContext('2d'), w = Math.min(box.clientWidth, 560), r = devicePixelRatio || 1, lines = 17, cell = w / 41;
    canvas.replaceWith(copy);
    copy.width = w * r; copy.height = lines * cell * 1.9 * r; copy.style.width = w + 'px';
    c.scale(r, r); c.fillStyle = '#a39a90'; c.font = `bold ${cell * 1.8}px Consolas,Menlo,monospace`;
    for (let y = 0; y < lines; y++) c.fillText((y % 2 ? '|___' : '|_____') + '|_______'.repeat(5).slice(0, 41 - (y % 2 ? 4 : 6)), 0, (y + .8) * cell * 1.9);
  }

  let begun = false;
  function begin() {
    if (begun) return;
    begun = true;
    try {
      if (!kit) throw new Error('no letters');
      setup();
      resize();
      new ResizeObserver(resize).observe(box);
      addEventListener('resize', resize);
      canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); dead = true; });
      canvas.addEventListener('webglcontextrestored', () => { dead = false; buffers = null; wall = null; setup(); resize(); });
      requestAnimationFrame(frame);
    } catch (error) { console.warn('wall: ' + error.message); plain(); }
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now() }); }, { passive: true });
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }, { rootMargin: '40px' }).observe(box);
  new IntersectionObserver((e, watch) => { if (e[0].isIntersecting) { watch.disconnect(); begin(); } }, { rootMargin: '150%' }).observe(box);
})();
