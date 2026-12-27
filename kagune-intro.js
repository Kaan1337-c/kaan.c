// opening clip turns into letters then the kagune go wild
(() => {
  'use strict';
  const ASSETS = 'assets/kagune/';
  // where the kagune are plugged in
  const WIDE = { roots: [[.44, 1.04], [.66, 1.02]], out: [[-.94, -.34], [.93, -.37]], burst: [[.02, .10], [1.02, .02]], home: [[.13, .08], [.93, .02]] };
  const UPRIGHT = { roots: [[.48, .88], [.64, .88]], out: [[-.62, -.78], [.66, -.75]], burst: [[.30, -.30], [.82, -.34]], home: [[.38, -.26], [.74, -.30]] };
  const NODES = 36;
  const LAST_SHOT = 20;                          // the last bit of the clip
  const HOLD = 1.55, PULL = 3, COIL = .34, LUNGE = .13, GAP = .44, GONE = 3.1;   // all in seconds
  const SUB_X = 5, SUB_Y = 6, GLYPHS = 95;

  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // came from our own page so skip the movie
  function cameFromInside() {
    try {
      const type = performance.getEntriesByType('navigation')[0]?.type;
      if (sessionStorage.getItem('portfolio-strike') && (type === 'back_forward' || type === 'navigate' && /^#(projects|contact)$/.test(location.hash))) return true;   // strike js sent you
      const from = new URL(document.referrer);
      return type !== 'reload' && from.origin === location.origin && from.pathname !== location.pathname;
    } catch { return false; }
  }
  if (reduced.matches || cameFromInside()) return;

  root.classList.add('intro-active');

  let state = 'load', released = false, disposed = false, raf = 0;
  let screen, canvas, title, hint, soundButton, gl, video, plate;
  let W = 0, H = 0, ratio = 1, cols = 0, rows = 0, cellW = 8, cellH = 15, spanX = 0, spanY = 0, cellScale = 1;
  let overW = 1, overH = 1, overLimit = 1920, meshVao, meshBuffer;
  let programs, textures, targets, quad, shards = null, featureFull = 1, flip = 0;
  let last = 0, idleAt = 0, strikeAt = 0, impactAt = 0, secondAt = 0, breakAt = 0;
  let softTime = .4, jumpBy = 0, lastVideoTime = -1, videoMovedAt = 0, plateReady = false, videoFrame = 0;
  let slowFrames = 0, countedFrames = 0;
  const inertElements = [];
  const pointer = { x: 0, y: 0, seen: false, at: -1e9, drift: 1, heat: 0 };
  const strike = { x: 0, y: 0 };
  const kagune = [0, 1].map(index => ({ index, nodes: null, head: null, exit: null, grown: 0, lead: 1 - index, order: index }));
  const embers = Array.from({ length: 34 }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2), speed: .02 + rnd(i, 3) * .05, size: 1.5 + rnd(i, 4) * 3, phase: rnd(i, 5) * 7 }));

  function rnd(a, b = 0) { const v = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return v - Math.floor(v); }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const seconds = () => performance.now() / 1000;

  // grab the files

  function loadAssets(sources) {
    plate = new Image();
    plate.onload = () => { plateReady = true; };
    plate.onerror = () => skip();
    plate.src = sources.image;
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.src = sources.video;
  }

  // opened from disk so use the big chungus file
  function localAssets() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = ASSETS + 'local-preview.js';
      script.onload = () => {
        const toBlob = (data, type) => URL.createObjectURL(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type }));
        resolve({ video: toBlob(window.KAGUNE_LOCAL.video, 'video/mp4'), image: toBlob(window.KAGUNE_LOCAL.image, 'image/webp') });
        delete window.KAGUNE_LOCAL;
      };
      script.onerror = reject;
      document.head.append(script);
    });
  }

  const assets = (location.protocol === 'file:' ? localAssets() : Promise.resolve({ video: ASSETS + 'intro.mp4?v=2', image: ASSETS + 'idle.webp?v=3' })).then(loadAssets);

  // shaders aka gpu spells

  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
  const FULL = HEAD + 'void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  const HASH = 'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n';

  // last frame but wider
  const FRAME = { left: .4, top: .3388889, width: 1.559375, height: 1.3388889 };

  // he breathes he shakes he is not ok
  const POSE = `
uniform sampler2D uPlate;
uniform vec4 uPlateRect;
uniform float uTime,uPose,uTremble,uDepth;
const vec2 SIZE=vec2(${FRAME.width},${FRAME.height}),CORNER=vec2(${FRAME.left},${FRAME.top});
vec2 roomUv(vec2 p){return (p-uPlateRect.xy)/uPlateRect.zw;}
vec2 figureUv(vec2 p){
  vec2 f=roomUv(p)*SIZE-CORNER,foot=vec2(.56,1.06);
  f=foot+(f-foot)/(1.+uDepth);                    // he stands closer to us personal space is a myth
  f.x*=1.7777778;
  float breath=sin(uTime*1.9)+.22*sin(uTime*3.8+.7);
  float chest=smoothstep(.52,.95,f.y)*(1.-smoothstep(.45,.85,abs(f.x-1.)));
  f.y+=uPose*chest*breath*.0085;
  float head=(1.-smoothstep(.44,.85,length(f-vec2(1.05,.28))))*(1.-smoothstep(.50,.70,f.y));
  float a=head*(uPose*(.014*sin(uTime*1.9+.9)+.008*sin(uTime*.71))+uTremble*.0045*sin(uTime*58.)*(.6+.4*sin(uTime*23.)));
  vec2 neck=vec2(1.,.66);
  f=neck+mat2(cos(a),-sin(a),sin(a),cos(a))*(f-neck);
  f.x+=uPose*head*smoothstep(.05,.5,f.y)*smoothstep(1.15,1.4,f.x)*.007*sin(uTime*2.3+f.y*13.);
  f.x/=1.7777778;
  return (f+CORNER)/SIZE;
}
`;

  // ice crystals baked once
  const ICE = HEAD + `
uniform vec2 uTarget,uSpan;
uniform float uTall;
out vec4 o;
vec2 rand2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
vec3 crystal(vec2 p){
  vec2 cell=floor(p),f=fract(p),id=vec2(0.);float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y),r=g+rand2(cell+g)-f;float d=dot(r,r);
    if(d<a){b=a;a=d;id=cell+g;}else if(d<b)b=d;
  }
  return vec3(sqrt(b)-sqrt(a),rand2(id+3.));
}
void main(){
  vec2 c=gl_FragCoord.xy/uTarget*uSpan/uTall;
  vec3 big=crystal(mat2(.82,.57,-.57,.82)*c*vec2(4.6,8.5)),small=crystal(mat2(.6,-.8,.8,.6)*c*vec2(12.,25.)+big.yz*7.);
  o=vec4((exp(-big.x*24.)+.5*exp(-small.x*17.))/1.5,big.yz,1.);
}`;

  // clip plus kagune equals tiny picture
  const SCENE = HEAD + HASH + POSE + `
uniform sampler2D uVideo,uOver,uIce;
uniform vec2 uTarget,uSpan,uView;
uniform vec4 uVideoRect;
uniform float uSoft,uOpen,uReady,uFrost,uGrow,uBeat;
uniform vec4 uBurst;                              // where the big boom is
uniform vec2 uPulse,uPointer;                     // heartbeat inside the ice also you
out vec4 o;
float fade(vec2 q,vec4 r){
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;
  float a=1.;
  if(r.y>1.)a*=smoothstep(0.,.16,q.y);
  if(r.y+r.w<uView.y-1.)a*=1.-smoothstep(.80,1.,q.y);
  if(r.x>1.)a*=smoothstep(0.,.1,q.x);
  if(r.x+r.z<uView.x-1.)a*=1.-smoothstep(.9,1.,q.x);
  return a;
}
vec3 clip(vec2 p){vec2 q=(p-uVideoRect.xy)/uVideoRect.zw;return texture(uVideo,clamp(q,0.,1.)).rgb*fade(q,uVideoRect)*uReady;}
vec3 idle(vec2 p,vec2 uv){
  const vec3 L=vec3(.299,.587,.114);
  vec4 s=texture(uPlate,clamp(figureUv(p),0.,1.));
  float figure=clamp(s.a*2.-1.,0.,1.);
  vec2 q=roomUv(p);vec3 ice=vec3(0.);
  float away=length(p-uBurst.xy)/uView.y,ahead=smoothstep(-.06,.02,away-uBurst.z/uView.y);
  float still=uFrost*ahead,blood=uFrost*(1.-ahead);     // only he gets free everybody else stays frozen
  if(uFrost>.001){
    // time stops and ice comes from the edges
    vec2 m=min(p,uView-p)/uView.y;
    vec3 big=textureLod(uIce,p/uSpan,0.).rgb;
    float grown=still*smoothstep(0.,.09,uGrow*.86-min(m.x*.75,m.y)-.16*big.y)+blood;
    float line=big.x*1.5,heat=exp(-away*2.3)*uBeat;
    q+=(big.yz-.5)*.016*grown;
    ice=(vec3(.46,.66,.98)*line*(.16+.50*big.y)+vec3(.05,.08,.13)*big.z)*grown*still;
    if(blood>.001){
      // cold edges and warm blood in the cracks
      float ring=exp(-pow((away-uPulse.x)/.13,2.))*uPulse.y,touch=exp(-length(p-uPointer)/uView.y*6.5);
      vec3 vein=mix(vec3(.80,.035,.055),vec3(.20,.30,.52),smoothstep(.55,1.25,away+.25*big.y));
      ice+=blood*(vein*line*(.10+.34*big.y*big.y)+vec3(.040,.010,.018)*big.z+vec3(1.,.07,.06)*line*(ring*(.35+.6*big.z)+touch*.75)+vec3(.30,.01,.02)*(ring*.10+touch*.10)*big.y);
    }
    ice+=vec3(.8,.92,1.)*step(.9972,hash(floor(p/uView.y*170.)))*(.8*still+.45*blood);   // dust just hanging out
    ice+=vec3(1.,.06,.04)*heat*(line*1.5+.22)*(still+blood*.6);
  }
  vec4 r=textureLod(uPlate,clamp(q,0.,1.),2.2*max(still,blood));
  vec3 room=mix(r.rgb,vec3(.035,.035,.055),clamp(r.a*2.-1.,0.,1.));
  room=mix(room,mix(vec3(.60,.80,1.16),vec3(.86,.62,.74),blood)*dot(room,L),max(still,blood)*.92)*mix(1.,.5,uPose)+ice;
  // room goes dark coat stays visible
  vec3 him=s.rgb*(1.+uPose*.75*smoothstep(.30,.08,dot(s.rgb,L)));
  him=mix(him,him*vec3(.80,.90,1.08),still*.6)+vec3(.9,.05,.04)*uBeat*uFrost*smoothstep(.10,.30,abs((p.x-uVideoRect.x)/uVideoRect.z-.57))*.20;
  vec3 c=mix(room,him,figure);
  vec3 glow=(textureLod(uOver,uv,4.6).rgb*.6+textureLod(uOver,uv,6.4).rgb*1.1)*vec3(1.,.13,.18);
  float shown=mix(fade((p-uVideoRect.xy)/uVideoRect.zw,uVideoRect),fade((p-uPlateRect.xy)/uPlateRect.zw,uPlateRect),uOpen);
  return c*shown+glow*(.12+c*1.5);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uTarget,p=uv*uSpan;
  vec4 over=texture(uOver,uv);
  // the boom bends the picture
  vec2 d=p-uBurst.xy;float far=length(d),ring=uBurst.w*exp(-pow((far-uBurst.z)/(uView.y*.075),2.));
  p-=d/max(far,1.)*ring*uView.y*.05;
  // zero is clip one is idle picture nobody will notice
  vec3 base=uSoft<=0.?clip(p):uSoft>=1.?idle(p,uv):mix(clip(p),idle(p,uv),uSoft);
  base+=ring*(vec3(1.,.16,.10)*(.10+.75*dot(base,vec3(.4)))+vec3(.10,.02,.02));
  o=vec4(base*(1.-over.a)+over.rgb,1.);
}`;

  // find the letter that looks the most like it
  const CELLS = HEAD + HASH + `
uniform sampler2D uScene,uFeatures,uPrevious;
uniform vec2 uGrid;
uniform float uFull,uScramble,uTime;
uniform int uTurn;
layout(location=0)out vec4 oInk;
layout(location=1)out vec4 oBack;
const vec3 L=vec3(.299,.587,.114);
const float TONE=60.;
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy),at=cell*ivec2(${SUB_X},${SUB_Y});
  float soft=dot(textureLod(uScene,(vec2(cell)+.5)/uGrid,3.6).rgb,L);
  vec4 t[8];vec4 sum=vec4(0.);float level=0.;
  for(int i=0;i<${SUB_X * SUB_Y};i++){
    vec4 s=texelFetch(uScene,at+ivec2(i%${SUB_X},i/${SUB_X}),0);
    sum+=s;
    float l=dot(s.rgb,L);
    l=clamp(l+.9*(l-soft),0.,1.);
    l=pow(clamp((l-.025)/.855,0.,1.),.62);
    level+=l;
    t[i>>2][i&3]=l*uFull;
  }
  sum/=${SUB_X * SUB_Y}.;level/=${SUB_X * SUB_Y}.;
  float mean=level*uFull,best=1e9,kept=1e9,taste=hash(vec2(cell)*1.37+.5);int glyph=0;
  int before=int(texelFetch(uPrevious,cell,0).a*255.+.5);
  // gpu is tired so cells take turns
  bool wait=((cell.x>>3)+(cell.y>>3)+uTurn&1)==1&&(before>0||level<.03);
  if(wait)glyph=before;
  else for(int g=0;g<${GLYPHS};g++){
    float d=0.;
    for(int i=0;i<7;i++)d+=dot(t[i],texelFetch(uFeatures,ivec2(i,g),0));
    vec4 f=texelFetch(uFeatures,ivec2(7,g),0);
    d+=dot(t[7].xy,f.xy);
    // similar letters take turns so it looks random
    float cost=f.w-2.*d+TONE*(mean-f.z)*(mean-f.z)+.42*fract(float(g)*.6180340+taste);
    if(cost<best){best=cost;glyph=g;}
    if(g==before)kept=cost;
  }
  if(!wait&&kept-best<.05)glyph=before;
  if(level>.03&&hash(vec2(cell)+floor(uTime*24.)*.731)<uScramble)glyph=1+int(hash(vec2(cell.yx)+floor(uTime*24.)*.417)*93.);
  vec3 col=sum.rgb;float grey=dot(col,vec3(1./3.));
  col=max(grey+(col-grey)*1.5,0.);
  col/=max(max(col.r,max(col.g,col.b)),.02);
  oInk=vec4(col*(.30+.70*pow(level,.75)),float(glyph)/255.);
  oBack=vec4(col*level*.24,sum.a);
}`;

  // kagune meat
  const KAGUNE_V = HEAD + `
layout(location=0)in vec2 aPos;layout(location=1)in vec2 aUv;layout(location=2)in vec2 aTangent;layout(location=3)in vec4 aInfo;
uniform vec2 uSpan;
out vec2 vUv,vTangent;out vec4 vInfo;
void main(){vUv=aUv;vTangent=aTangent;vInfo=aInfo;gl_Position=vec4(aPos/uSpan*2.-1.,0.,1.);}`;
  const KAGUNE_F = HEAD + HASH + POSE + `
uniform sampler2D uAtlas;
uniform vec2 uPixel;
in vec2 vUv,vTangent;in vec4 vInfo;
out vec4 o;
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// holes burn through it
float ash(vec2 p,float burn,inout vec3 c){
  if(burn<=0.)return 1.;
  float n=noise(p*1.1)*.42+noise(p*2.7+5.)*.33+noise(p*7.3+9.)*.25,e=(n-.18)/.64-burn*1.16+.08;
  c=mix(c,c*vec3(.30,.16,.16),smoothstep(0.,.45,burn));
  c+=(vec3(1.,.20,.05)*exp(-max(e,0.)*13.)+vec3(1.,.72,.42)*exp(-max(e,0.)*42.))*smoothstep(0.,.1,burn);
  return smoothstep(0.,.02,e);
}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.13+7.1)*.29+noise(p*4.31+3.7)*.16;}
void main(){
  float s=vUv.x,v=vUv.y,kind=vInfo.y,heat=vInfo.z,burn=vInfo.w;
  if(kind>4.5){                                   // letters it falls apart into
    int g=int(vInfo.x+.5);
    float m=texture(uAtlas,(vec2(g%16,g/16)+clamp(vUv*.5+.5,.02,.98))/vec2(16.,6.)).r;
    vec3 c=mix(vec3(.42,.02,.03),mix(vec3(1.,.16,.07),vec3(1.,.72,.50),smoothstep(.75,1.,heat)),smoothstep(0.,.55,heat));
    float a=m*smoothstep(0.,.25,heat);
    o=vec4(c*a,a*.75);return;
  }
  if(kind>3.5){                                   // shell crumbs still hot
    float rim=1.-min(v+1.,(1.-v-2.*abs(s))/2.236)/.62,a=smoothstep(0.,.3,heat);
    o=vec4(mix(vec3(.055,.012,.030),vec3(1.,.24,.07)*1.1,smoothstep(.35,1.,rim)*heat),1.)*a;return;
  }
  if(kind>2.5){                                   // sparks
    float a=exp(-dot(vUv,vUv)*3.5)*heat*smoothstep(1.,.7,length(vUv));
    o=vec4(vec3(1.,.27,.12)*a,a*.6);return;
  }
  // behind him so you cant see it
  float seen=1.;
  if(vInfo.x>.004)seen=1.-vInfo.x*clamp(texture(uPlate,clamp(figureUv(gl_FragCoord.xy*uPixel),0.,1.)).a*2.-1.,0.,1.);
  if(kind>.2&&kind<.4){float a=1.-abs(v);o=vec4(vec3(.62,.035,.03)*a*a*heat*(1.-burn)*smoothstep(0.,3.,s),0.);return;}
  if(kind<.5){                                    // shadow
    float a=1.-smoothstep(.45,1.,abs(v));
    o=vec4(0.,0.,0.,a*a*heat*smoothstep(0.,2.5,s)*(1.-burn)*seen);return;
  }
  float cover=clamp((1.-abs(v))/max(fwidth(v),1e-4)*1.2,0.,1.)*seen;
  vec2 t=normalize(vTangent);
  vec3 side=vec3(-t.y,t.x,0.),front=vec3(t,0.);
  float up=sqrt(max(0.,1.-v*v));
  vec3 key=normalize(vec3(-.45,-.75,.62)),window=normalize(vec3(.86,-.30,.38));
  if(kind>1.5){                                   // legs thin and shiny
    vec3 n=normalize(side*v+vec3(0.,0.,up*.9));
    float grain=noise(vec2(s*30.,v*3.));
    vec3 c=mix(vec3(.085,.020,.075),vec3(.030,.008,.035),s);
    c*=.35+1.1*max(dot(n,key),0.)+.5*max(dot(n,window),0.);
    c+=vec3(.95,.80,1.)*pow(max(dot(reflect(-key,n),vec3(0.,0.,1.)),0.),22.)*(.5+.4*grain);
    c+=vec3(.74,.16,.80)*pow(1.-up,2.2)*(kind<2.1?.9:.55);
    c+=vec3(.95,.07,.04)*smoothstep(.34,0.,s)*(.35+.4*heat);
    cover*=ash(vec2(s*5.,v*1.3)+vInfo.xy,burn,c);
    o=vec4(c,1.)*cover;return;
  }
  float seed=(kind-1.)*170.,flow=uTime*.35;
  float plate=s+.46*v*v-.16*v,f=fract(plate),id=floor(plate);
  float point=1.-smoothstep(2.2,4.2,s);           // the tip is one big needle
  // plates stacked like roof tiles
  float lift=mix(smoothstep(0.,.16,f)*.5-.62*smoothstep(.55,1.,f),0.,point);
  float dents=fbm(vec2(plate*5.+seed,v*6.))-.5;
  vec3 n=normalize(side*(v+dents*.22)+front*(lift+dents*.25)+vec3(0.,0.,up+.05));
  // shell on top raw meat below yummy
  float teeth=-.02+.62*abs(fract(plate*1.+.18)-.5)+.12*(noise(vec2(plate*9.+seed,1.))-.5);
  float shell=max(1.-smoothstep(teeth-.03,teeth+.03,v),point);
  float lit=max(dot(n,key),0.),fill=max(dot(n,window),0.);
  vec3 horn=vec3(.060,.020,.045)*(.30+1.25*lit+.7*fill)*(.75+.5*fbm(vec2(plate*16.+seed,v*11.)));
  float gloss=pow(max(dot(reflect(-key,n),vec3(0.,0.,1.)),0.),16.),sharp=pow(max(dot(reflect(-key,n),vec3(0.,0.,1.)),0.),70.);
  horn+=vec3(.50,.36,.58)*gloss*.42+vec3(1.,.93,1.)*sharp*.65;
  horn+=vec3(.25,.34,.62)*pow(max(dot(reflect(-window,n),vec3(0.,0.,1.)),0.),10.)*.35;
  horn+=vec3(.62,.13,.70)*(smoothstep(.10,.0,f)*.55*(1.-point)+pow(1.-up,2.)*(v<0.?.95:.35));
  float web=fbm(vec2(plate*3.4+seed,v*4.-flow)+fbm(vec2(plate*6.-flow,v*5.+seed))*1.4);
  float vein=pow(1.-abs(web*2.-1.),7.);
  float beat=.72+.28*sin(uTime*2.7+s*.55+seed);
  vec3 flesh=mix(vec3(.030,.002,.004),vec3(.46,.022,.016),smoothstep(.30,.72,web))*(.45+.85*up);
  flesh+=vec3(1.,.13,.05)*vein*(.55+.5*heat)*beat+vec3(1.,.42,.20)*smoothstep(.70,.80,web)*.5*beat;
  flesh+=vec3(1.,.8,.75)*pow(max(dot(reflect(-key,normalize(n+dents*.5)),vec3(0.,0.,1.)),0.),30.)*.22;
  vec3 c=mix(flesh,horn,shell);
  c*=mix(.30+.70*smoothstep(0.,.13,f),1.,point);  // dark line under the plate
  c*=1.-.55*smoothstep(.0,.08,v-teeth)*(1.-smoothstep(.08,.24,v-teeth))*(1.-point);
  // seams on fire
  float third=mod(id,3.);
  float seam=third<.5?f:(third>1.5?f-1.:9.);
  float ragged=(noise(vec2(v*7.+seed,id))-.5)*.10;
  float d=abs(seam-.13+v*.12+ragged)-.19;
  float band=(1.-smoothstep(-.03,.03,d))*(1.-point);
  float speck=smoothstep(.60,.76,noise(vec2(plate*15.+seed,v*13.-flow*3.)));
  vec3 fire=mix(vec3(.96,.055,.035),vec3(1.,.50,.36),speck*.75)*(.72+.45*up)*(.80+.25*beat+.25*heat);
  c=mix(c,fire,band);
  c+=vec3(1.,.07,.03)*exp(-max(d,0.)*9.)*(1.-band)*(1.-point)*.34*beat;
  c*=.52+.48*up;
  cover*=ash(vec2(plate*1.5+seed,v*1.9),burn,c);
  o=vec4(c,1.)*cover;
}`;

  // letters to pixels
  const DRAW = HEAD + HASH + `
uniform sampler2D uInk,uBack,uAtlas,uReal,uScene;
uniform vec2 uGrid;
uniform ivec2 uCell;
uniform vec2 uSpan;
uniform float uFlip,uSolid,uRatio,uFree;
out vec4 o;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  if(uFlip>0.)p.y=int(uFlip)-1-p.y;
  ivec2 c=p/uCell;
  vec4 ink=texelFetch(uInk,c,0),back=texelFetch(uBack,c,0),real=textureLod(uReal,(vec2(p)+.5)/uRatio/uSpan,0.);
  int g=int(ink.a*255.+.5);
  float m=texelFetch(uAtlas,ivec2(g%16,g/16)*uCell+p-c*uCell,0).r;
  // letter borrows its color from the picture behind
  const vec3 L=vec3(.299,.587,.114);
  vec2 at=(vec2(p)+.5)/(uGrid*vec2(uCell));
  vec3 pic=textureLod(uScene,at,0.).rgb;
  float level=dot(pic,L),edge=level-dot(textureLod(uScene,at,2.6).rgb,L);
  pic*=clamp(1.+1.5*edge/(level+.06),.25,1.7);    // sharp lines
  float grey=dot(pic,vec3(1./3.)),light=pow(clamp((dot(pic,L)-.018)/.86,0.,1.),.66);
  pic=max(grey+(pic-grey)*1.45,0.);
  vec3 sharp=pic/max(max(pic.r,max(pic.g,pic.b)),.02)*(.12+.95*light);
  vec3 letter=mix(ink.rgb,sharp,.82);
  vec3 text=mix(back.rgb*.25+pic*.34,letter,m);
  vec3 body=real.rgb*.66+letter*m*(.56*real.a);
  if(uSolid>0.)o=vec4(text*(1.-real.a)+body,1.);
  else o=mix(vec4(body,real.a),real,step(hash(vec2(c)*.713),uFree));   // outside its meat not letters
}`;

  // thicc glass
  const GLASS_V = HEAD + `
layout(location=0)in vec3 aPos;layout(location=1)in vec2 aCenter;layout(location=2)in vec4 aRandom;
layout(location=3)in vec3 aEdge;layout(location=4)in vec3 aNormal;layout(location=5)in vec2 aBevel;
uniform vec2 uView,uImpact;
uniform float uCrack,uFall,uHit,uStrain,uShadow;
out vec2 vUv,vBevel;out vec3 vWorld,vNormal;out vec4 vRandom;
out float vEdge,vLine,vCracked,vAlpha,vClear,vSide,vKind;
void main(){
  vec4 r=aRandom;float kind=aEdge.z;
  vec2 away=aCenter-uImpact;float dist=length(away);vec2 dir=away/max(dist,1.);
  float near=exp(-dist/(uView.y*.42)),unit=uView.y/1080.;
  vCracked=kind>.5?1.:1.-smoothstep(uCrack-110.*unit,uCrack,dist+(r.w-.5)*150.*unit);
  float t;
  vec3 drift;
  if(kind<.5){                                    // close pieces fly far pieces just give up
    t=max(0.,uFall-(1.-near)*(.03+.34*r.w*r.w)-dist*.00010/unit);
    drift=vec3(dir*(near*(420.+900.*r.y)+30.*r.y),near*(500.+1300.*r.x)+60.*r.x);
  }else if(kind<1.5){t=max(0.,uHit);drift=vec3(dir*(200.+1100.*r.y)+vec2(0.,-420.*r.z),900.*r.x);}
  else{t=max(0.,uFall-dist*.00012/unit);drift=vec3(dir*(120.+900.*r.y*(.3+near))+(r.zw-.5)*420.+vec2(0.,-260.*r.z),1100.*r.x);}
  drift*=unit;
  vec3 axis=normalize(mix(vec3(1.,(r.y-.5)*.7,(r.z-.5)*.5),r.xyz-.5,clamp(near+.25+step(.5,kind),0.,1.))+1e-4);
  float angle=t*(r.y*2.-1.)*(1.6+7.*near+(kind>.5?16.:0.))*(1.+t)+vCracked*(r.z-.5)*(.010+.045*uStrain)*(1.-step(.5,kind));
  float ca=cos(angle),sa=sin(angle);
  vec3 local=vec3(aPos.xy-aCenter,aPos.z);
  if(kind>.5&&t<=0.)local=vec3(0.);
  local=local*ca+cross(axis,local)*sa+axis*dot(axis,local)*(1.-ca);
  vNormal=aNormal*ca+cross(axis,aNormal)*sa+axis*dot(axis,aNormal)*(1.-ca);
  vec3 bevel=vec3(aBevel,0.);vBevel=(bevel*ca+cross(axis,bevel)*sa+axis*dot(axis,bevel)*(1.-ca)).xy;
  float slow=(1.-exp(-1.3*t))/1.3;
  vec3 world=vec3(aCenter+drift.xy*slow+vec2(0.,1250.*unit*t*t*(.8+.4*r.z)),drift.z*slow+(kind<.5?vCracked*(r.x-.5)*9.*uStrain:0.))+local;
  if(uShadow>0.)world.xy+=vec2(16.,30.)*unit+max(world.z,0.)*vec2(.05,.09);
  float w=1.-world.z/(1300.*unit),keep=smoothstep(.10,.34,w);
  w=max(w,.08);
  vec2 centre=uView*.5,ndc=(world.xy-centre)/centre;
  gl_Position=vec4(ndc.x,-ndc.y,w-.05,w);
  vWorld=vec3(world.xy-centre,world.z);vUv=aPos.xy/uView;vRandom=r;
  vEdge=aEdge.x;vLine=aEdge.y;vKind=kind;vSide=1.-abs(aNormal.z);
  vClear=kind>.5?1.:smoothstep(.02,.62,t);
  vAlpha=keep*(1.-smoothstep(kind>.5?.9:1.25,kind>.5?1.5:1.9,t));
}`;
  const GLASS_F = HEAD + HASH + `
uniform sampler2D uPicture;
uniform vec2 uView,uImpact;
uniform float uFlash,uRatio,uShadow;
in vec2 vUv,vBevel;in vec3 vWorld,vNormal;in vec4 vRandom;
in float vEdge,vLine,vCracked,vAlpha,vClear,vSide,vKind;
out vec4 o;
vec3 room(vec3 r){                                // fake reflections windows and red stuff
  float bars=smoothstep(.10,.16,abs(fract(r.x*3.1+.15)-.5));
  float panes=smoothstep(.02,.16,r.x)*(1.-smoothstep(.80,.96,r.x))*smoothstep(.34,.18,r.y)*smoothstep(-.80,-.62,r.y);
  vec3 c=vec3(1.45,1.62,2.0)*panes*bars;
  c+=vec3(1.5,1.5,1.55)*smoothstep(.62,.86,-r.y);
  c+=vec3(.9,.07,.05)*smoothstep(-.05,-.7,r.x)*.8;
  return c+vec3(.045,.055,.075)*(1.-r.y);
}
void main(){
  if(uShadow>0.){o=vec4(0.,0.,0.,.20*vAlpha*(.4+.6*vClear));return;}
  float unit=uView.y/1080.;
  vec3 eye=normalize(vec3(0.,0.,1300.*unit)-vWorld),n=normalize(vNormal);
  if(dot(n,eye)<0.)n=-n;
  float px=(1.-vEdge)/max(length(vec2(dFdx(vEdge),dFdy(vEdge))),1e-5)/uRatio;
  float flat_=(1.-vSide)*step(vKind,.5);
  float cut=exp(-px/(3.2*unit))*vCracked*flat_;
  vec3 nb=normalize(n+vec3(vBevel,0.)*cut*(.55+.9*vLine)+vec3(vRandom.xy-.5,0.)*.035*vCracked);
  vec3 mirror=reflect(-eye,nb);
  float facing=max(dot(nb,eye),0.),fresnel=.045+.955*pow(1.-facing,5.);
  // picture behind but bent like a spoon
  vec2 bend=(vRandom.zw-.5)*.011*vCracked+nb.xy*.016*vCracked,split=vBevel*cut*.010;
  vec3 picture=vec3(texture(uPicture,vUv+bend+split).r,texture(uPicture,vUv+bend).g,texture(uPicture,vUv+bend-split).b);
  if(vKind>.5)picture=vec3(0.);
  float solid=mix(1.,.10,vClear);
  vec3 c=picture*mix(1.,.55,vClear);
  float alpha=solid;
  vec3 shine=room(mirror)*(fresnel*1.5+.035*vCracked);
  shine+=vec3(1.,.98,.95)*pow(max(dot(mirror,normalize(vec3(-.35,-.62,.70))),0.),260.)*1.6*vCracked;
  // cracks have a bright side and a sad side
  float width=(.35+1.15*vLine)*unit,line=(1.-smoothstep(width*.5,width*.5+.9/uRatio,px))*vCracked*flat_;
  float toward=dot(normalize(vBevel+1e-5),normalize(vec2(-.5,-.85)));
  c*=1.-.75*cut*smoothstep(.2,-.6,toward)*vLine;
  shine+=vec3(.88,.96,1.)*line*(.10+.75*vLine)*(.45+.55*smoothstep(-.5,.8,toward));
  shine+=vec3(.55,.80,.85)*cut*smoothstep(-.1,.9,toward)*.30*vLine;
  // glass powder where it hit
  vec2 q=vUv*uView-uImpact;float near=length(q)/unit,a=atan(q.y,q.x);
  if(flat_>0.&&vCracked>0.){
    float grit=hash(floor(q*uRatio/1.5)),hair=pow(1.-abs(fract(a*7.3+hash(vec2(floor(near/16.),2.))*.6)*2.-1.),24.);
    shine+=vec3(.9,.96,1.)*(step(.55,grit)*exp(-near/20.)*.9+hair*exp(-near/75.)*.5*step(.3,hash(vec2(floor(a*7.3),floor(near/16.)))))*(1.-.6*vClear);
  }
  shine+=vec3(1.,.72,.66)*uFlash*exp(-near/190.)*flat_;
  if(vSide>.5){                                   // the cut edge green and fancy
    float glow=.30+.70*abs(n.x*.35-n.y*.9);
    c=vec3(.10,.25,.24)*glow;alpha=.72;
    shine+=vec3(.42,.78,.76)*glow*(.25+.75*hash(vec2(floor(vRandom.x*90.),floor(vUv.x*uView.x/9.))))*.50+room(mirror)*.16;
  }
  if(vKind>.5){alpha=.22;shine=room(mirror)*(fresnel+.35)+vec3(.5,.62,.65)*.22+vec3(1.)*pow(max(mirror.z*.4-mirror.y*.9,0.),9.)*1.3;}
  c+=vec3(.010,.026,.024)*vClear*flat_;
  alpha=clamp(alpha+dot(shine,vec3(.30))*vClear,0.,1.);
  o=vec4(c*mix(1.,solid,vClear*step(vSide,.5))+shine,alpha)*vAlpha;
}`;

  // give everything to the gpu and pray
  function programsFrom(sources) {
    const started = Object.entries(sources).map(([name, [vertex, fragment]]) => {
      const p = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(p, shader);
        return shader;
      });
      gl.linkProgram(p);
      return [name, p, shaders];
    });
    return Object.fromEntries(started.map(([name, p, shaders]) => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + (gl.getProgramInfoLog(p) || '') + shaders.map(shader => gl.getShaderInfoLog(shader) || '').join(''));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name: uniform } = gl.getActiveUniform(p, i);
        u[uniform] = gl.getUniformLocation(p, uniform);
      }
      return [name, { p, u }];
    }));
  }

  function texture(min, mag = min) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return t;
  }

  function sized(t, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  function target(...attachments) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    attachments.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(attachments.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  }

  function setupGL() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); skip(); });
    gl.getExtension('KHR_parallel_shader_compile');
    programs = programsFrom({ ice: [FULL, ICE], scene: [FULL, SCENE], cells: [FULL, CELLS], kagune: [KAGUNE_V, KAGUNE_F], draw: [FULL, DRAW], glass: [GLASS_V, GLASS_F] });
    quad = gl.createVertexArray();
    meshVao = gl.createVertexArray();
    meshBuffer = gl.createBuffer();
    gl.bindVertexArray(meshVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
    [[2, 0], [2, 2], [2, 4], [4, 6]].forEach(([size, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
    });
    gl.bindVertexArray(quad);
    const N = gl.NEAREST, B = gl.LINEAR;
    textures = {
      video: texture(B), plate: texture(gl.LINEAR_MIPMAP_LINEAR, B), over: texture(gl.LINEAR_MIPMAP_LINEAR, B), scene: texture(gl.LINEAR_MIPMAP_LINEAR, B),
      features: texture(N), atlas: texture(N), ink: [texture(N), texture(N)], back: texture(N), picture: texture(B), ice: texture(B)
    };
    targets = { over: target(textures.over), scene: target(textures.scene), cells: textures.ink.map(ink => target(ink, textures.back)), picture: target(textures.picture), ice: target(textures.ice) };
    return true;
  }

  // letter factory

  function buildGlyphs() {
    const c = document.createElement('canvas');
    c.width = cellW * 16;
    c.height = cellH * 6;
    const ink = c.getContext('2d', { willReadFrequently: true });
    const family = "Consolas,'Cascadia Mono',Menlo,'DejaVu Sans Mono',monospace";
    ink.font = `bold 100px ${family}`;
    const m = ink.measureText('M');
    const ascent = m.fontBoundingBoxAscent ?? 78, descent = m.fontBoundingBoxDescent ?? 22;
    const size = Math.min((cellW + .4) / m.width, (cellH * 1.1) / (ascent + descent)) * 100;
    ink.fillStyle = '#000';
    ink.fillRect(0, 0, c.width, c.height);
    ink.font = `bold ${size}px ${family}`;
    ink.fillStyle = '#fff';
    ink.textAlign = 'center';
    const baseline = (cellH - (ascent + descent) * size / 100) / 2 + ascent * size / 100;
    for (let g = 0; g < GLYPHS; g++) {
      const x = (g % 16) * cellW, y = (g >> 4) * cellH;
      ink.save();
      ink.beginPath();
      ink.rect(x, y, cellW, cellH);
      ink.clip();
      ink.fillText(String.fromCharCode(32 + g), x + cellW / 2, y + baseline);
      ink.restore();
    }
    const { data } = ink.getImageData(0, 0, c.width, c.height);
    const table = new Float32Array(GLYPHS * 32), means = [];
    for (let g = 0; g < GLYPHS; g++) {
      const box = new Float32Array(SUB_X * SUB_Y), weight = new Float32Array(SUB_X * SUB_Y);
      for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
        const value = data[(((g >> 4) * cellH + y) * c.width + (g % 16) * cellW + x) * 4] / 255;
        // blur it a bit so almost counts as yes
        for (const [dx, dy, w] of [[0, 0, .5], [-.8, 0, .125], [.8, 0, .125], [0, -.8, .125], [0, .8, .125]]) {
          const sx = clamp(Math.floor((x + .5 + dx) / cellW * SUB_X), 0, SUB_X - 1), sy = clamp(Math.floor((y + .5 + dy) / cellH * SUB_Y), 0, SUB_Y - 1);
          box[sy * SUB_X + sx] += value * w;
          weight[sy * SUB_X + sx] += w;
        }
      }
      let mean = 0, square = 0;
      box.forEach((v, i) => { v /= weight[i] || 1; table[g * 32 + i] = v; mean += v / box.length; square += v * v; });
      table[g * 32 + 30] = mean;
      // no quotes in flat places they look weird
      table[g * 32 + 31] = square + ('?^`"\'0123456789'.includes(String.fromCharCode(32 + g)) ? .12 : 0);
      means.push(mean);
    }
    featureFull = means.sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b) / 4 * 1.12;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, textures.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.bindTexture(gl.TEXTURE_2D, textures.features);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 8, GLYPHS, 0, gl.RGBA, gl.FLOAT, table);
  }

  // fit the screen

  function resize() {
    if (disposed || released) return;
    W = innerWidth;
    H = innerHeight;
    const dpr = devicePixelRatio || 1;
    ratio = Math.min(dpr, 2);
    const css = clamp(Math.max(dpr >= 1.5 ? 3 : 5, W / 440) * cellScale, 3, 16);
    cellW = Math.max(5, Math.round(css * ratio));
    cellH = Math.round(cellW * 1.875);
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    cols = Math.ceil(canvas.width / cellW);
    rows = Math.ceil(canvas.height / cellH);
    spanX = cols * cellW / ratio;
    spanY = rows * cellH / ratio;
    const sharp = Math.min(1, overLimit / canvas.width);
    overW = Math.round(spanX * ratio * sharp);
    overH = Math.round(spanY * ratio * sharp);
    sized(textures.over, overW, overH);
    buildGlyphs();
    sized(textures.scene, cols * SUB_X, rows * SUB_Y);
    textures.ink.forEach(t => sized(t, cols, rows));
    sized(textures.back, cols, rows);
    sized(textures.picture, canvas.width, canvas.height);
    sized(textures.ice, cols * SUB_X, rows * SUB_Y);
    gl.bindVertexArray(quad);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.ice);
    gl.viewport(0, 0, cols * SUB_X, rows * SUB_Y);
    const u = use(programs.ice, {});
    gl.uniform2f(u.uTarget, cols * SUB_X, rows * SUB_Y);
    gl.uniform2f(u.uSpan, spanX, spanY);
    gl.uniform1f(u.uTall, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!pointer.seen) { pointer.x = W * .3; pointer.y = H * .42; }
    moveCamera(seconds());
    kagune.forEach(k => { k.nodes = null; });
  }

  // tall screens get fades
  function pictureRect(focus, zoom = 1) {
    const aspect = 16 / 9;
    let h = H, w = H * aspect;
    if (w < W) { w = W; h = W / aspect; }
    if (W / H < 1.2) { w = Math.min(w, W / .56); h = w / aspect; }
    w *= zoom;
    h *= zoom;
    const x = clamp(W / 2 - focus * w, W - w, 0);
    return [x, h >= H ? (H - h) / 2 : (H - h) * .42, w, h];
  }

  // one camera man for everything
  let frameRect = [0, 0, 1, 1], plateRect = [0, 0, 1, 1];
  const BEATS = [.42, 1];
  const heartbeat = t => t > HOLD ? 0 : BEATS.reduce((sum, at) => sum + (t > at ? smooth((t - at) / .06) * Math.exp(-(t - at) * 4.2) : 0), 0) + smooth((t - HOLD + .22) / .22) * 1.1;

  function moveCamera(now) {
    const from = pictureRect(.5), resting = state === 'load' || state === 'video';
    const travelled = resting ? 0 : 1 - Math.pow(1 - clamp((now - idleAt - HOLD) / PULL), 3);
    // camera creeps closer like a creep
    const t = now - idleAt, closer = resting ? 0 : .045 * smooth(t / HOLD) * (1 - travelled) + .012 * heartbeat(t);
    const cx = from[0] + from[2] * .56, cy = from[1] + from[3] * .45;
    from.splice(0, 4, cx + (from[0] - cx) * (1 + closer), cy + (from[1] - cy) * (1 + closer), from[2] * (1 + closer), from[3] * (1 + closer));
    const tall = W / H < 1.2, scale = tall ? .92 : .8, w = from[2] * scale, h = from[3] * scale;
    const to = [tall ? W * .5 - .56 * w : W * .635 - .56 * w, tall ? from[1] + from[3] * .14 : H - h + 5, w, h];
    frameRect = from.map((v, i) => lerp(v, to[i], travelled));
    frameRect[0] -= (pointer.x / W - .5) * 14 * travelled;
    frameRect[1] -= (pointer.y / H - .5) * 8 * travelled;
    const [x, y, fw, fh] = frameRect;
    plateRect = [x - FRAME.left * fw, y - FRAME.top * fh, FRAME.width * fw, FRAME.height * fh];
  }

  // kagune

  const baseWidth = () => clamp(Math.min(W, H) * .064, 24, 104);
  const profile = s => Math.pow(Math.max(0, 1 - Math.pow(s, 1.55)), .85) * (.9 + .1 * smooth(s * 4));   // fat at the start pointy at the end
  const FLOATS = 10;
  const mesh = { data: new Float32Array(FLOATS * 36000), count: 0 };
  // his outline roughly i tried
  const FIGURE = [[.29, 1.1], [.32, .85], [.4, .8], [.375, .66], [.36, .53], [.38, .43], [.4, .28], [.42, .17], [.46, .05], [.55, -.03], [.63, -.02], [.71, .06], [.77, .2], [.8, .42], [.77, .55], [.7, .62], [.7, .74], [.77, .84], [.82, 1.1]];

  // random wobble
  function drift(t, seed) {
    const i = Math.floor(t), f = smooth(t - i);
    return lerp(rnd(i, seed), rnd(i + 1, seed), f) * 2 - 1;
  }
  // wobble that never sleeps
  const sway = (t, seed) => (Math.sin(t + seed * 1.7) + .62 * Math.sin(t * 1.618 + seed * 2.9)) / 1.62;

  const inFrame = (u, v) => [frameRect[0] + u * frameRect[2], frameRect[1] + v * frameRect[3]];
  const upright = () => W / H < 1.2, stance = () => upright() ? UPRIGHT : WIDE;
  const anchor = index => inFrame(...stance().roots[index]);
  const sideOf = k => k.index ? 1 : -1;

  function insideFigure(x, y) {
    const u = (x - frameRect[0]) / frameRect[2], v = (y - frameRect[1]) / frameRect[3];
    let inside = false;
    for (let i = 0, j = FIGURE.length - 1; i < FIGURE.length; j = i++) {
      const [ax, ay] = FIGURE[i], [bx, by] = FIGURE[j];
      if ((ay > v) !== (by > v) && u < (bx - ax) * (v - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  }

  // kagune dont walk through him thats rude
  function around(k, x, y) {
    const side = sideOf(k), room = baseWidth() * 1.4, [cx, cy] = inFrame(.585, .33), a = .235 * frameRect[2] + room, b = .39 * frameRect[3] + room;
    const border = inFrame(side < 0 ? .30 : .80, 0)[0] + side * room, low = smooth((y - inFrame(0, .70)[1]) / (.2 * frameRect[3]));
    x = lerp(x, side < 0 ? Math.min(x, border) : Math.max(x, border), low);
    let dx = (x - cx) / a, dy = (y - cy) / b;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      dx += side * .55 * (1 - d);
      dy -= (upright() ? .9 : .45) * (1 - d);
      const l = Math.hypot(dx, dy) || 1;
      x = cx + dx / l * a;
      y = cy + dy / l * b;
    }
    return [x, y];
  }

  // they want your mouse
  const prey = now => {
    const wander = pointer.drift;
    return [lerp(pointer.x, inFrame(.57, 0)[0], wander * .45) + wander * sway(now * .52, 3) * W * .22, pointer.y + wander * sway(now * .44, 7) * H * .16];
  };

  function aim(k, now) {
    const near = Math.min(W, H), side = sideOf(k), seed = 3 + k.index * 5, [px, py] = prey(now);
    const [hx, hy] = around(k, px, py);
    // one hunts the other one helps
    const [ox, oy] = inFrame(...stance().home[k.index]), [wx, wy] = around(k, ox + (px - ox) * .5, oy + (py - oy) * .5), rest = inFrame(side < 0 ? .40 : .67, 0)[0], lead = smooth(k.lead), both = 1 - Math.abs(k.lead * 2 - 1);
    let x = lerp(side < 0 ? Math.min(wx, rest) : Math.max(wx, rest), hx + side * both * near * .06, lead) + sway(now * .83, seed) * near * lerp(.095, .02, lead);
    let y = lerp(wy, hy, lead) + sway(now * .71, seed + 2) * near * lerp(.08, .018, lead);
    // no space so they look down at you
    const beside = side < 0 ? inFrame(.30, 0)[0] : W - inFrame(.80, 0)[0];
    y = Math.min(y, lerp(inFrame(0, upright() ? .22 : .30)[1], H, smooth((beside / near - .3) / .3)));
    // dont choke yourself
    const [rx, ry] = anchor(k.index), d = Math.hypot(x - rx, y - ry) || 1, least = near * .6;
    if (d < least) { x = rx + (x - rx) / d * least; y = ry + (y - ry) / d * least; }
    const edge = baseWidth() * .7;
    return [clamp(x, edge, W - edge), clamp(y, edge * .6, H - edge * .6)];
  }

  const turnTo = (from, to) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

  // hit left then hit right
  const contact = k => [strike.x + k.order * sideOf(k) * Math.min(W, H) * .07, strike.y + k.order * Math.min(W, H) * .05];

  function sprout(k) {
    const [x, y] = anchor(k.index), [ox, oy] = stance().out[k.index];
    k.nodes = Array.from({ length: NODES }, () => ({ x, y, vx: 0, vy: 0, x0: x, y0: y, behind: 1 }));
    k.tip = { x: x + ox, y: y + oy, vx: 0, vy: 0 };
    k.heading = Math.atan2(oy, ox);
    k.phase ??= k.index * 2.6;
    k.head = k.nodes[NODES - 1];
    k.tense = 0;
    k.front = NODES;
  }

  // what does it want today
  function intent(k, t) {
    const near = Math.min(W, H), [rx, ry] = anchor(k.index), since = t - idleAt - HOLD, tip = k.tip;
    const will = { goal: aim(k, t), pin: null, pull: lerp(3.7, 4.6, k.lead), damp: .92, top: near * 2.2, body: 1, wave: 1, tempo: 1, look: 1, tense: 0 };
    k.grown = smooth((since + .16 - k.index * .07) / .7);
    // pop out like wings
    const over = 1 - smooth((since - .5 - k.index * .1) / 1.1);
    if (over > 0) {
      const [ex, ey] = inFrame(...stance().burst[k.index]);
      will.goal = [lerp(will.goal[0], ex, over), lerp(will.goal[1], ey, over)];
      will.pull = lerp(will.pull, 10, over);
      will.top = near * lerp(2.2, 6, over);
      will.body = lerp(1, 2.2, over);
      will.look = 1 - over;
    }
    if (state !== 'strike') return will;
    const hit = t - (strikeAt + COIL + LUNGE + k.order * GAP);
    will.look = 0;
    if (hit < -LUNGE) {                      // charge it like a spring
      const back = smooth((t - strikeAt) / (COIL * .75)), side = sideOf(k);
      const [bx, by] = around(k, lerp(strike.x, rx, .5) + side * near * .12, lerp(strike.y, ry, .35) - near * .24);
      will.goal = [lerp(will.goal[0], bx, back), lerp(will.goal[1], by, back)];
      will.pull = 13;
      will.top = near * 5;
      will.body = lerp(1, 2.4, back);
      will.wave = lerp(1, 1.9, back);
      k.from = [tip.x, tip.y];
    } else if (hit < 0) {                    // full send
      const u = Math.pow(clamp(1 + hit / LUNGE), 2.2), [fx, fy] = k.from || [tip.x, tip.y], [cx, cy] = contact(k);
      will.pin = [lerp(fx, cx, u), lerp(fy, cy, u)];
      will.body = 6;
      will.wave = .15;
      will.tense = u;
    } else {                                 // ouch then push harder
      const [cx, cy] = contact(k), l = Math.hypot(rx - cx, ry - cy) || 1, back = Math.sin(clamp(hit / .16) * Math.PI) * near * .05;
      will.pin = [cx + (rx - cx) / l * back + (Math.random() - .5) * 3, cy + (ry - cy) / l * back + (Math.random() - .5) * 3];
      will.body = 2.6;
      will.wave = 1.7;
      will.tempo = 4;
      will.tense = 1 - .35 * Math.exp(-hit * 9);
    }
    return will;
  }

  // one long curve from back to head
  function stepRooted(k, t, h) {
    const near = Math.min(W, H), will = intent(k, t), tip = k.tip, [rx, ry] = anchor(k.index), [ox, oy] = stance().out[k.index];
    if (will.pin) {
      const [x, y] = will.pin;
      tip.vx = (x - tip.x) / h; tip.vy = (y - tip.y) / h;
      tip.x = x; tip.y = y;
    } else {
      const w = will.pull;
      tip.vx += (w * w * (will.goal[0] - tip.x) - 2 * will.damp * w * tip.vx) * h;
      tip.vy += (w * w * (will.goal[1] - tip.y) - 2 * will.damp * w * tip.vy) * h;
      const v = Math.hypot(tip.vx, tip.vy);
      if (v > will.top) { tip.vx *= will.top / v; tip.vy *= will.top / v; }
      tip.x += tip.vx * h; tip.y += tip.vy * h;
    }
    // too close so scorpion mode
    const close = will.pin || upright() ? 0 : k.grown * smooth((near * 1.0 - Math.hypot(tip.x - rx, tip.y - ry)) / (near * .42));
    // body follows the head like a train
    const long = near * .3, sx = rx + ox * near * .42, sy = Math.min(ry + oy * near * .42, tip.y + near * .5) - near * (upright() ? .1 : .16 + .42 * close);
    const tx = tip.x - sx, ty = tip.y - sy, off = turnTo(k.heading, Math.atan2(ty, tx));
    k.heading += clamp((Math.cos(k.heading) * tip.vy - Math.sin(k.heading) * tip.vx) / long, -7, 7) * h;
    k.heading += off * (1 - Math.exp(-h * (2.2 + 2.6 * Math.abs(off)))) * clamp(Math.hypot(tx, ty) / (near * .3));
    let hx = Math.cos(k.heading), hy = Math.sin(k.heading);
    if (will.look > 0) {                     // head looks at you hi
      const px = pointer.x - tip.x, py = pointer.y - tip.y, d = Math.max(Math.hypot(px, py), near * .16);
      hx += px / d * .85 * will.look; hy += py / d * .85 * will.look;
      const l = Math.max(Math.hypot(hx, hy), .3);
      hx /= l; hy /= l;
    }

    // swings around him to reach the other side
    const across = state === 'strike' ? smooth(-sideOf(k) * (tip.x - rx) / (near * .6)) : 0;
    const reach = Math.hypot(tip.x - rx, tip.y - ry), a = reach * .46 + near * (.16 * close + .5 * across), b = reach * .34 + near * .26 * close, wall = baseWidth() * (upright() ? .4 : 1);
    const p1 = [rx + ox * a, ry + oy * a - near * (.14 * close + .10 * across)], p2 = [clamp(tip.x - hx * b, wall, W - wall), tip.y - hy * b];
    const inside = clamp(p1[0], wall, W - wall);
    p1[1] -= Math.abs(p1[0] - inside) * .7;  // no space go up
    p1[0] = inside;
    const speed = Math.hypot(tip.vx, tip.vy) / near;
    k.phase += h * (1.05 + Math.min(speed, 2.5) * .9) * will.tempo;
    const swing = near * lerp(.052, .036, k.lead) * will.wave * Math.min(1, reach / (near * .8)), curve = [];
    for (let i = 0; i <= 44; i++) {
      const s = i / 44, q = 1 - s, c0 = q * q * q, c1 = 3 * q * q * s, c2 = 3 * q * s * s, c3 = s * s * s;
      const dx = q * q * (p1[0] - rx) + 2 * q * s * (p2[0] - p1[0]) + s * s * (tip.x - p2[0]), dy = q * q * (p1[1] - ry) + 2 * q * s * (p2[1] - p1[1]) + s * s * (tip.y - p2[1]), m = Math.hypot(dx, dy) || 1;
      const wave = swing * smooth(s * 2.6) * (1 - .8 * smooth((s - .66) / .34)) * (Math.sin(s * 6.2 - k.phase) + .38 * Math.sin(s * 11.3 - k.phase * 1.7 + 1.3));
      curve.push([c0 * rx + c1 * p1[0] + c2 * p2[0] + c3 * tip.x - dy / m * wave, c0 * ry + c1 * p1[1] + c2 * p2[1] + c3 * tip.y + dx / m * wave]);
    }
    const line = measurePath(curve), n = k.nodes, last = NODES - 1;
    k.length = line.total;
    k.tense = will.tense;
    // it has bones please dont fold it
    const place = n.map((_, i) => alongPath(line, line.total * i / last)), segment = line.total / last;
    let turned = Math.atan2(oy, ox), [x0, y0] = place[0];
    for (let i = 1; i <= last; i++) {
      const [x, y] = place[i], most = segment / (baseWidth() * 1.8 * Math.max(profile(i / last), .3));
      turned += clamp(turnTo(turned, Math.atan2(y - y0, x - x0)), -most, most);
      [x0, y0] = place[i];
      place[i] = [place[i - 1][0] + Math.cos(turned) * segment, place[i - 1][1] + Math.sin(turned) * segment];
    }
    const missX = tip.x - place[last][0], missY = tip.y - place[last][1], fix = will.pin ? 1 : .8 * Math.min(1, near * .1 / (Math.hypot(missX, missY) || 1));
    place.forEach((p, i) => { const s = i / last, part = s * s * fix; p[0] += missX * part; p[1] += missY * part; });
    for (let i = 0; i <= last; i++) {
      const p = n[i], s = i / last, [x, y] = place[i];
      const w = (s < .4 ? lerp(22, 8.5, smooth(s / .4)) : lerp(8.5, 26, smooth((s - .4) / .6))) * will.body;
      if (will.pin && i === last) { p.x = x; p.y = y; p.vx = tip.vx; p.vy = tip.vy; continue; }
      p.vx += (w * w * (x - p.x) - 1.75 * w * p.vx) * h;
      p.vy += (w * w * (y - p.y) - 1.75 * w * p.vy) * h;
      p.x += p.vx * h;
      p.y += p.vy * h;
    }
    k.head = n[last];
  }

  // ripped off so now its a heavy rope
  function stepLoose(k, t, h) {
    const near = Math.min(W, H), u = near / 1000, n = k.nodes, last = NODES - 1;
    const since = t - breakAt, limp = smooth((since - .8) / .45), turn = k.exit.angle + k.exit.side * since * 2.7, radius = near * lerp(.3, .62, smooth(since / .7));
    const goal = [clamp(strike.x + Math.cos(turn) * radius * 1.25, W * .1, W * .9), clamp(strike.y + Math.sin(turn) * radius, H * .2, H * .62)];
    const held = since < .06, grip = 9 * (1 - limp), wave = lerp(1.5, .15, limp), gravity = lerp(.05, .6, limp), [rx, ry] = anchor(k.index);
    k.length += (Math.max(near * 1.75, k.exit.length * 1.12) - k.length) * (1 - Math.exp(-h * 4.5));
    k.tense = 0;
    const segment = Math.max(.4, k.length / last), fade = Math.exp(-h * lerp(1.1, 2.2, limp)), sideways = Math.exp(-h * 2.2), limit = near * 9;
    for (let i = 0; i <= last; i++) {
      const p = n[i], s = i / last, a = n[Math.max(0, i - 1)], b = n[Math.min(last, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
      let ax = drift(t * .8 + i * .11, 31 + k.index) * 230 * u, ay = drift(t * .7 + i * .13, 41 + k.index) * 230 * u + gravity * 1000 * u * (.3 + .7 * s);
      const neck = 1 - (last - i) / 8;
      if (neck > 0) {
        const dx = goal[0] - n[last].x, dy = goal[1] - n[last].y, d = Math.hypot(dx, dy) || 1, speed = Math.min(d * 3.6, near * 3.6), pull = neck * grip;
        ax += (dx / d * speed - p.vx) * pull;
        ay += (dy / d * speed - p.vy) * pull - gravity * 700 * u * neck;
      }
      p.vx = (p.vx + ax * h) * fade;
      p.vy = (p.vy + ay * h) * fade;
      const across = (p.vx * nx + p.vy * ny) * (1 - sideways);   // slides easy drags hard
      p.vx -= nx * across;
      p.vy -= ny * across;
      const v = Math.hypot(p.vx, p.vy);
      if (v > limit) { p.vx *= limit / v; p.vy *= limit / v; }
      p.x0 = p.x;
      p.y0 = p.y;
      p.x += p.vx * h;
      p.y += p.vy * h;
    }
    for (let pass = 0; pass < 9; pass++) {
      if (held) { n[0].x = rx; n[0].y = ry; }
      for (let i = 1; i <= last; i++) {
        const a = n[i - 1], b = n[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3, heavy = i === last ? .35 : .5, off = (d - segment) / d;
        a.x += dx * off * (1 - heavy); a.y += dy * off * (1 - heavy);
        b.x -= dx * off * heavy; b.y -= dy * off * heavy;
      }
      for (let i = 1; i < last; i++) {
        const a = n[i - 1], b = n[i], c = n[i + 1], s = i / last, cx = c.x - a.x, cy = c.y - a.y;
        const bend = wave * (.085 * Math.sin(s * 8.4 - t * 2.2 + k.index * 2.4) + .04 * Math.sin(s * 15 - t * 3.7 + k.index)) * smooth(s * 5);
        const stiff = s < .3 ? lerp(.5, .2, s / .3) : lerp(.2, .34, (s - .3) / .7);
        const mx = ((a.x + c.x) / 2 + cy * bend / 4 - b.x) * stiff, my = ((a.y + c.y) / 2 - cx * bend / 4 - b.y) * stiff;
        b.x += mx * .5; b.y += my * .5;
        a.x -= mx * .25; a.y -= my * .25;
        c.x -= mx * .25; c.y -= my * .25;
      }
    }
    for (const p of n) { p.vx = (p.x - p.x0) / h; p.vy = (p.y - p.y0) / h; }
    k.head = n[last];
  }

  function updateKagune(now, dt) {
    if (state !== 'strike' && state !== 'break') {
      const side = smooth((prey(now)[0] - inFrame(.57, 0)[0]) / (Math.min(W, H) * .5) + .5);
      kagune.forEach(k => { k.lead += ((k.index ? side : 1 - side) - k.lead) * (1 - Math.exp(-dt * 2.6)); });
      kagune.forEach(k => { k.order = k.lead >= kagune[1 - k.index].lead ? 0 : 1; });
      if (kagune[0].order === kagune[1].order) kagune[1].order = 1;
    }
    const steps = Math.max(1, Math.ceil(dt * 170)), h = dt / steps, step = state === 'break' ? stepLoose : stepRooted;
    kagune.forEach(k => { if (!k.nodes) sprout(k); });
    for (let i = 1; i <= steps; i++) kagune.forEach(k => step(k, now - dt + h * i, h));
    // stays behind him until punching time
    kagune.forEach(k => {
      if (state === 'idle') k.front = NODES;
      if (state === 'strike') { const first = k.nodes.findIndex((p, i) => i > 3 && !insideFigure(p.x, p.y)); if (first > 0) k.front = Math.min(k.front, first); }
      k.nodes.forEach((p, i) => { p.behind += ((state === 'break' || i >= k.front ? 0 : 1) - p.behind) * (1 - Math.exp(-dt * 14)); });
    });
  }

  function measurePath(path) {
    const lengths = [0];
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    return { path, lengths, total: lengths[lengths.length - 1] };
  }

  function smoothPath(points) {              // catmull rom sounds like a cat but its a curve
    const out = [], n = points.length;
    for (let i = 0; i < n - 1; i++) {
      const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(n - 1, i + 2)];
      for (let j = 0; j < 4; j++) {
        const t = j / 4, t2 = t * t, t3 = t2 * t;
        const at = o => .5 * (2 * b[o] + (c[o] - a[o]) * t + (2 * a[o] - 5 * b[o] + 4 * c[o] - d[o]) * t2 + (3 * b[o] - a[o] - 3 * c[o] + d[o]) * t3);
        out.push([at('x'), at('y')]);
      }
    }
    out.push([points[n - 1].x, points[n - 1].y]);
    return out;
  }

  function alongPath({ path, lengths, total }, d) {
    d = clamp(d, 0, total);
    let lo = 0, hi = lengths.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (lengths[mid] <= d) lo = mid; else hi = mid; }
    const t = (d - lengths[lo]) / (lengths[hi] - lengths[lo] || 1);
    return [lerp(path[lo][0], path[hi][0], t), lerp(path[lo][1], path[hi][1], t)];
  }

  // everybody exit to your own side
  function planExit(k) {
    const n = k.nodes, a = n[NODES - 6], b = n[NODES - 1];
    k.exit = { angle: Math.atan2(b.y - a.y, b.x - a.x), side: (k.index ? -1 : 1) * (strike.x > W / 2 ? -1 : 1), length: k.length };
    b.vx += Math.cos(k.exit.angle) * Math.min(W, H) * 3;
    b.vy += Math.sin(k.exit.angle) * Math.min(W, H) * 3;
  }

  function vertex(x, y, s, v, tx, ty, extra, kind, heat, burn) {
    const at = mesh.count * FLOATS, d = mesh.data;
    if (at + FLOATS > d.length) return;
    d[at] = x; d[at + 1] = y; d[at + 2] = s; d[at + 3] = v; d[at + 4] = tx; d[at + 5] = ty; d[at + 6] = extra; d[at + 7] = kind; d[at + 8] = heat; d[at + 9] = burn;
    mesh.count++;
  }

  // a ribbon that thinks its a body
  function ribbon(samples, kind, heat, widen = 1, ox = 0, oy = 0) {
    const put = (p, v) => vertex(p.x - p.ty * p.w * widen * v + ox, p.y + p.tx * p.w * widen * v + oy, p.s, v, p.tx, p.ty, p.behind, kind, heat, p.burn);
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      if (a.burn >= 1 && b.burn >= 1) continue;
      put(a, -1); put(a, 1); put(b, -1);
      put(b, -1); put(a, 1); put(b, 1);
    }
  }

  function tangents(list) {
    const n = list.length;
    list.forEach((p, i) => {
      const a = list[Math.max(0, i - 1)], b = list[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      p.tx = (b.x - a.x) / l;
      p.ty = (b.y - a.y) / l;
    });
    return list;
  }

  // count from the tip again trust me
  function drawBody(k, now) {
    const line = measurePath(smoothPath(k.nodes)), total = line.total, loose = state === 'break', since = now - breakAt;
    if (total < 20) return null;
    const near = Math.min(W, H), base = baseWidth() * lerp(.45, 1, k.grown) * (k.index ? .92 : 1);
    const volume = clamp(Math.pow(near * 1.1 / Math.max(total, 1), .3), .8, 1.22), close = loose ? smooth(since / .42) : 0, heat = loose || state === 'strike' ? 1 : pointer.heat;
    const body = [], step = clamp(total / 110, 4, 40);
    let s = 0;
    for (let d = total; ; d = Math.max(0, d - step)) {
      const [x, y] = alongPath(line, d), q = d / total;
      // breathe in breathe out roll a bit
      const w = Math.max(.3, base * volume * profile(q) * (1 + .03 * Math.sin(now * 1.6 - q * 5 + k.index) + k.tense * q * .75) * lerp(1, .85 + 1.75 * q, close));
      const burn = loose ? clamp((since - .78 - q * .72 - k.index * .1) / .58) : 0;
      body.push({ x, y, w, s, burn, behind: k.nodes[Math.round(q * (NODES - 1))].behind });
      if (d <= 0) break;
      s += Math.min(step, d) / Math.max(base * .3, w * .66);
    }
    body.reverse();
    tangents(body);
    ribbon(body, 0, loose ? .5 : .85, loose ? 1.5 : 1.32, loose ? 26 : 0, loose ? 44 : 6);   // shadow
    if (loose) ribbon(body, .3, .5 * close, 3.2);                                             // red glow

    const speed = Math.hypot(k.head.vx, k.head.vy), pace = .9 + clamp(speed / 900) * 5;
    k.stride = (k.stride || 0) + pace * Math.min(.034, now - (k.drawnAt || now));
    k.drawnAt = now;
    let next = Math.ceil(body[0].s);
    for (let i = 1; i < body.length; i++) {
      const p = body[i];
      if (p.s > next) continue;
      const id = next--;
      if (id < 4 || id % 2 || p.w < 5) continue;
      for (const flank of [-1, 1]) {
        // little legs doing the wave
        const swing = Math.sin(id * .62 + k.stride + (flank > 0 ? 1.4 : 0)) * .16 - clamp(speed / 1600) * .4, long = flank * (k.index ? -1 : 1) > 0 ? 1.12 : .84;
        const nx = -p.ty * flank, ny = p.tx * flank, point = (out, along) => [p.x + (nx * out + p.tx * along) * p.w, p.y + (ny * out + p.ty * along) * p.w];
        const a = point(.72, -.05), b = point(1.35 + .42 * long, -.32 + swing), c = point(1.05 + 1.2 * long, .95 + swing * 1.5), leg = [];
        for (let j = 0; j <= 9; j++) {
          const t = j / 9, q = 1 - t;
          leg.push({ x: q * q * a[0] + 2 * q * t * b[0] + t * t * c[0], y: q * q * a[1] + 2 * q * t * b[1] + t * t * c[1], w: p.w * .21 * Math.pow(q, .7) * (1 + .35 * Math.sin(Math.PI * t)) + .3, s: t, behind: p.behind, burn: clamp(p.burn * 1.25 + (p.burn > 0 ? t * .2 : 0)) });
        }
        ribbon(tangents(leg), flank > 0 ? 2 : 2.2, heat);
      }
    }
    ribbon(body, 1 + k.index * .1, heat);
    return body;
  }

  // ashes and leftover letters
  const dust = [];

  function crumble(body, k, dt) {
    const unit = Math.min(W, H) / 1000;
    body.forEach((p, i) => {
      if (p.burn <= .03 || p.burn >= .97) return;
      for (let chance = 7.5 * dt * (.5 + p.w / (90 * unit)); chance > 0; chance--) {
        if (Math.random() > chance || dust.length > 1100) continue;
        const v = Math.random() * 2 - 1, node = k.nodes[Math.round(i / (body.length - 1) * (NODES - 1))], pick = Math.random();
        const out = v * (60 + Math.random() * 190) * unit, lift = Math.random();
        dust.push({
          x: p.x - p.ty * p.w * v, y: p.y + p.tx * p.w * v,
          vx: node.vx * .3 - p.ty * out + (Math.random() - .5) * 90 * unit, vy: node.vy * .3 + p.tx * out - 60 * unit * lift,
          age: 0, life: .65 + Math.random() * 1.0, kind: pick < .5 ? 5 : pick < .8 ? 3 : 4, seed: Math.random() * 50,
          size: (pick < .5 ? .9 + Math.random() * .9 : 2 + Math.random() * (pick < .8 ? 3 : 11)), spin: (Math.random() - .5) * 14, turn: Math.random() * 7, glyph: 1 + Math.floor(Math.random() * 93)
        });
      }
    });
  }

  function drawDust(now, dt) {
    const unit = Math.min(W, H) / 1000;
    for (let i = dust.length - 1; i >= 0; i--) {
      const e = dust[i], light = e.kind !== 4;
      e.age += dt;
      if (e.age >= e.life) { dust[i] = dust[dust.length - 1]; dust.pop(); continue; }
      // hot air up flakes down
      const swirl = Math.sin(e.y / (70 * unit) + now * 2.3 + e.seed) * 260 * unit, drag = Math.exp(-dt * (light ? 2.4 : 1.1));
      e.vx = (e.vx + swirl * dt) * drag;
      e.vy = (e.vy + (light ? -330 : 640) * unit * dt) * drag;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.turn += e.spin * dt;
      const left = 1 - e.age / e.life, glow = Math.pow(left, .7) * smooth(e.age / .08);
      let ax, ay, bx, by, extra = 0;
      if (e.kind === 5) {
        ax = cellW / ratio * e.size * .5 * Math.max(1, unit); ay = 0; bx = 0; by = cellH / ratio * e.size * .5 * Math.max(1, unit);
        extra = e.glyph;
      } else {
        const r = e.size * (e.kind === 3 ? 2.6 : 1) * Math.max(.7, unit), c = Math.cos(e.turn), s = Math.sin(e.turn), flat = e.kind === 3 ? 1 : .25 + .75 * Math.abs(Math.cos(e.turn * 1.7 + e.seed));
        ax = r * c; ay = r * s; bx = -r * s * flat; by = r * c * flat;
      }
      for (const [u, v] of e.kind === 4 ? [[-1, -1], [1, -1], [0, 1]] : [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) vertex(e.x + ax * u + bx * v, e.y + ay * u + by * v, u, v, 0, 0, extra, e.kind, glow, 0);
    }
  }

  function drawEmbers(now) {
    const shown = smooth((now - idleAt - HOLD) / 1.2);
    embers.forEach(e => {
      const out = 1 - Math.exp(-Math.max(0, now - idleAt - HOLD) * (1.6 + e.speed * 20)), r = e.size * 2.6, [sx, sy] = inFrame(.57, .7);
      let x = lerp(sx, e.x * W, out) + drift(now * .12 + e.phase, e.phase) * 16, y = lerp(sy, e.y * H, out) + drift(now * .1 + e.phase, e.phase + 3) * 14;
      const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy) || 1, push = 46 * Math.exp(-d / 90);
      x += dx / d * push; y += dy / d * push;
      const glow = shown * (.3 + .7 * Math.abs(Math.sin(now * 1.7 + e.phase)));
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) vertex(x + u * r, y + v * r, u, v, 0, 0, 0, 3, glow, 0);
    });
  }

  function poseUniforms(u, now) {
    const t = now - idleAt, resting = state === 'load' || state === 'video';
    gl.uniform4f(u.uPlateRect, ...plateRect);
    gl.uniform1f(u.uTime, now % 1000);
    gl.uniform1f(u.uPose, resting ? 0 : smooth((t - HOLD) / 2.2));
    gl.uniform1f(u.uDepth, resting ? 0 : .05 * smooth(t / HOLD));
    // he screams until no air left
    gl.uniform1f(u.uTremble, resting ? 0 : smooth(t / .25) * Math.exp(-Math.max(0, t - HOLD) * .6) + (strikeAt ? .8 : 0));
  }

  function paintKagune(now, dt, visible) {
    mesh.count = 0;
    if (visible) {
      if (state !== 'break') drawEmbers(now);
      [kagune[1], kagune[0]].forEach(k => {
        if (!k.nodes || k.grown < .01) return;
        const body = drawBody(k, now);
        if (body && state === 'break') crumble(body, k, dt);
      });
      if (state === 'break') drawDust(now, dt);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.over);
    gl.viewport(0, 0, overW, overH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (mesh.count) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(meshVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.data.subarray(0, mesh.count * FLOATS), gl.DYNAMIC_DRAW);
      const u = use(programs.kagune, { uPlate: textures.plate, uAtlas: textures.atlas });
      gl.uniform2f(u.uSpan, spanX, spanY);
      gl.uniform2f(u.uPixel, spanX / overW, spanY / overH);
      poseUniforms(u, now);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.disable(gl.BLEND);
    }
    gl.bindTexture(gl.TEXTURE_2D, textures.over);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  // glass

  const GLASS_FLOATS = 17;

  // cracks like when you drop your phone
  function buildGlass() {
    const far = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - strike.x, y - strike.y))) * 1.25;
    const rays = 17, radii = [0], seed = Math.random() * 100, turn = Math.random() * 7;
    for (let r = far * .012; r < far; r *= 1.78) radii.push(r);
    radii.push(far * 1.2);
    const point = (ring, ray) => {
      ray %= rays;
      const angle = turn + (ray + (rnd(ray, seed) - .5) * .8) / rays * Math.PI * 2 + (rnd(ray + ring * 17, seed) - .5) * .08;
      const r = radii[ring] * (ring && ring < radii.length - 1 ? .74 + rnd(ray * 5 + ring * 3, seed + 9) * .52 : 1);
      return [strike.x + Math.cos(angle) * r, strike.y + Math.sin(angle) * r];
    };
    // both neighbors get the same edge no fighting
    const rough = (a, b, id, line, back) => {
      const n = 3, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / (l || 1), ny = (b[0] - a[0]) / (l || 1), list = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, o = i && i < n ? (rnd(id * 3 + i, seed + 21) - .5) * l * .11 : 0;
        list.push([lerp(a[0], b[0], t) + nx * o, lerp(a[1], b[1], t) + ny * o, line]);
      }
      if (back) list.reverse();
      return list.slice(0, n);
    };
    const signed = p => p.reduce((sum, [x, y], i) => { const [nx, ny] = p[(i + 1) % p.length]; return sum + x * ny - nx * y; }, 0) / 2;
    const middle = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    const pieces = [];
    const split = (poly, limit, depth) => {
      if (depth > 6 || Math.abs(signed(poly)) < limit * (.35 + Math.random() * 1.9)) { pieces.push(poly); return; }
      const c = middle(poly);
      let best = 0, axis = 0;
      poly.forEach(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d > best) { best = d; axis = Math.atan2(p[1] - c[1], p[0] - c[0]); } });
      const angle = axis + Math.PI / 2 + (Math.random() - .5) * 1.3, nx = -Math.sin(angle), ny = Math.cos(angle);
      const ox = c[0] + (Math.random() - .5) * best * .6, oy = c[1] + (Math.random() - .5) * best * .6;
      const sideOf = p => (p[0] - ox) * nx + (p[1] - oy) * ny, one = [], two = [], faint = .1 + Math.random() ** 2 * .55;
      let hits = 0;
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], a = sideOf(p), b = sideOf(q), [mine, other] = a >= 0 ? [one, two] : [two, one];
        mine.push(p);
        if ((a >= 0) === (b >= 0)) return;
        const t = a / (a - b), x = lerp(p[0], q[0], t), y = lerp(p[1], q[1], t);
        mine.push([x, y, faint]);
        other.push([x, y, p[2]]);
        hits++;
      });
      if (hits !== 2) { pieces.push(poly); return; }
      split(one, limit, depth + 1);
      split(two, limit, depth + 1);
    };
    const along = ray => .6 + rnd(ray % rays, seed + 3) * .4, across = (ring, ray) => .1 + rnd(ring * 13 + ray, seed + 5) ** 2 * .8;
    for (let ring = 0; ring < radii.length - 1; ring++) for (let ray = 0; ray < rays; ray++) {
      const next = (ray + 1) % rays, a = point(ring, ray), b = point(ring + 1, ray), c = point(ring + 1, next), d = point(ring, next);
      const poly = [...rough(a, b, ring * 100 + ray, along(ray)), ...rough(b, c, 5000 + (ring + 1) * 100 + ray, across(ring + 1, ray)), ...rough(d, c, ring * 100 + next, along(next), true)];
      if (ring) poly.push(...rough(a, d, 5000 + ring * 100 + ray, across(ring, ray), true));
      if (poly.every(p => p[0] < 0) || poly.every(p => p[0] > W) || poly.every(p => p[1] < 0) || poly.every(p => p[1] > H)) continue;
      split(poly, W * H * lerp(.0006, .012, clamp(radii[ring] / far * 1.7)), 0);
    }

    const depth = clamp(H * .0052, 3, 10), data = [];
    const put = (x, y, z, c, r, edge, line, kind, nx, ny, nz, bx, by) => data.push(x, y, z, c[0], c[1], r[0], r[1], r[2], r[3], edge, line, kind, nx, ny, nz, bx, by);
    pieces.map(poly => {
      const c = middle(poly), r = [Math.random(), Math.random(), Math.random(), Math.random()];
      const near = Math.exp(-Math.hypot(c[0] - strike.x, c[1] - strike.y) / (H * .42));
      return { poly, c, r, forward: near * (500 + 1300 * r[0]) + 60 * r[0] };
    }).sort((a, b) => a.forward - b.forward).forEach(({ poly, c, r }) => {   // far ones first
      const turnSign = Math.sign(signed(poly)) || 1, h = depth / 2;
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const nx = (q[1] - p[1]) / l * turnSign, ny = -(q[0] - p[0]) / l * turnSign, line = p[2];
        for (const z of [-h, h]) for (const [v, e] of [[c, 0], [p, 1], [q, 1]]) put(v[0], v[1], z, c, r, e, line, 0, 0, 0, Math.sign(z), nx, ny);
        for (const [v, z] of [[p, -h], [q, -h], [p, h], [p, h], [q, -h], [q, h]]) put(v[0], v[1], z, c, r, 1, line, 0, nx, ny, 0, nx, ny);
      });
    });
    // tiny glass bits jump early
    const chip = (x, y, size, kind) => {
      const c = [x, y], r = [Math.random(), Math.random(), Math.random(), Math.random()], turn0 = Math.random() * 7;
      const p = [0, 1, 2].map(i => { const a = turn0 + i * 2.1 + Math.random() * .9, s = size * (.4 + Math.random() * .9); return [x + Math.cos(a) * s, y + Math.sin(a) * s]; });
      p.forEach(([px, py]) => put(px, py, 0, c, r, .5, 0, kind, 0, 0, 1, 0, 0));
    };
    const small = H / 1080;
    for (let i = 0; i < 130; i++) { const a = Math.random() * 7, d = Math.random() ** 2 * 90 * small; chip(strike.x + Math.cos(a) * d, strike.y + Math.sin(a) * d, (1.5 + Math.random() ** 3 * 9) * small, 1); }
    for (let i = 0; i < 620; i++) {
      const piece = pieces[Math.floor(Math.random() * pieces.length)], n = Math.floor(Math.random() * piece.length), p = piece[n], q = piece[(n + 1) % piece.length], t = Math.random();
      chip(lerp(p[0], q[0], t), lerp(p[1], q[1], t), (1.5 + Math.random() ** 3 * 13) * small, 2);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[3, 0], [2, 3], [4, 5], [3, 9], [3, 12], [2, 15]].forEach(([size, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, GLASS_FLOATS * 4, offset * 4);
    });
    shards = { vao, count: data.length / GLASS_FLOATS, far };
  }

  // draw everything

  function use(prog, bindings) {
    gl.useProgram(prog.p);
    Object.entries(bindings).forEach(([name, t], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(prog.u[name], unit);
    });
    gl.activeTexture(gl.TEXTURE0);
    return prog.u;
  }

  function renderCells(now) {
    const idle = state === 'load' || state === 'video' ? -1 : now - idleAt;
    gl.bindVertexArray(quad);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.scene);
    gl.viewport(0, 0, cols * SUB_X, rows * SUB_Y);
    let u = use(programs.scene, { uVideo: textures.video, uPlate: textures.plate, uOver: textures.over, uIce: textures.ice });
    gl.uniform2f(u.uTarget, cols * SUB_X, rows * SUB_Y);
    gl.uniform2f(u.uSpan, spanX, spanY);
    gl.uniform2f(u.uView, W, H);
    gl.uniform4f(u.uVideoRect, ...frameRect);
    gl.uniform1f(u.uSoft, idle < 0 ? 0 : smooth(idle / softTime));
    gl.uniform1f(u.uOpen, smooth((idle - HOLD) / 1.2));
    const [bx, by] = inFrame(.58, .885), wave = idle - HOLD, pulse = Math.max(0, wave - 1) % 2.7;
    gl.uniform1f(u.uFrost, idle < 0 ? 0 : smooth(idle / .16));
    gl.uniform1f(u.uGrow, Math.pow(clamp(idle / (HOLD * .85)), .7));
    gl.uniform1f(u.uBeat, idle < 0 ? 0 : heartbeat(idle) + .5 * Math.exp(-pulse * 5) * (wave > 1 ? 1 : 0));
    gl.uniform2f(u.uPulse, pulse * .85, wave > 1 ? Math.exp(-pulse * 1.15) * smooth(pulse / .12) : 0);
    gl.uniform2f(u.uPointer, pointer.x, pointer.y);
    gl.uniform4f(u.uBurst, bx, by - H * .06, wave > 0 ? Math.hypot(W, H) * 1.35 * Math.pow(clamp(wave / .95), .75) : -H, wave > 0 ? Math.exp(-wave * 2.2) * smooth(wave / .05) : 0);
    poseUniforms(u, now);
    gl.uniform1f(u.uReady, videoFrame ? smooth((now - videoFrame) / 1.1) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, textures.scene);
    gl.generateMipmap(gl.TEXTURE_2D);

    flip ^= 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.cells[flip]);
    gl.viewport(0, 0, cols, rows);
    u = use(programs.cells, { uScene: textures.scene, uFeatures: textures.features, uPrevious: textures.ink[flip ^ 1] });
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform1f(u.uFull, featureFull);
    gl.uniform1i(u.uTurn, flip);
    gl.uniform1f(u.uTime, now % 1000);
    gl.uniform1f(u.uScramble, wave > 0 && wave < 1 ? .55 * Math.exp(-wave * 6) : impactAt ? .3 * Math.exp(-(now - impactAt) * 9) + (secondHit ? .4 * Math.exp(-(now - secondHit) * 9) : 0) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawCells(framebuffer, solid, free = 0) {
    gl.bindVertexArray(quad);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const u = use(programs.draw, { uInk: textures.ink[flip], uBack: textures.back, uAtlas: textures.atlas, uReal: textures.over, uScene: textures.scene });
    gl.uniform2f(u.uGrid, cols, rows);
    gl.uniform2i(u.uCell, cellW, cellH);
    gl.uniform2f(u.uSpan, spanX, spanY);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform1f(u.uFlip, framebuffer ? 0 : canvas.height);
    gl.uniform1f(u.uSolid, solid ? 1 : 0);
    gl.uniform1f(u.uFree, free);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawGlass(now) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(shards.vao);
    const u = use(programs.glass, { uPicture: textures.picture });
    const since = now - impactAt;
    // first hit cracks second hit ends it
    const first = shards.far * (.26 * smooth(since / .05) + .20 * smooth((since - .08) / .5));
    const second = secondHit ? shards.far * 1.5 * smooth((now - secondHit) / .09) : 0;
    gl.uniform2f(u.uView, W, H);
    gl.uniform2f(u.uImpact, strike.x, strike.y);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform1f(u.uCrack, Math.max(first, second));
    gl.uniform1f(u.uFall, breakAt ? now - breakAt : -1);
    gl.uniform1f(u.uHit, since);
    gl.uniform1f(u.uStrain, clamp(since / .5) * .6 + (secondHit ? .7 * smooth((now - secondHit) / .06) : 0));
    gl.uniform1f(u.uFlash, .75 * Math.exp(-since * 16) + (secondHit ? .9 * Math.exp(-(now - secondHit) * 13) : 0));
    if (breakAt) {
      gl.uniform1f(u.uShadow, 1);
      gl.drawArrays(gl.TRIANGLES, 0, shards.count);
    }
    gl.uniform1f(u.uShadow, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.drawArrays(gl.TRIANGLES, 0, shards.count);
    gl.disable(gl.DEPTH_TEST);
  }

  // what happens when

  const READY = HOLD + .95;                      // kagune loaded and ready
  let early = null, secondHit = 0, soundOn = false, audio = null;

  function setState(next) {
    state = next;
    screen.dataset.state = next;
  }

  function toIdle(now = seconds(), soft = .9) {
    if (state === 'idle' || state === 'strike' || state === 'break') return;
    idleAt = now;
    softTime = soft;
    video?.pause();
    setState('idle');
    freezeSound();
    hint.textContent = matchMedia('(hover: none)').matches ? 'Tap to break through' : 'Click to break through';
  }

  // skip but still look cool
  function jumpAhead() {
    const ranges = video?.seekable;
    if (state === 'video' && !jumpBy && video.currentTime < LAST_SHOT - .3 && ranges.length && ranges.end(ranges.length - 1) > LAST_SHOT) {
      video.currentTime = LAST_SHOT;
      videoMovedAt = seconds();
      jumpBy = videoMovedAt + .6;
    } else toIdle();
  }

  function smash(x, y) {
    const now = seconds();
    if (state === 'load' || state === 'video') {   // you hit enter
      toIdle(now);
      idleAt = now - HOLD - PULL;
      moveCamera(now);
      for (let i = 60; i--;) updateKagune(now - i / 60, 1 / 60);
    } else if (state !== 'idle') return;
    else if (now - idleAt < READY) { early = { x, y }; return; }
    strike.x = clamp(x, 0, W);
    strike.y = clamp(y, 0, H);
    strikeAt = now;
    buildGlass();
    setState('strike');
  }

  function shake(now) {
    const burst = now - idleAt - HOLD;
    let force = burst > 0 ? 15 * Math.exp(-burst * 4.5) : 0;
    if (impactAt) force += 13 * Math.exp(-(now - impactAt) * 9);
    if (secondHit) force += 18 * Math.exp(-(now - secondHit) * 8);
    screen.style.transform = force > .4 ? `translate(${(Math.random() - .5) * force}px,${(Math.random() - .5) * force}px)` : '';
  }

  function titleText(now) {
    const text = 'C KAAN', noise = '!@#$%&*+=?~^<>|{}[]/\\', open = Math.floor((now - idleAt - HOLD - .75) / .14);
    if (title.dataset.done || open < -4) return;
    title.dataset.text = title.textContent = [...text].map((c, i) => c === ' ' || i < open ? c : noise[Math.floor(Math.random() * noise.length)]).join('');
    if (open >= text.length) title.dataset.done = '1';
  }

  function upload() {
    gl.bindTexture(gl.TEXTURE_2D, textures.video);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }

  function paint() {
    if (disposed) return;
    raf = requestAnimationFrame(paint);
    if (document.hidden) { last = 0; return; }
    if (!last) { videoMovedAt = seconds(); if (state === 'video' && video.paused && !video.ended) video.play().catch(() => {}); }
    const now = seconds(), dt = last ? clamp(now - last, .001, .034) : .016;
    if (last && state === 'idle' && now - idleAt > 1.5) watchSpeed(now - last);
    last = now;

    if (jumpBy && now > jumpBy && state === 'video') {            // server cant rewind so we dont
      if (video.seeking || video.currentTime < LAST_SHOT - .5) toIdle(now);
      jumpBy = 0;
    }
    if (state === 'load' || state === 'video') {
      if (video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        videoMovedAt = now;
        videoFrame ||= now;
        upload();
      }
      if (now - videoMovedAt > (state === 'load' ? 6 : 4) && plateReady) toIdle(now);   // video fell asleep
      if (now - videoMovedAt > 14) { skip(); return; }
    }
    if (plateReady === true) {
      plateReady = 'uploaded';
      gl.bindTexture(gl.TEXTURE_2D, textures.plate);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    moveCamera(now);
    const alive = state === 'idle' || state === 'strike';
    if (alive) {
      const resting = !pointer.seen || now - pointer.at > 3.5;
      pointer.drift += ((resting ? 1 : 0) - pointer.drift) * (1 - Math.exp(-dt * (resting ? 1.2 : 7)));
      pointer.heat *= Math.exp(-dt * 2.5);
      updateKagune(now, dt);
      titleText(now);
      screen.classList.toggle('is-frozen', now - idleAt < HOLD + .55);
      if (state === 'idle' && early && now - idleAt >= READY) smash(early.x, early.y);
    }
    if (state === 'idle') shake(now);
    if (state === 'strike') {
      if (!impactAt && now >= strikeAt + COIL + LUNGE) { impactAt = now; secondAt = now + GAP; crash(.6); }
      if (impactAt && !secondHit && now >= secondAt) { secondHit = now; crash(1); }
      if (secondHit && now > secondHit + .15) {
        breakAt = now;
        kagune.forEach(planExit);
        paintKagune(now, dt, false);           // picture stays on the glass kagune already left
        renderCells(now);
        drawCells(targets.picture, true);
        gl.bindTexture(gl.TEXTURE_2D, textures.picture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        setState('break');
        crash(1.5);
        release();
      }
      shake(now);
    }

    if (state === 'break') {
      shake(now);
      if (now - breakAt > .7) root.classList.remove('intro-breaking');
      const free = smooth((now - breakAt + .05) / .4) * 1.01;
      updateKagune(now, dt);
      paintKagune(now, dt, true);
      if (free < 1) renderCells(now);
      drawGlass(now);
      drawCells(null, false, free);
      gl.disable(gl.BLEND);
      if (now - breakAt > GONE) dispose();
      return;
    }
    paintKagune(now, dt, alive);
    renderCells(now);
    if (impactAt) {
      drawCells(targets.picture, true);
      drawGlass(now);
    } else drawCells(null, true);
  }

  // slow pc gets the budget version
  function watchSpeed(frame) {
    countedFrames++;
    if (frame > .030) slowFrames++;
    if (countedFrames < 60) return;
    if (slowFrames > 36) {
      if (overLimit > 960) { overLimit = 960; resize(); }
      else if (cellScale < 1.8) { cellScale *= 1.3; resize(); }
    }
    countedFrames = slowFrames = 0;
  }

  function thump(t, power) {
    const thud = audio.createOscillator(), low = audio.createGain();
    thud.frequency.setValueAtTime(120, t);
    thud.frequency.exponentialRampToValueAtTime(36, t + .22);
    low.gain.setValueAtTime(.4 * power, t);
    low.gain.exponentialRampToValueAtTime(.001, t + .3);
    thud.connect(low).connect(audio.destination);
    thud.start(t);
    thud.stop(t + .32);
  }

  // two heartbeats then chaos
  function freezeSound() {
    if (!soundOn) return;
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    BEATS.forEach(at => { thump(audio.currentTime + at, .9); thump(audio.currentTime + at + .16, .5); });
    thump(audio.currentTime + HOLD, 1.9);
  }

  function crash(power) {
    if (!soundOn) return;
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime, length = .25 + power * .55;
    const buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3) * (Math.random() < .3 ? 1 : .35);
    const noise = audio.createBufferSource(), high = audio.createBiquadFilter(), gain = audio.createGain();
    noise.buffer = buffer;
    high.type = 'highpass';
    high.frequency.value = 2300;
    gain.gain.value = .22 * power;
    noise.connect(high).connect(gain).connect(audio.destination);
    noise.start(t);
    thump(t, power);
    for (let i = 0; i < 10 * power; i++) {                          // glass going ding
      const ping = audio.createOscillator(), ring = audio.createGain(), at = t + Math.random() ** 1.5 * power * .8;
      ping.frequency.value = 2400 + Math.random() * 5200;
      ring.gain.setValueAtTime(0, t);
      ring.gain.setValueAtTime(.02 + Math.random() * .035, at);
      ring.gain.exponentialRampToValueAtTime(.0004, at + .08 + Math.random() * .28);
      ping.connect(ring).connect(audio.destination);
      ping.start(at);
      ping.stop(at + .4);
    }
  }

  // ok your turn
  function release() {
    if (released) return;
    released = true;
    const restore = !screen || screen.contains(document.activeElement);
    screen?.classList.add('is-breaking');
    if (state === 'break') root.classList.add('intro-breaking');   // page waits while the glass explodes
    root.classList.remove('intro-active');
    inertElements.forEach(([element, previous]) => { element.inert = previous; });
    if (restore) document.getElementById('main')?.focus({ preventScroll: true });
    document.dispatchEvent(new Event('portfolio:ready'));
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    release();
    root.classList.remove('intro-breaking');
    cancelAnimationFrame(raf);
    clearTimeout(safety);
    removeEventListener('resize', resize);
    removeEventListener('pointermove', onPointer);
    document.removeEventListener('keydown', onKey);
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    if (audio) setTimeout(() => audio.close(), 1500);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    screen?.remove();
  }

  function skip() {
    if (released || disposed) return;
    if (!screen) { dispose(); return; }
    cancelAnimationFrame(raf);
    release();
    screen.classList.add('is-skipping');
    setTimeout(dispose, 360);
  }

  function onPointer(event) {
    const x = event.clientX, y = event.clientY;
    if (pointer.seen) pointer.heat = clamp(pointer.heat + Math.hypot(x - pointer.x, y - pointer.y) / 900);
    Object.assign(pointer, { x, y, seen: true, at: seconds() });
  }

  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); skip(); return; }
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat || event.target.closest?.('button')) return;
    event.preventDefault();
    if (state === 'idle') smash(pointer.seen ? pointer.x : W * .42, pointer.seen ? pointer.y : H * .45);
    else jumpAhead();
  }

  const safety = setTimeout(() => { if (state === 'load') skip(); }, 16000);

  // you clicked before the page woke up respect
  document.addEventListener('click', event => {
    if (screen || !event.target.closest?.('.kg-enter')) return;
    screen = document.getElementById('opening-screen');
    skip();
  });

  document.addEventListener('DOMContentLoaded', () => {
    if (released) return;
    screen = document.getElementById('opening-screen');
    if (!screen) { dispose(); return; }
    canvas = screen.querySelector('.kg-canvas');
    title = screen.querySelector('.kg-title');
    hint = screen.querySelector('.kg-hint');
    soundButton = screen.querySelector('.kg-sound');
    try {
      if (!setupGL()) { skip(); return; }
      resize();
    } catch (error) { console.error('Opening disabled:', error); skip(); return; }
    document.querySelectorAll('body > header, body > main, body > aside, body > footer, body > .skip').forEach(element => {
      inertElements.push([element, element.inert]);
      element.inert = true;
    });
    screen.focus({ preventScroll: true });
    addEventListener('resize', resize);
    addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('keydown', onKey);
    screen.addEventListener('click', event => {
      if (event.target.closest('button')) return;
      onPointer(event);
      if (state === 'idle') smash(event.clientX, event.clientY);
      else if (plateReady) jumpAhead();
    });
    screen.querySelector('.kg-enter').addEventListener('click', () => { if (plateReady) smash(W * .42, H * .45); else skip(); });
    soundButton.addEventListener('click', () => {
      soundOn = !soundOn;
      video.muted = !soundOn;
      soundButton.setAttribute('aria-pressed', String(soundOn));
      soundButton.textContent = soundOn ? 'Sound: on' : 'Sound: off';
    });
    videoMovedAt = seconds();
    raf = requestAnimationFrame(paint);
    assets.then(() => {
      video.addEventListener('playing', () => { if (state === 'load') setState('video'); });
      video.addEventListener('ended', () => { upload(); toIdle(seconds(), .12); });
      video.play().catch(() => { if (!disposed && state === 'load') toIdle(); });
    }).catch(skip);
  }, { once: true });
  addEventListener('pagehide', dispose, { once: true });
})();
