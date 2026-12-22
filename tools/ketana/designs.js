// The parts you can add, and the designs Ketana starts with.
(() => {
  const C = { silver: '#cfd3dc', iron: '#4a4752', black: '#1d1b22', blood: '#b80f2a', violet: '#5a2a9e', midnight: '#24449c', venom: '#4f9a2c', ember: '#e2581a', gold: '#d9a033', bone: '#e4d9bf' };
  let n = 0; const id = () => 'p' + Date.now().toString(36) + (n++).toString(36);
  const base = (o) => ({ id: id(), name: 'Part', color: C.silver, kind: 'eq', off: false, carve: false, pos: [0, 0, 0], size: [1, 1, 1], turn: [0, 0, 0], mx: false, my: false, mz: false, mh: 0, ...o });
  const R = (s, n, r) => (n ? { s, n, r } : { s });
  const ornament = (o = {}) => base({ kind: 'julia', name: 'Ornament', color: C.violet, re: -.52, im: .765, depth: 2.35, thick: .0015, detail: 32, ...o });
  const blade = (o = {}, v = {}) => { v = { L: 9.4, W: .36, D: .12, T: .16, G: .035, C: 0, ...v }; return base({ name: 'Blade', color: C.silver, rows: [
    R(`L = ${v.L}`, 'length', [2, 14]), R(`W = ${v.W}`, 'width', [.1, 1.2]), R(`D = ${v.D}`, 'thickness', [.04, .5]), R(`T = ${v.T}`, 'point', [.03, .95]), R(`G = ${v.G}`, 'groove', [0, .15]), R(`C = ${v.C}`, 'curve', [-3, 3]),
    R('t = (−.9 − z)/L'), R('v = y − C t²'), R('w = W (1 − .18 t) max(0, min(1, (1 − t)/T))^.7'), R('d = D (1 − .4 t)'), R('g = G (1 − S(3|v|/W)) (1 − S(5t − 3))'),
    R('B = max((|v|/w + |x|/d − 1) w d/√(w² + d²), |x| − .75 d + g, −L t, L (t − 1))')], ...o }); };
  const grip = (o = {}, v = {}) => { v = { R: .27, H: 1.6, E: 1.8, A: 0, ...v }; return base({ name: 'Grip', color: C.blood, rows: [
    R(`R = ${v.R}`, 'radius', [.1, .8]), R(`H = ${v.H}`, 'half length', [.4, 4]), R(`E = ${v.E}`, 'flatness', [1, 4]), R(`A = ${v.A}`, 'cord wrap', [0, .08]),
    R('ρ = √(E x² + y²)'), R('h = cyl(ρ, R − .03, z − .72, H − .03) − .03'), R('Q = h − A |sin(9z + 2x)|')], ...o }); };
  const ring = (o = {}, a = .7, b = .12) => base({ name: 'Ring', color: C.gold, rows: [R(`a = ${a}`, 'radius', [.1, 3]), R(`b = ${b}`, 'thickness', [.02, .8]), R('O = ring(P, a, b)')], ...o });
  const ball = (o = {}, r = .5) => base({ name: 'Ball', color: C.blood, rows: [R(`r = ${r}`, 'radius', [.05, 3]), R('O = ball(P, r)')], ...o });
  const plate = (o = {}) => base({ name: 'Disc', color: C.iron, rows: [R('a = .95', 'radius', [.2, 3]), R('b = .07', 'half height', [.02, 1]), R('O = cyl(√(x² + y²), a, z, b)')], ...o });
  const wave = (o = {}) => base({ name: 'Equation', color: C.venom, rows: [R('r = .8', 'size', [.2, 3]), R('k = 7', 'waves', [1, 20]), R('g = sin(k x) cos(k y) + sin(k y) cos(k z) + sin(k z) cos(k x)'), R('F = max(|g|/k − .04, ball(P, r))')], ...o });

  const longsword = () => ({ name: 'Batwing longsword', melt: .03, parts: [
    blade(), grip({}, { A: .03 }),
    ornament({ name: 'Guard', color: C.iron, pos: [0, .85, -.7], size: [1.05, 1.05, 1.05], turn: [27.6, 0, 0], mx: true, my: true, mz: true, mh: -.85 }),
    ornament({ name: 'Wings', color: C.violet, pos: [0, 1.15, .7], size: [1.1, 1.1, 1.2], turn: [-75, 0, 0], mx: true, my: true }),
    ornament({ name: 'Pommel', color: C.blood, im: .738, pos: [0, .08, 2.5], size: [.55, .52, .62], mx: true, my: true })] });
  const katana = () => ({ name: 'Ketana', melt: .02, parts: [
    blade({}, { L: 9.8, W: .3, D: .11, T: .1, G: .03, C: 1.1 }), grip({ color: C.black }, { R: .25, H: 1.95, E: 1.7, A: .045 }),
    ornament({ name: 'Tsuba', color: C.gold, re: -.123, im: .745, pos: [.12, .3, -1.02], size: [.6, .6, .5], turn: [0, 90, 0], depth: .14, thick: .02, mx: true, my: true }),
    ornament({ name: 'Pommel', color: C.blood, im: .738, pos: [0, .03, 2.72], size: [.42, .42, .5], mx: true, my: true })] });
  const wand = () => ({ name: 'Sceptre of thorns', melt: .05, parts: [
    grip({ name: 'Staff', color: C.iron }, { R: .17, H: 5, E: 1, A: .03 }),
    ornament({ name: 'Crown', color: C.blood, re: -.2, im: .8, pos: [0, .15, 6.1], size: [1.25, 1.25, 1.5], turn: [90, 0, 0], mx: true, my: true }),
    ball({ color: C.gold, pos: [0, 0, 6.6] }, .38),
    ornament({ name: 'Foot', color: C.blood, im: .738, pos: [0, .1, -4.2], size: [.6, .6, .6], turn: [180, 0, 0], mx: true, my: true })] });
  window.KDesigns = { C, id, base, ornament, blade, grip, ring, ball, plate, wave,
    starts: [['Batwing longsword', longsword], ['Ketana', katana], ['Sceptre of thorns', wand], ['Just one ornament', () => ({ name: 'Ornament', melt: .09, parts: [ornament({ size: [2, 2, 2] })] })]],
    adds: [['Ornament', 'a fractal you steer', () => ornament({ size: [1.17, 1.17, 1.17], turn: [21.5, 0, 0], depth: 0 })], ['Blade', '', () => blade()], ['Grip', '', () => grip()], ['Disc', '', () => plate()], ['Ring', '', () => ring()], ['Ball', '', () => ball()], ['Equation', 'write your own', () => wave()]] };
})();
