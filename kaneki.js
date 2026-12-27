// sad guy on the main page but hes letters
(() => {
  'use strict';
  const hero = document.getElementById('home');
  const kit = window.kaguneAscii;
  if (!hero || !window.KANEKI_PLATE || !kit) return;
  const { SUB_X, SUB_Y, GLYPHS, HEAD } = kit, HEAD_AT = [.49, .24], SHAPE = 501 / 399;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const canvas = document.createElement('canvas');
  canvas.className = 'kaneki';
  canvas.setAttribute('aria-hidden', 'true');
  hero.querySelector('#sakura-scene').after(canvas);

  // one lamp zero happiness
  const SCENE = HEAD + `
uniform sampler2D uPlate,uKagune;
uniform vec2 uSize,uLamp;
uniform float uTime,uPower,uPad;
out vec4 o;
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+19.)*.15;}
void main(){
  vec2 at=gl_FragCoord.xy/uSize,p=vec2(at.x*(1.+uPad)-uPad,at.y),q=vec2(p.x,p.y*${(501 / 399).toFixed(4)});
  vec3 col=texture(uPlate,vec2(p.x,.5*clamp(p.y,.002,.996))).rgb,m=texture(uPlate,vec2(p.x,.5+.5*clamp(p.y,.002,.998))).rgb*step(0.,p.x);
  // the lamp has a buzzing problem
  vec2 d=q-uLamp;float buzz=1.-.30*step(.93,noise(vec2(uTime*9.,3.)))*step(.55,noise(vec2(uTime*.45,8.)));
  float pool=exp(-dot(d,d)/.115)*uPower*buzz;
  col*=mix(.50,.74,m.g)+pool*mix(1.25,.62,m.g);
  // the top half of alpha is him the bottom half is floor
  vec4 k=texture(uKagune,at)*(1.-smoothstep(.3,.7,m.g*m.r));
  k.rgb*=.80+pool*.55;
  // floor stays dark so he looks cool
  float shade=0.;for(int i=0;i<8;i++){float r=float(i)*.7854;shade=max(shade,texture(uKagune,at+vec2(cos(r),sin(r)*.8)*.026).a);}
  col*=1.-.85*shade*(1.-m.g);
  o=vec4(col*m.r*(1.-k.a)+k.rgb,max(m.r*(.5+.5*m.g),k.a*.5));
}`;

  // each cell gets one letter and one color
  const CELLS = HEAD + `
uniform sampler2D uScene,uFeatures,uPrevious;
uniform vec2 uGrid,uPointer;
uniform float uFull,uTime,uShown,uPad;
uniform int uTurn;
layout(location=0)out vec4 oInk;
layout(location=1)out vec4 oBack;
const vec3 L=vec3(.299,.587,.114);
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy),at=cell*ivec2(${SUB_X},${SUB_Y});
  float soft=dot(textureLod(uScene,(vec2(cell)+.5)/uGrid,3.4).rgb,L);
  vec4 t[8];vec4 sum=vec4(0.);float level=0.;
  for(int i=0;i<${SUB_X * SUB_Y};i++){
    vec4 s=texelFetch(uScene,at+ivec2(i%${SUB_X},i/${SUB_X}),0);sum+=s;
    float l=dot(s.rgb,L);l=clamp(l+.9*(l-soft),0.,1.);l=pow(clamp((l-.025)/.855,0.,1.),.62);
    level+=l;t[i>>2][i&3]=l*uFull;
  }
  sum/=${SUB_X * SUB_Y}.;level/=${SUB_X * SUB_Y}.;
  float mean=level*uFull,best=1e9,kept=1e9,taste=hash(vec2(cell)*1.37+.5);int glyph=0;
  int before=int(texelFetch(uPrevious,cell,0).a*255.+.5);
  bool wait=((cell.x>>3)+(cell.y>>3)+uTurn&1)==1&&(before>0||level<.03);
  if(wait)glyph=before;
  else for(int g=0;g<${GLYPHS};g++){
    float d=0.;for(int i=0;i<7;i++)d+=dot(t[i],texelFetch(uFeatures,ivec2(i,g),0));
    vec4 f=texelFetch(uFeatures,ivec2(7,g),0);d+=dot(t[7].xy,f.xy);
    float cost=f.w-2.*d+60.*(mean-f.z)*(mean-f.z)+.42*fract(float(g)*.6180340+taste);
    if(cost<best){best=cost;glyph=g;}
    if(g==before)kept=cost;
  }
  if(!wait&&kept-best<.05)glyph=before;
  vec3 col=sum.rgb;float grey=dot(col,vec3(1./3.));col=max(grey+(col-grey)*1.5,0.);col/=max(max(col.r,max(col.g,col.b)),.02);
  // letters start from his eye and get lost on the way
  vec2 here=(vec2(cell)+.5)/uGrid;here.x=here.x*(1.+uPad)-uPad;
  float far=length((here-vec2(${HEAD_AT.join()}))*vec2(1.,1.05))+(hash(vec2(cell)*.731)-.5)*.16,front=uShown-far;
  float seek=smoothstep(.17,.0,front),touch=smoothstep(.085,.0,length((here-uPointer)*vec2(1.,1.05)))*.55;
  float roll=floor(uTime*16.);
  if(level>.03&&hash(vec2(cell)+roll*.731)<max(seek,touch))glyph=1+int(hash(vec2(cell.yx)+roll*.417)*93.);
  col=mix(col,vec3(1.,.16,.20),max(seek*.9,touch));
  float on=step(0.,front);
  oInk=vec4(col*(.30+.70*pow(level,.75))*on,float(glyph)/255.);
  oBack=vec4(col*level*.24*on,on);
}`;

  const DRAW = HEAD + `
uniform sampler2D uInk,uBack,uAtlas,uScene,uKagune;
uniform vec2 uGrid;
uniform ivec2 uCell;
uniform int uTall;
out vec4 o;
const vec3 L=vec3(.299,.587,.114),INK=vec3(.047,.031,.035),RED=vec3(.784,.063,.180),BONE=vec3(.914,.886,.839);
float dots(ivec2 p){int x=p.x^p.y,y=p.y,v=0;for(int i=0;i<3;i++){v=(v<<2)|(((x&1)<<1)|(y&1));x>>=1;y>>=1;}return (float(v)+.5)/64.;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);p.y=uTall-1-p.y;
  ivec2 c=p/uCell;vec4 ink=texelFetch(uInk,c,0),back=texelFetch(uBack,c,0);
  int g=int(ink.a*255.+.5);float m=texelFetch(uAtlas,ivec2(g%16,g/16)*uCell+p-c*uCell,0).r;
  vec2 at=(vec2(p)+.5)/(uGrid*vec2(uCell));vec4 s=textureLod(uScene,at,0.);
  vec3 pic=s.rgb;float level=dot(pic,L),edge=level-dot(textureLod(uScene,at,2.6).rgb,L);
  pic*=clamp(1.+1.5*edge/(level+.06),.25,1.7);
  float grey=dot(pic,vec3(1./3.)),light=pow(clamp((dot(pic,L)-.018)/.86,0.,1.),.66);
  pic=max(grey+(pic-grey)*1.45,0.);
  vec3 sharp=pic/max(max(pic.r,max(pic.g,pic.b)),.02)*(.12+.95*light);
  float drawn=max(ink.r,max(ink.g,ink.b)),red=smoothstep(.25,.6,(ink.r-ink.g)/max(drawn,.02))*step(.5,ink.r);
  vec3 letter=mix(ink.rgb,sharp,.80*(1.-red*.7));
  // bone for him red for the floor and thats it
  float tone=clamp(dot(letter,L)*1.35,0.,1.),him=smoothstep(.55,.8,s.a),keep=step(dots(p/uCell.x),s.a*2.5)*step(.5,back.a);
  vec3 ink3=mix(mix(INK,RED,smoothstep(.05,.24,tone)),mix(INK,BONE,clamp(pow(dot(pic,L)*1.45,1.9)*1.15+.05,0.,1.)),him);ink3=mix(ink3,RED,red*him);
  ink3=mix(ink3,min(s.rgb*1.35,1.),texture(uKagune,at).a*(1.-him));
  o=vec4(mix(mix(INK,ink3,0.05+.05*him),ink3,m),1.)*keep;
}`;

  let gl, quad, bodies, bodyData, programs, textures, buffers, atlasReady = false, featureFull = 1, cols = 0, rows = 0, cellW = 5, cellH = 9, ratio = 1;
  let visible = true, pad = 0, last = 0, frame = 0, turn = 0, shown = 0, dirty = true, clock = 0, box = null;
  const pointer = { x: -9, y: -9, at: -1e9 }, lamp = { x: .5, y: .5, power: .8 };
  const plate = new Image();

  const build = (fragment, vertex) => kit.build(gl, fragment, vertex), texture = (min, mag) => kit.texture(gl, min, mag), target = (...list) => kit.target(gl, ...list);
  const size = (t, w, h) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
    if (!gl) return still();
    programs = { scene: build(SCENE), cells: build(CELLS), draw: build(DRAW), kagune: build(kit.BODY_F, kit.BODY_V) };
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
    [[0, 2, 0], [1, 3, 8]].forEach(([i, n, from]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 20, from); });
    textures = { plate: texture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), scene: texture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), atlas: texture(gl.NEAREST), features: texture(gl.NEAREST), ink: [texture(gl.NEAREST), texture(gl.NEAREST)], back: texture(gl.NEAREST), kagune: texture(gl.LINEAR) };
    gl.bindTexture(gl.TEXTURE_2D, textures.plate);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate);
    gl.generateMipmap(gl.TEXTURE_2D);
    cols = 0;
    resize();
  }
  // no webgl no problem he just sits there
  function still() {
    const c = canvas.getContext('2d'), w = plate.naturalWidth, h = plate.naturalHeight / 2;
    if (!c) return;
    canvas.width = w;
    canvas.height = h;
    c.drawImage(plate, 0, h, w, h, 0, 0, w, h);
    const cut = c.getImageData(0, 0, w, h);
    c.drawImage(plate, 0, 0, w, h, 0, 0, w, h);
    const picture = c.getImageData(0, 0, w, h);
    for (let i = 0; i < cut.data.length; i += 4) picture.data[i + 3] = cut.data[i];
    c.putImageData(picture, 0, 0);
    place();
  }

  function glyphs() {
    const { sheet, table, full } = kit.glyphTable(cellW, cellH);
    featureFull = full;
    gl.bindTexture(gl.TEXTURE_2D, textures.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.bindTexture(gl.TEXTURE_2D, textures.features);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 8, GLYPHS, 0, gl.RGBA, gl.FLOAT, table);
  }

  // the chair goes here
  function place() {
    box = window.kanekiBox?.();
    if (!box) return;
    pad = !gl ? 0 : clamp((box.x - (document.getElementById('sakura-scene')?.offsetLeft ?? box.x)) / box.w, 0, .16);
    Object.assign(canvas.style, { left: `${box.x - pad * box.w}px`, top: `${box.y}px`, width: `${box.w * (1 + pad)}px`, height: `${box.h}px` });
  }
  function resize() {
    place();
    if (!box || !gl) return;
    const dpr = devicePixelRatio || 1;
    ratio = Math.min(dpr, 2);
    const w = Math.max(5, Math.round((box.w < 480 ? 4.5 : 6) * ratio)), h = Math.round(w * 1.875), across = Math.max(8, Math.round(box.w * (1 + pad) * ratio / w)), down = Math.max(8, Math.round(box.h * ratio / h));
    if (across === cols && down === rows && w === cellW) return;
    if (w !== cellW || !atlasReady) { cellW = w; cellH = h; glyphs(); atlasReady = true; }
    cols = across;
    rows = down;
    canvas.width = cols * cellW;
    canvas.height = rows * cellH;
    size(textures.scene, cols * SUB_X, rows * SUB_Y);
    size(textures.kagune, cols * SUB_X, rows * SUB_Y);
    kagune.forEach(k => { k.nodes = null; });
    for (const t of [...textures.ink, textures.back]) size(t, cols, rows);
    buffers?.forEach(b => gl.deleteFramebuffer(b));
    buffers = [target(textures.scene), target(textures.ink[0], textures.back), target(textures.ink[1], textures.back), target(textures.kagune)];
    for (const f of buffers.slice(1, 3)) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    dirty = true;
    if (!running()) { settle(); render(); render(); }
  }

  function use({ program, at }, bindings) {
    gl.useProgram(program);
    Object.entries(bindings).forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at[name], i); });
    return at;
  }
  function render() {
    if (!cols || gl.isContextLost()) return;
    paintKagune();
    gl.bindVertexArray(quad);
    let u = use(programs.scene, { uPlate: textures.plate, uKagune: textures.kagune });
    gl.uniform1f(u.uPad, pad);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[0]);
    gl.viewport(0, 0, cols * SUB_X, rows * SUB_Y);
    gl.uniform2f(u.uSize, cols * SUB_X, rows * SUB_Y);
    gl.uniform2f(u.uLamp, lamp.x, lamp.y);
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uPower, lamp.power);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    turn ^= 1;
    u = use(programs.cells, { uScene: textures.scene, uFeatures: textures.features, uPrevious: textures.ink[turn] });
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[2 - turn]);
    gl.viewport(0, 0, cols, rows);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform2f(u.uPointer, pointer.x, pointer.y);
    gl.uniform1f(u.uFull, featureFull);
    gl.uniform1f(u.uPad, pad);
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uShown, shown);
    gl.uniform1i(u.uTurn, turn);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = use(programs.draw, { uInk: textures.ink[1 - turn], uBack: textures.back, uAtlas: textures.atlas, uScene: textures.scene, uKagune: textures.kagune });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform2i(u.uCell, cellW, cellH);
    gl.uniform1i(u.uTall, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  }

  // kagune time

  // they grow out of his back dont ask
  const NODES = 30, kagune = [
    { side: -1, root: [.48, .44], out: [-.10, .805], over: [.01, -.13], tip: [.25, .075] },
    { side: 1, root: [.53, .44], out: [1.08, .805], over: [.98, -.15], tip: [.765, .055] }
  ];
  let grown = 0, mesh = new Float32Array(5 * 9000), count = 0;
  const lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const sway = (t, seed) => (Math.sin(t + seed * 1.7) + .62 * Math.sin(t * 1.618 + seed * 2.9)) / 1.62;

  // wiggly like a wet noodle
  function moveKagune(dt, awake, now = false) {
    if (!box) return;
    const w = box.w, h = box.h;
    kagune.forEach((k, index) => {
      const home = [k.tip[0] + sway(clock * .55, index * 5 + 2) * .022, k.tip[1] + sway(clock * .47, index * 5 + 4) * .016];
      // it likes your mouse a bit too much
      let dx = 0, dy = 0;
      if (awake) { dx = pointer.x - home[0]; dy = (pointer.y - home[1]) * SHAPE; const d = Math.hypot(dx, dy), reach = .17 * d / (d + .22); dx *= reach / (d || 1); dy *= reach / (d || 1); }
      if (dx * k.side > 0) dx *= k.side < 0 ? clamp(pad / .2, .1) : .12;   // stop before the wall pls
      const goal = [clamp(home[0] + dx, -pad + .05, .97) * w, clamp(home[1] + dy / SHAPE, .062, .4) * h];
      k.at ||= { x: goal[0], y: goal[1], vx: 0, vy: 0 };
      if (now) Object.assign(k.at, { x: goal[0], y: goal[1], vx: 0, vy: 0 });
      k.at.vx += (12 * (goal[0] - k.at.x) - 6 * k.at.vx) * dt; k.at.vy += (12 * (goal[1] - k.at.y) - 6 * k.at.vy) * dt;
      k.at.x += k.at.vx * dt; k.at.y += k.at.vy * dt;
      const lean = [k.at.x - k.tip[0] * w, k.at.y - k.tip[1] * h], room = k.side < 0 ? lerp(.075, -pad * .3, clamp(pad / .07)) : -.045;
      const a = [k.root[0] * w, k.root[1] * h], b = [(k.out[0] + room) * w + lean[0] * .3, k.out[1] * h + lean[1] * .3], c = [(k.over[0] + room) * w + lean[0] * .75, k.over[1] * h + Math.max(0, lean[1]) * .9], d = [k.at.x, k.at.y];
      const path = [], along = [0], wave = h * .013;
      for (let i = 0; i <= 40; i++) {
        const s = i / 40, q = 1 - s, tx = q * q * (b[0] - a[0]) + 2 * q * s * (c[0] - b[0]) + s * s * (d[0] - c[0]), ty = q * q * (b[1] - a[1]) + 2 * q * s * (c[1] - b[1]) + s * s * (d[1] - c[1]), l = Math.hypot(tx, ty) || 1;
        const off = wave * smooth(s * 2.5) * (1 - .6 * smooth((s - .7) / .3)) * (Math.sin(s * 6.5 - clock * 1.15 + index * 2.4) + .4 * Math.sin(s * 11.5 - clock * 1.9 + index));
        const at = n => q * q * q * a[n] + 3 * q * q * s * b[n] + 3 * q * s * s * c[n] + s * s * s * d[n];
        path.push([at(0) - ty / l * off, at(1) + tx / l * off]);
        if (i) along.push(along[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      }
      const fresh = !k.nodes, long = along[40] * (1 - Math.pow(1 - grown, 2.2));
      k.nodes ||= Array.from({ length: NODES }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
      let lo = 0;
      k.nodes.forEach((p, i) => {
        const s = i / (NODES - 1), want = long * s;
        while (lo < 39 && along[lo + 1] < want) lo++;
        const t = clamp((want - along[lo]) / (along[lo + 1] - along[lo] || 1)), x = lerp(path[lo][0], path[lo + 1][0], t), y = lerp(path[lo][1], path[lo + 1][1], t);
        if (now || fresh || grown < 1) { p.x = x; p.y = y; p.vx = p.vy = 0; return; }
        const f = lerp(15, 7, smooth(s * 1.6));
        p.vx += (f * f * (x - p.x) - 1.7 * f * p.vx) * dt; p.vy += (f * f * (y - p.y) - 1.7 * f * p.vy) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      });
    });
  }
  function settle() { grown = 1; moveKagune(0, false, true); }

  function put(x, y, s, v, kind) { if (count * 5 + 5 <= mesh.length) mesh.set([x + pad * box.w, y, s, v, kind], count++ * 5); }
  function paintKagune() {
    count = 0;
    if (grown > .02) kagune.forEach(k => k.nodes && kit.body(put, k.nodes, { base: box.h * .047 * lerp(.6, 1, grown), side: k.side, clock, hide: .13 * box.w, show: .29 * box.w }));
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[3]);
    gl.viewport(0, 0, cols * SUB_X, rows * SUB_Y);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    gl.bindVertexArray(bodies);
    gl.bindBuffer(gl.ARRAY_BUFFER, bodyData);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, count * 5), gl.DYNAMIC_DRAW);
    const u = use(programs.kagune, {});
    gl.uniform2f(u.uSpan, box.w * (1 + pad), box.h);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.BLEND);
  }

  const running = () => !reduced.matches && !window.portfolioMotionPaused;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (!gl || !cols || !visible || document.hidden || /intro-(active|breaking)/.test(document.documentElement.className)) { last = now; return; }
    if (!running()) { if (shown < 2 || grown < 1) { shown = 2; settle(); dirty = true; } if (dirty) { render(); render(); } return; }
    if (now - last < 1000 / 30 - 3) return;
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    clock += dt;
    if (shown < 2) shown += dt * (.16 + shown * 1.15);
    // nobody home so the lamp dances alone
    const awake = now - pointer.at < 6000, ease = 1 - Math.exp(-dt * 5);
    const x = awake ? clamp(pointer.x, -.1, 1.1) : .5 + Math.sin(clock * .7) * .20, y = (awake ? clamp(pointer.y, -.05, 1.05) : .44 + Math.cos(clock * 1.4) * .03) * SHAPE;
    lamp.x += (x - lamp.x) * ease;
    lamp.y += (y - lamp.y) * ease;
    lamp.power += ((awake ? 1 : .8) - lamp.power) * ease;
    if (shown > .75 && grown < 1) grown = Math.min(1, grown + dt / 1.5);
    for (let i = 3; i--;) moveKagune(dt / 3, awake);
    render();
  }

  addEventListener('pointermove', event => {
    if (!box || event.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - r.left) / r.width * (1 + pad) - pad;
    pointer.y = (event.clientY - r.top) / r.height;
    pointer.at = performance.now();
  }, { passive: true });
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { atlasReady = false; buffers = null; setup(); });
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }).observe(canvas);
  document.addEventListener('kaneki:place', resize);
  plate.onload = () => {
    const start = () => { try { setup(); } catch (error) { console.warn(error.message); } frame = requestAnimationFrame(tick); };
    window.requestIdleCallback ? requestIdleCallback(start, { timeout: 1200 }) : setTimeout(start, 200);
  };
  plate.src = window.KANEKI_PLATE;
  addEventListener('pagehide', () => cancelAnimationFrame(frame));
  addEventListener('pageshow', event => { if (event.persisted) frame = requestAnimationFrame(tick); });
})();
