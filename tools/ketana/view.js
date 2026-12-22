// Ketana's 3D view: writes the shader for the current parts, ray-marches it, sharpens the picture when things are still,
// and answers questions about the shape (what's under the finger, how big is it, what's inside this slice).
(() => {
  const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const HEAD = `#version 300 es
precision highp float;precision highp int;
#define MAXP 12
uniform vec4 uK[40];uniform vec3 uP[MAXP],uS[MAXP],uC[MAXP];uniform mat3 uR[MAXP];uniform vec4 uJ[MAXP],uM[MAXP];uniform int uN[MAXP];uniform float uB[MAXP];uniform int uT[MAXP];uniform float uMelt;
#define K(i) uK[i>>2][i&3]
vec3 fold(vec3 p,vec4 m){if(m.x>.5)p.x=abs(p.x);if(m.y>.5)p.y=abs(p.y);if(m.z>.5)p.z=abs(p.z-m.w)+m.w;return p;}
float ornament(vec3 u,int i){float e=length(u)-uB[i];if(e>.25)return e;return max(julia(u,uJ[i].xy,uN[i])-uJ[i].w,abs(u.x)-max(uJ[i].z,.012));}
`;
  const MAIN = `
uniform vec2 uRes,uJit,uPick;uniform vec3 uRo,uX,uY,uZ;uniform float uTan,uPix;uniform float uFire;uniform int uMode,uHQ,uLook,uNight,uGrid,uGlow;out vec4 o;
vec3 nrm(vec3 p,float e){vec3 n=vec3(0.);for(int i=0;i<4;i++){vec3 k=.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.);n+=k*map(p+k*e);}return normalize(n+1e-9);}
vec3 lin(vec3 c){return c*c;}
vec3 bg(vec2 q){float v=clamp(q.y*.5+.5,0.,1.);if(uNight==0)return mix(vec3(.50,.48,.50),vec3(.80,.77,.74),v);float r=length(q*vec2(.8,.62)-vec2(0.,.12));return mix(vec3(.030,.003,.0075),vec3(.0035,.003,.005),smoothstep(0.,1.0,r));}
float line(float x,float w){return 1.-smoothstep(w*.5,w*1.5,abs(x));}
// a dark hall: one cold window, a strip of light, a red fire behind
vec3 env(vec3 r){float a=dot(r,uX),b=dot(r,uY),c=-dot(r,uZ);vec3 e=mix(vec3(.035,.032,.042),vec3(.30,.32,.38),smoothstep(-.7,1.,b+.25*a));if(uNight==0)e=e*1.6+.16;
  e+=vec3(1.75,1.85,2.1)*smoothstep(.30,.36,a)*smoothstep(.80,.74,a)*smoothstep(-.6,-.45,b)*smoothstep(.96,.8,b)*(1.-.65*smoothstep(.02,.0,abs(b-.28)-.012));
  e+=vec3(1.1,1.1,1.25)*smoothstep(-.52,-.56,a)*smoothstep(-.72,-.68,a);e+=vec3(.7,.02,.045)*smoothstep(-.88,-1.,a)*smoothstep(-.35,.25,b+.15)*uFire;e+=vec3(.5,.015,.03)*smoothstep(-.72,-.99,b)*uFire;
  e+=vec3(.5,.52,.6)*smoothstep(.86,.97,b);return e*mix(1.,.6,smoothstep(.8,1.,c));}
float seg(vec2 p,vec2 a,vec2 b){p-=a;b-=a;return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.));}
// the floor: a gothic rose window, twelve lancets
float rose(vec2 p){float r=length(p),a=atan(p.y,p.x),k=.5235988;a=abs(mod(a+k*.5,k)-k*.5);vec2 q=r*vec2(cos(a),sin(a));
  float d=min(abs(r-1.5),min(abs(r-6.),min(abs(r-6.35),abs(r-8.6))));vec2 e=vec2(cos(k*.5),sin(k*.5));
  d=min(d,seg(q,e*1.5,e*4.));vec2 o=e*4.;o.y=-o.y;if(q.x>3.86)d=min(d,abs(length(q-o)-2.07));d=min(d,abs(length(q-vec2(3.75,0.))-.42));d=min(d,abs(length(q-vec2(5.55,q.y>0.?1.05:-1.05))-.3));
  d=min(d,seg(q,vec2(6.35,0.),vec2(8.6,0.)));d=min(d,abs(length(q-e*7.47)-.8));return d;}
void main(){
  vec2 px=uMode==1?uPick:gl_FragCoord.xy+uJit;vec2 q=(px*2.-uRes)/uRes.y;
  vec3 rd=normalize(uZ+uTan*(q.x*uX+q.y*uY)),ro=uRo;float pix=uPix;
  vec3 inv=1./(rd+vec3(equal(rd,vec3(0.)))*1e-7),a0=(-16.-ro)*inv,a1=(16.-ro)*inv,mn=min(a0,a1),mx=max(a0,a1);
  float t=max(max(mn.x,mn.y),max(mn.z,0.)),far=min(mx.x,min(mx.y,mx.z));bool hit=false;int cap=uHQ==1?260:150;
  if(far>t)for(int i=0;i<cap;i++){float d=map(ro+rd*t);if(d<pix*t*.6){hit=true;break;}t+=d*.92;if(t>far)break;}
  if(uMode==1){float id=0.;if(hit)id=info(ro+rd*t).w+1.;float h=clamp(t/200.,0.,.99999);o=vec4(id/255.,floor(h*256.)/255.,floor(fract(h*256.)*256.)/255.,fract(h*65536.));return;}
  float gt=-ro.z/rd.z;vec2 gp=(ro+rd*gt).xy,gw=fwidth(gp);if(!(gt>0.))gw=vec2(1.);
  vec3 col=bg((gl_FragCoord.xy*2.-uRes)/uRes.y);float T=hit?t:1e5;
  if(uGrid==1){
    if(gt>0.&&gt<T){float w=max(length(gw)*.7,.0001),fade=exp(-max(length(gp)-6.,0.)*.55);vec3 ink=uNight==1?vec3(.62,.02,.055):vec3(.30,.02,.04);
      float d=rose(gp),l=line(d,max(w,.011))*min(1.,.05/w)*.8;col+=(ink-col)*l*fade;if(uNight==1)col+=vec3(.20,.004,.014)*exp(-d*9.)*fade*.2;}
    vec2 h=normalize(vec2(rd.x,rd.y)+1e-9);float z=-dot(ro.xy,h)/length(rd.xy);if(z>0.&&z<T){float ds=abs(ro.x*h.y-ro.y*h.x);col=mix(col,uNight==1?vec3(.55,.50,.46):vec3(.12,.1,.12),line(ds,pix*z*1.3)*.45);}
  }
  if(hit){
    vec3 p=ro+rd*t,n=nrm(p,max(pix*t*.7,.0006));if(dot(n,rd)>0.)n=normalize(n-rd*dot(n,rd)*1.02);vec3 c=lin(info(p).rgb);
    float ao=0.,w=1.;int m=uHQ==1?6:3;for(int i=1;i<=m;i++){float h=.035*float(i)*(uHQ==1?1.:2.);ao+=max(h-map(p+n*h),0.)*w/h*.33;w*=.75;}ao=clamp(1.-ao*(uHQ==1?.55:.7),.12,1.);
    vec3 L=normalize(uX*.55+uY*.75-uZ*.75);float df=max(dot(n,L),0.),sh=1.;
    if(uHQ==1&&df>0.){float s=.03;for(int i=0;i<34;i++){float d=map(p+n*.012+L*s);sh=min(sh,.5+.5*d/(.09*s));if(sh<0.||s>4.)break;s+=clamp(d,.012,.35);}sh=max(sh,0.);sh=sh*sh*(3.-2.*sh);}
    float fr=pow(1.-max(dot(n,-rd),0.),5.);vec3 r=reflect(rd,n);
    if(uLook==4){vec3 f=vec3(.74,.66,.52)*mix(.55,1.,ao);col=f*(mix(vec3(.10,.08,.10),vec3(.40,.40,.46),dot(n,uY)*.5+.5)*ao+vec3(1.15,1.1,1.)*df*sh+vec3(.7,.03,.06)*max(dot(n,normalize(-uX-.2*uY+.5*uZ)),0.)*uFire*ao)+pow(max(dot(r,L),0.),24.)*.18*sh;}
    else{n=normalize(n+.045*vec3(sin(p.z*1.9+p.y*6.),sin(p.z*1.3+p.x*7.),sin(p.x*5.+p.y*4.)));r=reflect(rd,n);vec3 f=uLook==0?mix(c*1.35,vec3(1.),.05):uLook==1?vec3(.80,.82,.86):uLook==2?vec3(.16,.155,.175):vec3(1.,.66,.25);f=mix(f,vec3(1.),fr*.8);
      col=f*(env(r)*.72+env(normalize(r+n*1.1))*.34)*mix(.18,1.,ao*ao)*mix(.6,1.,sh)+f*pow(max(dot(r,L),0.),70.)*1.3*sh+f*.10*df*sh;col=col*(1.+col*.12)/(1.+.42*col);}
  }
  if(uGlow>=0){for(int i=0;i<MAXP;i++)if(i==uGlow){vec3 a=uR[i]*((ro-uP[i])/uS[i]),b=uR[i]*(rd/uS[i]);float g=-a.x/b.x;if(g>0.&&g<T+.4){vec3 u=a+b*g;float d=julia(vec3(0.,u.yz),uJ[i].xy,48);float k=exp(-max(d,0.)*13.);if(length(u)>3.)k=0.;
      vec3 c=lin(uC[i]);vec3 v=mix(vec3(.02,.0,.004),mix(vec3(1.,.62,.45),vec3(.85,.02,.06),smoothstep(0.,.10,d)),smoothstep(.0,.02,d));col=mix(col,v,k);}}}
  o=vec4(sqrt(clamp(col,0.,1.)),1.);
}`;
  const FIELD = `
uniform vec3 uO;uniform float uCell,uZ0,uRange;uniform ivec3 uG;uniform int uWhich;out vec4 o;
void main(){ivec2 f=ivec2(gl_FragCoord.xy),t=f/uG.xy,c=f-t*uG.xy;vec3 p=uO+uCell*vec3(vec2(c),uZ0+float(t.y*uG.z+t.x));
  float d=uWhich==-1?map(p):uWhich>=100?rawAt(uWhich-100,p):partAt(uWhich,p);
  float h=clamp(d/uRange*.5+.5,0.,1.)*16777215.;float a=floor(h/65536.),b=floor((h-a*65536.)/256.),e=h-a*65536.-b*256.;o=vec4(a,b,floor(e),255.)/255.;}`;
  const COPY = `#version 300 es
precision highp float;uniform sampler2D uT;uniform vec2 uRes,uUse;out vec4 o;void main(){vec2 s=vec2(textureSize(uT,0));o=vec4(texture(uT,clamp(gl_FragCoord.xy/uRes*uUse,vec2(.5),uUse-.5)/s).rgb,1.);}`;

  // Writes the shader for these parts. Equation parts become code of their own; ornaments all share one loop that reads their
  // numbers from uniforms, so adding, hiding or steering an ornament never recompiles anything (long compiles are felt most on Windows).
  function write(parts) {
    const nums = [], num = (v) => { if (nums.length >= 160) { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; } nums.push(v); return `K(${nums.length - 1})`; };
    let fns = '', add = '', cut = '', info = '', carved = '', at = '', raw = ''; const errors = [];
    parts.forEach((p, i) => {
      errors[i] = null; if (p.kind === 'julia') return;
      const r = window.KMath.compileRows(p.rows.map((q) => q.s), num); errors[i] = r.errors; if (!r.ok) return;
      fns += `float E${i}(vec3 u){${r.body}}\nfloat L${i}(vec3 u){float d=E${i}(u);vec2 e=vec2(.004,0.);vec3 g=(vec3(E${i}(u+e.xyy),E${i}(u+e.yxy),E${i}(u+e.yyx))-d)/e.x;return d/max(1.,length(g));}\nfloat W${i}(vec3 p){vec3 s=uS[${i}];return L${i}(uR[${i}]*((fold(p,uM[${i}])-uP[${i}])/s))*min(s.x,min(s.y,s.z));}\n`;
      raw += `if(i==${i})return L${i}(p);`; at += `if(i==${i})return W${i}(p);`; if (p.off) return;
      if (p.carve) { cut += `cut=min(cut,W${i}(p));`; carved += `if(W${i}(p)<.004){c=uC[${i}];id=${i}.;}`; } else { add += `d=k_smin(d,W${i}(p),uMelt);`; info += `d=W${i}(p);w=exp(-max(d,-.01)*70.)+1e-9;c+=w*uC[${i}];s+=w;if(d<m){m=d;id=${i}.;}`; }
    });
    const common = HEAD.replace('vec3 fold', window.KMath.LIB + 'vec3 fold') + fns + `
float O(vec3 p,int i){vec3 s=uS[i];return ornament(uR[i]*((fold(p,uM[i])-uP[i])/s),i)*min(s.x,min(s.y,s.z));}
float map(vec3 p){float d=1e3,cut=1e3;${add}${cut}for(int i=0;i<MAXP;i++){int k=uT[i];if(k==0)continue;float w=O(p,i);if(k==1)d=k_smin(d,w,uMelt);else cut=min(cut,w);}return max(d,-cut);}
// colour and part number of the surface at p
vec4 info(vec3 p){float d,w,s=0.,m=1e9,id=0.;vec3 c=vec3(0.);${info}float a=-1.;for(int i=0;i<MAXP;i++){int k=uT[i];if(k==0)continue;d=O(p,i);if(k==2){if(d<.004)a=float(i);continue;}w=exp(-max(d,-.01)*70.)+1e-9;c+=w*uC[i];s+=w;if(d<m){m=d;id=float(i);}}c/=max(s,1e-9);${carved}if(a>=0.){c=uC[int(a)];id=a;}return vec4(c,id);}
float partAt(int i,vec3 p){${at}return O(p,i);}
float rawAt(int i,vec3 p){${raw}return ornament(p,i);}
`;
    return { common, nums, errors };
  }

  class View {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      this.canvas = canvas; if (!gl) return;
      this.par = gl.getExtension('KHR_parallel_shader_compile'); this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.copy = this.link(this.build(COPY)); this.scale = .5; this.pass = 0; this.tile = 0; this.batch = 1; this.passes = 14; this.moving = true;
      this.cam = { yaw: 0, pitch: 0, dist: 20, t: [0, 0, 0], fov: 32 };
    }
    build(fs) {
      const gl = this.gl, p = gl.createProgram(); p.sh = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; });
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return p;
    }
    link(p) {
      const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = p.sh.map((h) => gl.getShaderInfoLog(h)).join('\n') + gl.getProgramInfoLog(p); console.error('Ketana shader:', m); gl.deleteProgram(p); return null; }
      p.sh.forEach((h) => gl.deleteShader(h)); p.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); p.u[nm] = gl.getUniformLocation(p, nm); } return p;
    }
    // take in the parts; compiles only when the shape of the equations changed
    set(parts, melt) {
      const w = write(parts); this.nums = w.nums; this.parts = parts; this.melt = melt;
      if (w.common !== this.want) { this.want = w.common; if (this.next) this.gl.deleteProgram(this.next); this.next = this.build(w.common + MAIN); this.nextFor = w.common; }
      this.touch(); return w.errors;
    }
    get waiting() { return !!this.next; }
    poll() {
      const gl = this.gl; if (!this.next) return true;
      if (this.par && !gl.getProgramParameter(this.next, this.par.COMPLETION_STATUS_KHR)) return false;
      const p = this.link(this.next); this.next = null; if (p) { if (this.main) gl.deleteProgram(this.main); this.main = p; this.good = this.nextFor; } return true;
    }
    ready() { const gl = this.gl; if (this.next) { gl.finish(); const par = this.par; this.par = null; this.poll(); this.par = par; } return !!this.main; }
    touch() { this.moving = true; this.last = performance.now(); this.pass = 0; this.tile = 0; }

    basis() {
      const c = this.cam, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      const z = [-cp * cy, -cp * sy, -sp], x = [-sy, cy, 0], y = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]];
      return { x, y, z, ro: c.t.map((v, i) => v - z[i] * c.dist), tan: Math.tan(c.fov * Math.PI / 360) };
    }
    project(p) { const b = this.basis(), d = p.map((v, i) => v - b.ro[i]), dot = (a, e) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2], w = dot(d, b.z), k = this.ch / 2 / b.tan / Math.max(w, .01); return [this.cw / 2 + dot(d, b.x) * k, this.ch / 2 - dot(d, b.y) * k, w, k]; }
    ray(px, py) { const b = this.basis(), h = this.ch / 2, u = (px - this.cw / 2) / h * b.tan, v = (h - py) / h * b.tan, d = b.z.map((q, i) => q + u * b.x[i] + v * b.y[i]), l = Math.hypot(...d); return { o: b.ro, d: d.map((q) => q / l) }; }

    shape(p, wall = 0) {   // wall: fatten the ornaments by this much, in sword units (exports)
      const gl = this.gl, u = p.u, P = this.parts, K = new Float32Array(160); K.set(this.nums.slice(0, 160)); gl.useProgram(p);
      const f3 = (n, get) => { const a = new Float32Array(36); P.forEach((q, i) => a.set(get(q), i * 3)); if (u[n]) gl.uniform3fv(u[n], a); }, f4 = (n, get) => { const a = new Float32Array(48); P.forEach((q, i) => a.set(get(q), i * 4)); if (u[n]) gl.uniform4fv(u[n], a); };
      if (u.uK) gl.uniform4fv(u.uK, K); f3('uP', (q) => q.pos); f3('uS', (q) => q.size); f3('uC', (q) => rgb(q.color));
      f4('uJ', (q) => (q.kind === 'julia' ? [q.re, q.im, q.depth, q.thick + wall / Math.min(...q.size)] : [0, 0, 0, 0])); f4('uM', (q) => [+q.mx, +q.my, +q.mz, q.mh]);
      const R = new Float32Array(108), N = new Int32Array(12), T = new Int32Array(12), B = new Float32Array(12);
      P.forEach((q, i) => { R.set(rot(q.turn), i * 9); N[i] = q.detail || 32; T[i] = q.kind !== 'julia' || q.off ? 0 : q.carve ? 2 : 1; B[i] = q.kind === 'julia' ? (1 + Math.sqrt(1 + 4 * Math.hypot(q.re, q.im))) / 2 + .06 + q.thick + wall / Math.min(...q.size) : 0; });
      if (u.uR) gl.uniformMatrix3fv(u.uR, false, R); if (u.uN) gl.uniform1iv(u.uN, N); if (u.uT) gl.uniform1iv(u.uT, T); if (u.uB) gl.uniform1fv(u.uB, B); if (u.uMelt) gl.uniform1f(u.uMelt, this.melt);
    }
    scene(w, h, hq) {
      const gl = this.gl, u = this.main.u, b = this.basis(); this.shape(this.main); const f = (n, ...v) => u[n] && gl[`uniform${v.length}f`](u[n], ...v), i = (n, v) => u[n] && gl.uniform1i(u[n], v), s = this.style || {};
      f('uRes', w, h); f('uRo', ...b.ro); f('uX', ...b.x); f('uY', ...b.y); f('uZ', ...b.z); f('uTan', b.tan); f('uPix', 2 * b.tan / h); f('uJit', 0, 0);
      i('uMode', 0); i('uHQ', hq ? 1 : 0); i('uLook', s.look || 0); i('uNight', s.day ? 0 : 1); f('uFire', s.day ? .25 : 1); i('uGrid', s.grid === false ? 0 : 1);
      const g = this.parts.findIndex((q) => q.id === this.sel); i('uGlow', g >= 0 && this.parts[g].kind === 'julia' && this.parts[g].depth < .02 && !this.parts[g].off && !s.clean ? g : -1);
    }
    target(name, w, h, half) {
      const gl = this.gl; let t = this[name]; if (t && t.w === w && t.h === h) return t; if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      t = this[name] = { w, h, tex: gl.createTexture(), fb: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      if (half && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.half = false; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); this[name] = null; return this.target(name, w, h, false); }
      return t;
    }
    draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
    show(from, fb, w, h, uw = from.w, uh = from.h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.useProgram(this.copy); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(this.copy.u.uT, 0); gl.uniform2f(this.copy.u.uRes, w, h); gl.uniform2f(this.copy.u.uUse, uw, uh); this.draw(); }
    resize(cw, ch) {
      this.cw = cw; this.ch = ch; let r = Math.min(window.devicePixelRatio || 1, 2); r = Math.min(r, Math.sqrt(2.6e6 / Math.max(1, cw * ch)));
      const w = Math.max(2, Math.round(cw * r)), h = Math.max(2, Math.round(ch * r)); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.touch(); }
    }
    // one turn of the loop: a quick picture while anything moves, then tile by tile up to a clean one
    frame() {
      const gl = this.gl; if (!gl || gl.isContextLost()) return; if (!this.poll() || !this.main || !this.cw) return;
      if (this.fence) { const s = gl.clientWaitSync(this.fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(this.fence); this.fence = null; const ms = performance.now() - this.sent; if (this.wasQuick) { if (ms > 36) this.scale = Math.max(.16, this.scale * .85); else if (ms < 20) this.scale = Math.min(1, this.scale * 1.08); } else if (ms > 45) this.batch = Math.max(1, this.batch >> 1); else if (ms < 24) this.batch = Math.min(64, this.batch + 1); }
      const W = this.canvas.width, H = this.canvas.height; gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
      if (this.moving) {
        const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale)), cap = this.target('quick', W, H, false);
        gl.bindFramebuffer(gl.FRAMEBUFFER, cap.fb); gl.viewport(0, 0, w, h); this.scene(w, h, false); this.draw();
        // stretch the small picture over the canvas
        this.show(cap, null, W, H, w, h);
        this.wasQuick = true; this.send(); if (performance.now() - this.last > 160) { this.moving = false; this.pass = 0; this.tile = 0; }
        return;
      }
      if (this.pass >= this.passes) return;
      const ts = 192, nx = Math.ceil(W / ts), ny = Math.ceil(H / ts), acc = this.target('acc', W, H, this.half);
      gl.bindFramebuffer(gl.FRAMEBUFFER, acc.fb); gl.viewport(0, 0, W, H); this.scene(W, H, true); const j = this.pass; gl.uniform2f(this.main.u.uJit, j ? halton(j, 2) - .5 : 0, j ? halton(j, 3) - .5 : 0);
      gl.enable(gl.SCISSOR_TEST); if (j) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (j + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
      const order = this.tiles && this.tiles.k === nx + 'x' + ny ? this.tiles : (this.tiles = Object.assign(Array.from({ length: nx * ny }, (_, i) => i).sort((a, b) => Math.hypot(a % nx - nx / 2, (a / nx | 0) - ny / 2) - Math.hypot(b % nx - nx / 2, (b / nx | 0) - ny / 2)), { k: nx + 'x' + ny }));
      const done = []; for (let n = 0; n < this.batch && this.tile < order.length; n++) { const i = order[this.tile++], r = [(i % nx) * ts, (i / nx | 0) * ts, ts, ts]; done.push(r); gl.scissor(...r); this.draw(); }
      gl.disable(gl.BLEND); if (j) gl.disable(gl.SCISSOR_TEST);
      if (!j) { for (const r of done) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...r); this.show(acc, null, W, H); } gl.disable(gl.SCISSOR_TEST); }
      if (this.tile >= order.length) { this.tile = 0; this.pass++; if (j) this.show(acc, null, W, H); }
      this.wasQuick = false; this.send();
    }
    send() { const gl = this.gl; this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.sent = performance.now(); }
    get still() { return !this.moving && this.pass >= this.passes; }

    pick(px, py) {
      const gl = this.gl; if (!this.ready()) return null; const t = this.target('one', 1, 1, false); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, 1, 1); this.scene(this.cw, this.ch, false);
      gl.uniform1i(this.main.u.uMode, 1); gl.uniform2f(this.main.u.uPick, px, this.ch - py); this.draw(); const b = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); if (!b[0]) return null;
      const d = (b[1] / 256 + b[2] / 65536 + b[3] / 255 / 65536) * 200, r = this.ray(px, py); return { part: b[0] - 1, at: r.o.map((v, i) => v + r.d[i] * d), t: d };
    }
    // which: -1 everything, i one part in place, 100+i one part before it is turned, sized and moved
    field(which, o, cell, nx, ny, z0, count, range) {
      const gl = this.gl; if (this.fieldFor !== this.good) { if (this.fp) gl.deleteProgram(this.fp); this.fp = this.link(this.build(this.good + FIELD)); this.fieldFor = this.good; }
      const cols = Math.max(1, Math.min(count, Math.floor(2048 / nx))), rows = Math.ceil(count / cols), W = cols * nx, H = rows * ny, t = this.target('grid', W, H, false), p = this.fp;
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, W, H); this.shape(p, this.wall || 0); gl.uniform3f(p.u.uO, ...o); gl.uniform1f(p.u.uCell, cell); gl.uniform1f(p.u.uZ0, z0); gl.uniform1f(p.u.uRange, range); gl.uniform3i(p.u.uG, nx, ny, cols); gl.uniform1i(p.u.uWhich, which); this.draw();
      const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); const out = [];
      for (let s = 0; s < count; s++) { const a = new Float32Array(nx * ny), cx = (s % cols) * nx, cy = (s / cols | 0) * ny; for (let y = 0, k = 0; y < ny; y++) for (let x = 0, q = ((cy + y) * W + cx) * 4; x < nx; x++, q += 4) a[k++] = ((b[q] * 65536 + b[q + 1] * 256 + b[q + 2]) / 16777215 * 2 - 1) * range; out.push(a); }
      return out;
    }
    bounds(which, near) {
      if (!this.ready()) return null; const n = 104, c = .3, o = [-15.45, -15.45, -15.45], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], lim = near || c * .9;
      for (let z = 0; z < n; z += 52) this.field(which, o, c, n, n, z, 52, 1).forEach((a, s) => { for (let k = 0; k < a.length; k++) if (a[k] < lim) { const p = [o[0] + c * (k % n), o[1] + c * (k / n | 0), o[2] + c * (z + s)]; for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; } } });
      return hi[0] < lo[0] ? null : { lo, hi, open: lo.some((v) => v < -15.3) || hi.some((v) => v > 15.3) };
    }
    async mesh(which, box, cell, tick) {
      const o = box.lo.map((v) => v - cell * 2), n = box.hi.map((v, i) => Math.ceil((v - o[i]) / cell) + 3), per = Math.max(1, Math.min(48, Math.floor(2048 / n[0]) * Math.max(1, Math.floor(2048 / n[1])))); let buf = [], at = 0; const [nx, ny, nz] = n;
      const get = async (z) => { if (z >= at + buf.length || !buf.length) { at = z; buf = this.field(which, o, cell, nx, ny, z, Math.min(per, nz - z), cell * 6); await new Promise((r) => setTimeout(r)); if (tick) tick(z / nz); }
        const a = buf[z - at]; if (z === 0 || z === nz - 1) a.fill(cell); else { for (let x = 0; x < nx; x++) a[x] = a[(ny - 1) * nx + x] = Math.max(a[x], cell * .5); for (let y = 0; y < ny; y++) { a[y * nx] = Math.max(a[y * nx], cell * .5); a[y * nx + nx - 1] = Math.max(a[y * nx + nx - 1], cell * .5); } } return a; };
      const m = await window.KMesh.surfaceNets(nx, ny, nz, get); for (let i = 0; i < m.pos.length; i++) m.pos[i] = o[i % 3] + m.pos[i] * cell; return m;
    }
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  // turn = [x, y, z] degrees, applied x then y then z. Returned row by row (local → world), which GL reads as the inverse.
  function rot([a, b, c]) { const r = Math.PI / 180, sa = Math.sin(a * r), ca = Math.cos(a * r), sb = Math.sin(b * r), cb = Math.cos(b * r), sc = Math.sin(c * r), cc = Math.cos(c * r); return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca]; }
  function unrot(m) { const d = 180 / Math.PI, b = Math.asin(Math.max(-1, Math.min(1, -m[6]))); return [Math.atan2(m[7], m[8]) * d, b * d, Math.atan2(m[3], m[0]) * d]; }
  window.KView = { View, rot, unrot, rgb, write };
})();
