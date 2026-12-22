// Ketana's equation engine: turns typed lines like  w = .36 (1 - .15 t)  into shader code, and into pretty HTML.
// Every plain number becomes a slot in a uniform array, so dragging a slider never recompiles the shader.
(() => {
  // name: [argument types, result type]. 1 = number, 3 = point, 'n' = any size (the result follows it)
  const FN = {
    min: [['n', 'n'], 'n', 'many'], max: [['n', 'n'], 'n', 'many'], abs: [['n'], 'n'], sqrt: [['n'], 'n'], sin: [['n'], 'n'], cos: [['n'], 'n'], tan: [['n'], 'n'],
    exp: [['n'], 'n'], log: [['n'], 'n'], floor: [['n'], 'n'], sign: [['n'], 'n'], atan: [['n', 'n'], 'n'], mod: [['n', 'n'], 'n'], clamp: [['n', 'n', 'n'], 'n'],
    mix: [['n', 'n', 1], 'n'], length: [['n'], 1], S: [['n'], 'n'], smin: [[1, 1, 1], 1], smax: [[1, 1, 1], 1],
    ball: [[3, 1], 1], box: [[3, 3], 1], ring: [[3, 1, 1], 1], cyl: [[1, 1, 1, 1], 1], turn: [[3, 1], 3], J: [[3, 1, 1], 1],
  };
  const GL = { sqrt: 'k_sqrt', log: 'k_log', S: 'k_S', smin: 'k_smin', smax: 'k_smax', ball: 'k_ball', box: 'k_box', ring: 'k_ring', cyl: 'k_cyl', turn: 'k_turn', J: 'k_J' };
  const WORDS = Object.keys(FN).concat(['pi']).filter((w) => w.length > 1).sort((a, b) => b.length - a.length);
  const SUP = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 }, SUB = '₀₁₂₃₄₅₆₇₈₉';
  const LETTER = /[A-Za-z\u0370-\u03ffℓ]/;
  const err = (m) => { throw new Error(m); };

  function lex(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i));
      if (num) { out.push({ t: 'num', v: parseFloat(num[0]), s: num[0] }); i += num[0].length; continue; }
      if (c in SUP) { let v = ''; while (s[i] in SUP) v += SUP[s[i++]]; out.push({ t: 'op', v: '^' }, { t: 'num', v: +v, s: v }); continue; }
      if (LETTER.test(c)) {
        const word = WORDS.find((w) => s.startsWith(w, i));
        if (word) { i += word.length; out.push(word === 'pi' ? { t: 'id', v: 'π', base: 'π', sub: '', pr: '' } : { t: 'fn', v: word }); continue; }
        i++; let sub = '', pr = '';
        if (s[i] === '_') { i++; while (i < s.length && /[A-Za-z0-9]/.test(s[i])) sub += s[i++]; }
        else while (i < s.length && (/\d/.test(s[i]) || SUB.includes(s[i]))) { sub += SUB.includes(s[i]) ? SUB.indexOf(s[i]) : s[i]; i++; }
        while (s[i] === "'" || s[i] === '′' || s[i] === '’') { pr += "'"; i++; }
        const v = c + (sub ? '_' + sub : '') + pr;
        if ((c === 'S' || c === 'J') && !sub && !pr && /^\s*\(/.test(s.slice(i))) out.push({ t: 'fn', v: c });
        else out.push({ t: 'id', v, base: c, sub, pr });
        continue;
      }
      const m = { '−': '-', '–': '-', '·': '*', '×': '*', '÷': '/', '[': '(', ']': ')' }[c] || c;
      if ('+-*/^(),|=.√'.includes(m)) { out.push({ t: 'op', v: m }); i++; continue; }
      err(`“${c}” isn’t something Ketana can read`);
    }
    return out;
  }

  // Parse + type-check in one go. ctx: { vars: Map(name → {gl, n}), num(v) → glsl for a number }
  function compileExpr(toks, ctx) {
    let i = 0; const inside = [];       // the bracket we are inside of, so | knows whether it opens or closes
    const peek = () => toks[i], isOp = (v) => toks[i] && toks[i].t === 'op' && toks[i].v === v;
    const need = (v) => { if (!isOp(v)) err(`There’s a “${v}” missing`); i++; };
    const T = (n) => (n === 1 ? 'float' : 'vec' + n);
    const pair = (a, b, op) => {
      if (a.n !== b.n && a.n !== 1 && b.n !== 1) err('These two have different numbers of parts, so they can’t be combined');
      const n = Math.max(a.n, b.n);
      return { n, g: `(${a.g}${op}${b.g})` };
    };
    function sum() {
      let a = product();
      while (isOp('+') || isOp('-')) { const op = toks[i++].v; const b = product(); a = pair(a, b, op); }
      return a;
    }
    const starts = () => { const k = peek(); if (!k) return false; if (k.t !== 'op') return true; if (k.v === '(' || k.v === '√') return true; return k.v === '|' && inside[inside.length - 1] !== '|'; };
    function product() {
      let a = unary();
      for (;;) {
        if (isOp('*')) { i++; a = pair(a, unary(), '*'); }
        else if (isOp('/')) { i++; const b = unary(); a = b.n === 1 ? { n: a.n, g: `(${a.g}/k_nz(${b.g}))` } : pair(a, b, '/'); }
        else if (starts()) a = pair(a, power(), '*');
        else return a;
      }
    }
    function unary() { if (isOp('-')) { i++; const a = unary(); return { n: a.n, g: `(-${a.g})` }; } if (isOp('+')) { i++; return unary(); } return power(); }
    function power() {
      let a = atom();
      while (isOp('.')) { i++; const k = peek(); const at = k && k.t === 'id' ? 'xyzw'.indexOf(k.v) : -1; if (at < 0 || at >= a.n) err('After a dot, use x, y or z'); i++; a = { n: 1, g: `${a.g}.${k.v}` }; }
      if (isOp('^')) {
        i++;
        if (peek() && peek().t === 'num' && Number.isInteger(peek().v) && peek().v >= 1 && peek().v <= 8) { const k = toks[i++].v; return { n: a.n, g: k === 1 ? a.g : `k_p${k}(${a.g})` }; }
        const b = unary(); if (b.n !== 1) err('A power has to be a single number');
        return { n: a.n, g: `pow(max(${a.g},${T(a.n)}(1e-6)),${T(a.n)}(${b.g}))` };
      }
      return a;
    }
    function atom() {
      const k = toks[i++]; if (!k) err('This line stops too early');
      if (k.t === 'num') return { n: 1, g: ctx.num(k.v) };
      if (k.t === 'id') { const v = ctx.vars.get(k.v); if (!v) err(`“${show(k)}” hasn’t been set on a line above`); return { n: v.n, g: v.gl }; }
      if (k.t === 'fn') return call(k.v);
      if (k.v === '√') { const a = power(); return { n: a.n, g: `k_sqrt(${a.g})` }; }
      if (k.v === '|') { inside.push('|'); const a = sum(); inside.pop(); need('|'); return a.n === 1 ? { n: 1, g: `abs(${a.g})` } : { n: 1, g: `length(${a.g})` }; }
      if (k.v === '(') {
        inside.push('('); const list = [sum()]; while (isOp(',')) { i++; list.push(sum()); } inside.pop(); need(')');
        if (list.length === 1) return list[0];
        if (list.length > 4 || list.some((a) => a.n !== 1)) err('A point is made of 2 or 3 numbers, like (x, y, z)');
        return { n: list.length, g: `vec${list.length}(${list.map((a) => a.g).join(',')})` };
      }
      err(`“${k.v}” is in an unexpected place`);
    }
    function call(name) {
      const f = FN[name]; if (!isOp('(')) err(`${name} needs brackets after it, like ${name}(…)`);
      i++; inside.push('('); const a = [sum()]; while (isOp(',')) { i++; a.push(sum()); } inside.pop(); need(')');
      const want = f[0].length;
      if (f[2] ? a.length < want : a.length !== want) err(`${name} takes ${want} thing${want > 1 ? 's' : ''} between its brackets`);
      const n = Math.max(1, ...a.filter((_, j) => (f[0][Math.min(j, want - 1)]) === 'n').map((v) => v.n));
      const args = a.map((v, j) => {
        const w = f[0][Math.min(j, want - 1)];
        if (w === 'n') { if (v.n === n) return v.g; if (v.n === 1) return `vec${n}(${v.g})`; err(`The parts inside ${name} don’t match`); }
        if (v.n !== w) err(w === 3 ? `${name} needs a point here, like P or (x, y, z)` : `${name} needs a single number here`);
        return v.g;
      });
      const g = GL[name] || name, rn = f[1] === 'n' ? n : f[1];
      if (f[2]) return { n: rn, g: args.reduce((p, q) => `${g}(${p},${q})`) };
      return { n: rn, g: `${g}(${args.join(',')})` };
    }
    const r = sum(); if (i < toks.length) err(toks[i].v === ')' || toks[i].v === '|' ? `There’s an extra “${toks[i].v}”` : `“${toks[i].s || toks[i].v}” is in an unexpected place`);
    return r;
  }

  const show = (k) => (k.t === 'id' ? k.base + k.sub + k.pr : k.v);
  // rows: ['a = 1', …] → { body: glsl for a float function of vec3 u, errors: [per row] }
  function compileRows(rows, num) {
    const vars = new Map([['x', { gl: 'u.x', n: 1 }], ['y', { gl: 'u.y', n: 1 }], ['z', { gl: 'u.z', n: 1 }], ['P', { gl: 'u', n: 3 }], ['π', { gl: '3.14159265', n: 1 }]]);
    const errors = [], out = []; let last = null;
    rows.forEach((src, r) => {
      errors[r] = null;
      if (!src.trim()) return;
      try {
        const toks = lex(src), eq = toks.findIndex((k) => k.t === 'op' && k.v === '=');
        if (eq !== 1 || toks[0].t !== 'id') err('Start the line with a letter and =, like  a = 2');
        if ('xyzπP'.includes(toks[0].v)) err(`${toks[0].v} is already taken: it’s the ${toks[0].v === 'π' ? 'number pi' : 'position in space'}`);
        const e = compileExpr(toks.slice(2), { vars, num });
        const id = `v${r}`; out.push(`${e.n === 1 ? 'float' : 'vec' + e.n} ${id}=${e.g};`);
        vars.set(toks[0].v, { gl: id, n: e.n }); last = { id, n: e.n, r };
      } catch (e) { errors[r] = e.message; }
    });
    if (last && last.n !== 1 && !errors[last.r]) errors[last.r] = 'The last line has to come out as one number: below 0 is solid';
    const ok = last && last.n === 1 && errors.every((e) => !e);
    return { ok, body: ok ? out.join('') + `return ${last.id};` : null, errors };
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function pretty(src) {
    let k; try { k = lex(src); } catch (e) { return esc(src); }
    const idh = (q) => `<i>${q.base}${q.pr.replace(/'/g, '′')}</i>${q.sub ? `<sub>${q.sub}</sub>` : ''}`;
    const one = (j) => { const q = k[j]; if (q.t === 'num') return q.s; if (q.t === 'id') return idh(q); if (q.t === 'fn') return `<span class="fn">${q.v}</span>`; return { '-': '−', '*': ' · ' }[q.v] || q.v; };
    let h = '', depthAbs = 0;
    for (let j = 0; j < k.length; j++) {
      const q = k[j], p = k[j - 1];
      if (q.t === 'op' && q.v === '^') {
        let s = '', n = j + 1; if (k[n] && k[n].v === '-') { s += '−'; n++; }
        if (k[n] && k[n].v === '(') { let d = 0; do { if (k[n].v === '(') d++; if (k[n].v === ')') d--; s += one(n++); } while (n < k.length && d > 0); } else if (k[n]) s += one(n++);
        h += `<sup>${s}</sup>`; j = n - 1; continue;
      }
      if (q.t === 'op' && '+-='.includes(q.v)) { const bin = q.v === '=' || (p && (p.t !== 'op' || p.v === ')' || (p.v === '|' && !depthAbs))); h += bin ? ` ${one(j)} ` : one(j); continue; }
      if (q.t === 'op' && q.v === ',') { h += ', '; continue; }
      if (q.t === 'op' && q.v === '|') { depthAbs ^= 1; if (depthAbs && p && (p.t !== 'op' || p.v === ')')) h += ' '; h += '|'; continue; }
      if (p && (p.t !== 'op' || p.v === ')' || (p.v === '|' && !depthAbs)) && (q.t !== 'op' || q.v === '(' || q.v === '√') && !(p.t === 'fn') ) h += ' ';
      h += one(j);
    }
    return h;
  }
  // "a = 2.5" → {name, v}; anything else → null. These lines get a slider.
  function constant(src) { const m = /^\s*(\S+?)\s*=\s*([-−]?\s*(?:\d+\.?\d*|\.\d+))\s*$/.exec(src); return m ? { name: m[1], v: parseFloat(m[2].replace(/[−\s]/g, (c) => (c === '−' ? '-' : ''))) } : null; }

  // the functions the equations can call, in shader code
  const vecs = ['float', 'vec2', 'vec3', 'vec4'];
  const LIB = vecs.map((T) => `
${T} k_sqrt(${T} a){return sqrt(max(a,${T}(0.)));} ${T} k_log(${T} a){return log(max(a,${T}(1e-9)));} ${T} k_S(${T} a){return smoothstep(${T}(0.),${T}(1.),a);}
${T} k_p2(${T} a){return a*a;} ${T} k_p3(${T} a){return a*a*a;} ${T} k_p4(${T} a){a*=a;return a*a;} ${T} k_p5(${T} a){return a*k_p4(a);} ${T} k_p6(${T} a){a*=a;return a*a*a;} ${T} k_p7(${T} a){return a*k_p6(a);} ${T} k_p8(${T} a){a*=a;a*=a;return a*a;}`).join('') + `
float k_nz(float a){return abs(a)<1e-5?(a<0.?-1e-5:1e-5):a;}
float k_smin(float a,float b,float k){k=max(k,1e-5);float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float k_smax(float a,float b,float k){return -k_smin(-a,-b,k);}
float k_ball(vec3 p,float r){return length(p)-r;}
float k_box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float k_ring(vec3 p,float R,float r){return length(vec2(length(p.xy)-R,p.z))-r;}
float k_cyl(float a,float r,float l,float h){vec2 d=vec2(a-r,abs(l)-h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
vec3 k_turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.y,c*p.y-s*p.x,p.z);}
// distance to a quaternion Julia set  q -> q*q + c, with q = (y, z, x): the y-z plane is the flat, familiar Julia set
float julia(vec3 u,vec2 c,int n){
  vec3 q=u.yzx;float r2=dot(q,q),dr=1.;
  for(int i=0;i<48;i++){if(i>=n||r2>1e4)break;dr*=4.*r2;q=vec3(q.x*q.x-q.y*q.y-q.z*q.z,2.*q.x*q.yz)+vec3(c,0.);r2=dot(q,q);}
  float r=sqrt(r2);return max(.5*log(max(r,1e-6))*r/sqrt(max(dr,1e-9)),-.15);
}
float k_J(vec3 u,float a,float b){return julia(u,vec2(a,b),32)-.0015;}
`;
  window.KMath = { compileRows, pretty, constant, LIB, functions: Object.keys(FN) };
})();
