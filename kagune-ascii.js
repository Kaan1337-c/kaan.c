// shared snacks for everyone who draws kagune
window.kaguneAscii = (() => {
  'use strict';
  const SUB_X = 5, SUB_Y = 6, GLYPHS = 95;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\nfloat hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n';
  const QUAD = HEAD + 'layout(location=0)in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  // red spicy tentacle skin
  const BODY_V = HEAD + `
layout(location=0)in vec2 a;layout(location=1)in vec3 b;
uniform vec2 uSpan;
out vec3 v;
void main(){v=b;gl_Position=vec4(a/uSpan*2.-1.,0.,1.);}`;
  const BODY_F = HEAD + `
in vec3 v;
out vec4 o;
const vec3 RED=vec3(.784,.063,.180),BONE=vec3(.914,.886,.839);
void main(){
  float s=v.x,w=v.y,cover=clamp((1.-abs(w))/max(fwidth(w),1e-4)+.5,0.,1.);
  if(v.z>4.5){o=vec4(BONE*s,1.);return;}                                  // glass splinters
  if(v.z>3.5){o=vec4(mix(RED,vec3(1.,.36,.40),s)*s,1.)*cover;return;}     // cracks and the edge of the hole
  if(v.z>2.5){o=vec4(0.,0.,0.,1.);return;}                                // the hole
  float deep=mix(1.,.55,v.z>.7?v.z-1.:v.z*2.);                     // dark spot behind the chair
  if(v.z>.7){o=vec4(mix(RED*.70,BONE*.50,s)*deep,1.)*cover;return;} // thorns
  float up=sqrt(max(0.,1.-w*w)),f=fract(s+.34*w*w),id=floor(s+.34*w*w),tip=1.-smoothstep(1.5,3.,s);
  float lit=clamp(.62*up-.42*w,0.,1.);                            // light from above
  vec3 c=RED*(.50+.85*lit);
  c=mix(c,vec3(1.,.24,.30)*(.70+.50*up),step(mod(id,3.),.5)*(1.-tip));
  c=mix(c,BONE,smoothstep(.30,.05,abs(w+.42))*smoothstep(.22,.40,f)*smoothstep(.92,.74,f)*.85*(1.-step(mod(id,3.),.5))*(1.-tip));
  c*=mix(smoothstep(0.,.18,f)*.62+.38,1.,tip);                     // dark line between two plates
  c=mix(c,BONE*.9,tip*.55)*deep;
  o=vec4(c,1.)*cover;
}`;

  // picture goes in letters come out
  const CELLS = HEAD + `
uniform sampler2D uScene,uFeatures;
uniform vec2 uGrid;
uniform float uFull;
uniform vec4 uTouch;                                                     // letters run away from your mouse
layout(location=0)out vec4 oInk;
const vec3 L=vec3(.299,.587,.114);
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy),at=cell*ivec2(${SUB_X},${SUB_Y});
  float soft=dot(textureLod(uScene,(vec2(cell)+.5)/uGrid,3.4).rgb,L),level=0.,cover=0.;
  vec4 t[8];
  for(int i=0;i<${SUB_X * SUB_Y};i++){
    vec4 s=texelFetch(uScene,at+ivec2(i%${SUB_X},i/${SUB_X}),0);cover+=s.a;
    float l=dot(s.rgb,L);l=clamp(l+.9*(l-soft),0.,1.);l=pow(clamp((l-.025)/.855,0.,1.),.62);
    level+=l;t[i>>2][i&3]=l*uFull;
  }
  level/=${SUB_X * SUB_Y}.;cover/=${SUB_X * SUB_Y}.;
  float mean=level*uFull,best=1e9,taste=hash(vec2(cell)*1.37+.5);int glyph=0;
  if(level>.012)for(int g=0;g<${GLYPHS};g++){
    float d=0.;for(int i=0;i<7;i++)d+=dot(t[i],texelFetch(uFeatures,ivec2(i,g),0));
    vec4 f=texelFetch(uFeatures,ivec2(7,g),0);d+=dot(t[7].xy,f.xy);
    float cost=f.w-2.*d+60.*(mean-f.z)*(mean-f.z)+.42*fract(float(g)*.6180340+taste);
    if(cost<best){best=cost;glyph=g;}
  }
  float hot=0.;
  if(uTouch.z>0.&&glyph>0&&hash(vec2(cell)+uTouch.w*.731)>length((vec2(cell)+.5-uTouch.xy)*vec2(1.,1.875))/uTouch.z){hot=1.;glyph=1+int(hash(vec2(cell.yx)+uTouch.w*.417)*93.);}
  oInk=vec4(float(glyph)/255.,step(.45,cover),hot,1.);
}`;
  const DRAW = HEAD + `
uniform sampler2D uScene,uInk,uAtlas;
uniform vec2 uGrid;
uniform ivec2 uCell;
uniform int uTall;
out vec4 o;
const vec3 INK=vec3(.047,.031,.035);
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);p.y=uTall-1-p.y;
  ivec2 c=p/uCell;vec4 ink=texelFetch(uInk,c,0);int g=int(ink.r*255.+.5);
  float m=texelFetch(uAtlas,ivec2(g%16,g/16)*uCell+p-c*uCell,0).r;
  vec4 s=textureLod(uScene,(vec2(p)+.5)/(uGrid*vec2(uCell)),0.);
  vec3 col=min(s.rgb/max(s.a,.35)*1.35,1.);
  col=mix(col,vec3(1.,.231,.306),ink.b);
  float a=max(ink.g,m*smoothstep(.02,.2,s.a));
  o=vec4(mix(INK+col*.05*ink.g,col,m)*a,a);
}`;

  function build(gl, fragment, vertex = QUAD) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('letters: ' + (gl.getProgramInfoLog(program) || gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join()));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(program, i); at[name] = gl.getUniformLocation(program, name); }
    return { program, at };
  }
  function texture(gl, min, mag = min) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target(gl, ...list) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  }

  function glyphTable(cellW, cellH) {
    const c = document.createElement('canvas');
    c.width = cellW * 16;
    c.height = cellH * 6;
    const ink = c.getContext('2d', { willReadFrequently: true }), family = "Consolas,'Cascadia Mono',Menlo,'DejaVu Sans Mono',monospace";
    ink.font = `bold 100px ${family}`;
    const m = ink.measureText('M'), ascent = m.fontBoundingBoxAscent ?? 78, descent = m.fontBoundingBoxDescent ?? 22;
    const points = Math.min((cellW + .4) / m.width, cellH * 1.1 / (ascent + descent)) * 100, base = (cellH - (ascent + descent) * points / 100) / 2 + ascent * points / 100;
    ink.fillStyle = '#000';
    ink.fillRect(0, 0, c.width, c.height);
    ink.font = `bold ${points}px ${family}`;
    ink.fillStyle = '#fff';
    ink.textAlign = 'center';
    for (let g = 0; g < GLYPHS; g++) {
      const x = g % 16 * cellW, y = (g >> 4) * cellH;
      ink.save(); ink.beginPath(); ink.rect(x, y, cellW, cellH); ink.clip();
      ink.fillText(String.fromCharCode(32 + g), x + cellW / 2, y + base);
      ink.restore();
    }
    const { data } = ink.getImageData(0, 0, c.width, c.height), table = new Float32Array(GLYPHS * 32), means = [];
    for (let g = 0; g < GLYPHS; g++) {
      const sum = new Float32Array(SUB_X * SUB_Y), weight = new Float32Array(SUB_X * SUB_Y);
      for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
        const value = data[(((g >> 4) * cellH + y) * c.width + g % 16 * cellW + x) * 4] / 255;
        for (const [dx, dy, w] of [[0, 0, .5], [-.8, 0, .125], [.8, 0, .125], [0, -.8, .125], [0, .8, .125]]) {
          const i = clamp(Math.floor((y + .5 + dy) / cellH * SUB_Y), 0, SUB_Y - 1) * SUB_X + clamp(Math.floor((x + .5 + dx) / cellW * SUB_X), 0, SUB_X - 1);
          sum[i] += value * w;
          weight[i] += w;
        }
      }
      let mean = 0, square = 0;
      sum.forEach((v, i) => { v /= weight[i] || 1; table[g * 32 + i] = v; mean += v / sum.length; square += v * v; });
      table[g * 32 + 30] = mean;
      table[g * 32 + 31] = square + ('?^`"\'0123456789'.includes(String.fromCharCode(32 + g)) ? .12 : 0);
      means.push(mean);
    }
    const full = means.sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b) / 4 * 1.12;
    return { sheet: c, table, full };
  }

  const thickness = (s, taper) => Math.pow(Math.max(0, 1 - Math.pow(s, taper)), .85) * (.86 + .14 * smooth(s * 4));

  // one kagune made of triangles like a pizza
  function body(put, n, { base, side, clock, hide = 0, show = 0, blunt = 0, taper = 1.7 }) {
    const NODES = n.length, line = [], fine = (NODES - 1) * 3;
    for (let i = 0; i <= fine; i++) {
      const j = Math.min(NODES - 2, Math.floor(i / 3)), t = i / 3 - j, a = n[Math.max(0, j - 1)], b = n[j], c = n[j + 1], d = n[Math.min(NODES - 1, j + 2)];
      const at = o => .5 * (2 * b[o] + (c[o] - a[o]) * t + (2 * a[o] - 5 * b[o] + 4 * c[o] - d[o]) * t * t + (3 * b[o] - a[o] - 3 * c[o] + d[o]) * t * t * t);
      line.push({ x: at('x'), y: at('y'), w: Math.max(.4, base * thickness(i / fine * (1 - blunt), taper)) });
    }
    // count from the tip so it slides out smooth
    let s = 0;
    for (let i = fine; i >= 0; i--) {
      const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(fine, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      p.tx = (b.x - a.x) / l; p.ty = (b.y - a.y) / l;
      if (i < fine) s += Math.hypot(p.x - line[i + 1].x, p.y - line[i + 1].y) / Math.max(base * .55, p.w * .95);
      p.s = s;
      p.deep = show ? 1 - smooth((Math.hypot(p.x - line[0].x, p.y - line[0].y) - hide) / (show - hide)) : 0;
    }
    let next = Math.floor(line[0].s);
    for (const p of line) {
      if (p.s > next || next < 2) continue;
      if (next-- % 2) continue;
      for (const flank of [-1, 1]) {        // thorns because why not
        const nx = -p.ty * flank, ny = p.tx * flank, swing = .10 * Math.sin(clock * 1.3 + next * .7 + flank), spot = (out, back) => [p.x + (nx * out - p.tx * back) * p.w, p.y + (ny * out - p.ty * back) * p.w];
        let last = null;
        for (let j = 0; j <= 5; j++) {
          const t = j / 5, [x, y] = spot(.8 + 1.15 * t, -.2 + (1.15 + swing) * t * t), r = p.w * .24 * (1 - t) + .6, now = [x - p.tx * r, y - p.ty * r, x + p.tx * r, y + p.ty * r, t];
          if (last) { const z = 1 + p.deep; put(last[0], last[1], last[4], -1, z); put(last[2], last[3], last[4], 1, z); put(now[0], now[1], t, -1, z); put(now[0], now[1], t, -1, z); put(last[2], last[3], last[4], 1, z); put(now[2], now[3], t, 1, z); }
          last = now;
        }
      }
    }
    // the shiny side
    const edge = (p, v) => put(p.x + p.ty * p.w * v * side, p.y - p.tx * p.w * v * side, p.s, v, p.deep * .5);
    for (let i = 0; i < fine; i++) { const a = line[i], b = line[i + 1]; edge(a, -1); edge(a, 1); edge(b, -1); edge(b, -1); edge(a, 1); edge(b, 1); }
  }

  return { SUB_X, SUB_Y, GLYPHS, HEAD, QUAD, BODY_V, BODY_F, CELLS, DRAW, build, texture, target, glyphTable, body };
})();
