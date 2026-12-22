// Turns Ketana's shape (a grid of distances, read back from the graphics card) into real meshes and files.
(() => {
  class Grow { constructor(T, n = 65536) { this.T = T; this.a = new T(n); this.n = 0; } push(...v) { if (this.n + v.length > this.a.length) { const b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; } done() { return this.a.slice(0, this.n); } }

  // The 12 edges of a cube: edge = axis*4 + (offset along the next axis) + 2*(offset along the one after).
  // For each of the 256 ways its corners can be inside or outside, which crossed edges belong to the same sheet of surface.
  const OTHER = [[1, 2], [0, 2], [0, 1]], EDGE = [];
  for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) { const c0 = ((q & 1) << OTHER[a][0]) | ((q >> 1) << OTHER[a][1]); EDGE.push([c0, c0 | 1 << a]); }
  const SHEET = Array.from({ length: 256 }, (_, mask) => {
    const on = (c) => (mask >> c) & 1, up = EDGE.map((_, i) => i), find = (i) => (up[i] === i ? i : find(up[i])), cross = EDGE.map(([a, b]) => on(a) !== on(b));
    for (let a = 0; a < 3; a++) for (let side = 0; side < 2; side++) {
      const f = EDGE.map((e, i) => i).filter((i) => cross[i] && EDGE[i].every((c) => ((c >> a) & 1) === side));
      if (f.length === 2) up[find(f[0])] = find(f[1]);
      if (f.length === 4) for (let c = 0; c < 8; c++) if (on(c) && ((c >> a) & 1) === side) { const g = f.filter((i) => EDGE[i].includes(c)); up[find(g[0])] = find(g[1]); }
    }
    const ids = [], of = EDGE.map((_, i) => { if (!cross[i]) return -1; const r = find(i); let k = ids.indexOf(r); if (k < 0) k = ids.push(r) - 1; return k; });
    return { of, n: ids.length };
  });

  // Surface nets, one point per sheet per cell (so thin strands that nearly touch stay separate and watertight), one quad per crossed grid edge.
  // slice(z) → Float32Array(nx*ny), called in order. Returns { pos, quads } in grid units.
  async function surfaceNets(nx, ny, nz, slice, tick) {
    const pos = new Grow(Float32Array), quads = new Grow(Uint32Array);
    let lo = await slice(0), hi, prev = new Int32Array(nx * ny * 12), cur = new Int32Array(nx * ny * 12);
    const c = new Float32Array(8), acc = new Float32Array(16);
    for (let z = 0; z < nz - 1; z++) {
      hi = await slice(z + 1);
      for (let y = 0; y < ny - 1; y++) for (let x = 0, i = y * nx; x < nx - 1; x++, i++) {
        c[0] = lo[i]; c[1] = lo[i + 1]; c[2] = lo[i + nx]; c[3] = lo[i + nx + 1]; c[4] = hi[i]; c[5] = hi[i + 1]; c[6] = hi[i + nx]; c[7] = hi[i + nx + 1];
        let mask = 0; for (let k = 0; k < 8; k++) if (c[k] < 0) mask |= 1 << k;
        if (mask === 0 || mask === 255) continue;
        const sh = SHEET[mask], first = pos.n / 3; acc.fill(0);
        for (let e = 0; e < 12; e++) {
          const k = sh.of[e]; if (k < 0) continue; const [a, b] = EDGE[e], t = c[a] / (c[a] - c[b]), ax = e >> 2;
          acc[k * 4] += (a & 1) + (ax === 0 ? t : 0); acc[k * 4 + 1] += ((a >> 1) & 1) + (ax === 1 ? t : 0); acc[k * 4 + 2] += ((a >> 2) & 1) + (ax === 2 ? t : 0); acc[k * 4 + 3]++;
          cur[i * 12 + e] = first + k;
        }
        for (let k = 0; k < sh.n; k++) { const n = acc[k * 4 + 3]; pos.push(x + acc[k * 4] / n, y + acc[k * 4 + 1] / n, z + acc[k * 4 + 2] / n); }
        const s0 = mask & 1, quad = (a, b, d, e, f) => { if (f) quads.push(e, d, b, a); else quads.push(a, b, d, e); };
        if (s0 !== ((mask >> 1) & 1) && y > 0 && z > 0) quad(cur[i * 12], cur[(i - nx) * 12 + 1], prev[(i - nx) * 12 + 3], prev[i * 12 + 2], !s0);
        if (s0 !== ((mask >> 2) & 1) && x > 0 && z > 0) quad(cur[i * 12 + 4], prev[i * 12 + 6], prev[(i - 1) * 12 + 7], cur[(i - 1) * 12 + 5], !s0);
        if (s0 !== ((mask >> 4) & 1) && x > 0 && y > 0) quad(cur[i * 12 + 8], cur[(i - 1) * 12 + 9], cur[(i - nx - 1) * 12 + 11], cur[(i - nx) * 12 + 10], !s0);
      }
      lo = hi; [prev, cur] = [cur, prev];
      if (tick) await tick(z / nz);
    }
    return { pos: pos.done(), quads: quads.done() };
  }

  // keep only the biggest connected piece; returns { mesh, dropped }
  function biggestPiece(m) {
    const n = m.pos.length / 3, up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i;
    const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
    for (let q = 0; q < m.quads.length; q += 4) { const r = find(m.quads[q]); for (let k = 1; k < 4; k++) up[find(m.quads[q + k])] = r; }
    const count = new Map(); for (let i = 0; i < n; i++) { const r = find(i); count.set(r, (count.get(r) || 0) + 1); }
    if (count.size < 2) return { mesh: m, dropped: 0 };
    const best = [...count].sort((a, b) => b[1] - a[1])[0][0], map = new Int32Array(n).fill(-1), pos = new Grow(Float32Array), quads = new Grow(Uint32Array);
    for (let i = 0; i < n; i++) if (find(i) === best) { map[i] = pos.n / 3; pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); }
    for (let q = 0; q < m.quads.length; q += 4) if (map[m.quads[q]] >= 0) quads.push(map[m.quads[q]], map[m.quads[q + 1]], map[m.quads[q + 2]], map[m.quads[q + 3]]);
    return { mesh: { pos: pos.done(), quads: quads.done() }, dropped: count.size - 1 };
  }
  function triangles(m) { const t = new Uint32Array(m.quads.length / 4 * 6); for (let q = 0, o = 0; q < m.quads.length; q += 4) { const [a, b, c, d] = m.quads.subarray(q, q + 4); t.set([a, b, c, a, c, d], o); o += 6; } return t; }
  function normals(pos, tri) {
    const N = new Float32Array(pos.length);
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return N;
  }

  function stl(m) {
    const t = triangles(m), n = t.length / 3, b = new ArrayBuffer(84 + n * 50), d = new DataView(b), p = m.pos; d.setUint32(80, n, true);
    for (let i = 0, o = 84; i < n; i++, o += 50) {
      const a = t[i * 3] * 3, e = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3;
      const ux = p[e] - p[a], uy = p[e + 1] - p[a + 1], uz = p[e + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
      [x / l, y / l, z / l, p[a], p[a + 1], p[a + 2], p[e], p[e + 1], p[e + 2], p[c], p[c + 1], p[c + 2]].forEach((v, k) => d.setFloat32(o + k * 4, v, true));
    }
    return new Uint8Array(b);
  }
  // parts: [{ name, color: [r,g,b] 0-1 linear, mesh }], z up. metal: 0-1
  function glb(parts, scale, metal) {
    const bins = [], views = [], acc = [], J = { asset: { version: '2.0', generator: 'Ketana' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [] }; let off = 0;
    const add = (arr, target) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); bins.push(u); views.push({ buffer: 0, byteOffset: off, byteLength: u.length, target }); off += u.length; return views.length - 1; };
    parts.forEach((q, i) => {
      const t = triangles(q.mesh), n = q.mesh.pos.length, P = new Float32Array(n), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let k = 0; k < n; k += 3) { const v = [q.mesh.pos[k] * scale, q.mesh.pos[k + 2] * scale, -q.mesh.pos[k + 1] * scale]; for (let a = 0; a < 3; a++) { P[k + a] = v[a]; mn[a] = Math.min(mn[a], P[k + a]); mx[a] = Math.max(mx[a], P[k + a]); } }
      acc.push({ bufferView: add(P, 34962), componentType: 5126, count: n / 3, type: 'VEC3', min: mn, max: mx }, { bufferView: add(normals(P, t), 34962), componentType: 5126, count: n / 3, type: 'VEC3' }, { bufferView: add(t, 34963), componentType: 5125, count: t.length, type: 'SCALAR' });
      J.materials.push({ name: q.name, pbrMetallicRoughness: { baseColorFactor: [...q.color, 1], metallicFactor: metal, roughnessFactor: .35 } });
      J.meshes.push({ name: q.name, primitives: [{ attributes: { POSITION: i * 3, NORMAL: i * 3 + 1 }, indices: i * 3 + 2, material: i }] });
      J.nodes.push({ name: q.name, mesh: i }); J.scenes[0].nodes.push(i);
    });
    J.accessors = acc; J.bufferViews = views; J.buffers = [{ byteLength: off }];
    let js = new TextEncoder().encode(JSON.stringify(J)); const pad = (4 - js.length % 4) % 4; if (pad) { const k = new Uint8Array(js.length + pad).fill(32); k.set(js); js = k; }
    const out = new Uint8Array(28 + js.length + off), d = new DataView(out.buffer);
    d.setUint32(0, 0x46546c67, true); d.setUint32(4, 2, true); d.setUint32(8, out.length, true); d.setUint32(12, js.length, true); d.setUint32(16, 0x4e4f534a, true); out.set(js, 20);
    let o = 20 + js.length; d.setUint32(o, off, true); d.setUint32(o + 4, 0x004e4942, true); o += 8; for (const b of bins) { out.set(b, o); o += b.length; }
    return out;
  }
  // one OBJ group per part, quads kept
  function obj(parts, mtlName) {
    const enc = new TextEncoder(), chunks = [enc.encode(`# Ketana, millimetres, Z up\nmtllib ${mtlName}\n`)]; let base = 1;
    for (const q of parts) {
      let s = `o ${q.name}\ng ${q.name}\nusemtl ${q.name}\n`; const p = q.mesh.pos, f = q.mesh.quads, flush = () => { chunks.push(enc.encode(s)); s = ''; };
      for (let i = 0; i < p.length; i += 3) { s += `v ${p[i].toFixed(4)} ${p[i + 1].toFixed(4)} ${p[i + 2].toFixed(4)}\n`; if (s.length > 1e6) flush(); }
      for (let i = 0; i < f.length; i += 4) { s += `f ${f[i] + base} ${f[i + 1] + base} ${f[i + 2] + base} ${f[i + 3] + base}\n`; if (s.length > 1e6) flush(); }
      flush(); base += p.length / 3;
    }
    const mtl = parts.map((q) => `newmtl ${q.name}\nKd ${q.srgb.map((v) => v.toFixed(3)).join(' ')}\n`).join('\n');
    return { obj: join(chunks), mtl: enc.encode(mtl) };
  }
  function join(list) { const n = list.reduce((a, b) => a + b.length, 0), o = new Uint8Array(n); let k = 0; for (const b of list) { o.set(b, k); k += b.length; } return o; }

  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  async function zip(files) {
    const parts = [], dir = []; let off = 0; const now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    for (const [name, raw0] of files) {
      const raw = typeof raw0 === 'string' ? new TextEncoder().encode(raw0) : raw0, nm = new TextEncoder().encode(name); let data = raw, m = 0;
      if (window.CompressionStream) { try { data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); m = 8; } catch (e) { data = raw; m = 0; } }
      const h = new DataView(new ArrayBuffer(26)), w = (o, v, n) => (n === 2 ? h.setUint16(o, v, true) : h.setUint32(o, v, true));
      w(0, 20, 2); w(2, 0x800, 2); w(4, m, 2); w(6, tm, 2); w(8, dt, 2); w(10, crc(raw), 4); w(14, data.length, 4); w(18, raw.length, 4); w(22, nm.length, 2); w(24, 0, 2);
      const head = new Uint8Array(h.buffer); parts.push(new Uint8Array([80, 75, 3, 4]), head, nm, data);
      const tail = new DataView(new ArrayBuffer(12)); tail.setUint32(8, off, true); dir.push(new Uint8Array([80, 75, 1, 2, 20, 0]), head.slice(0, 26), new Uint8Array(2), new Uint8Array(tail.buffer).slice(2 - 2, 12), nm);
      off += 30 + nm.length + data.length;
    }
    const cd = join(dir), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cd.length, true); end.setUint32(16, off, true);
    return new Blob([...parts, cd, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  window.KMesh = { surfaceNets, biggestPiece, triangles, stl, glb, obj, zip };
})();
