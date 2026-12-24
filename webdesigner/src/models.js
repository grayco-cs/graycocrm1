/* Shared pieces: door fronts, hardware, cabinets, counters, windows, lights, the room shell and styling props.
   Local frame for anything on a wall: x along the wall, y up, z out into the room (0 = the wall). */
const Mo = {};
const PI = Math.PI, CH = 0.87, BD = 0.58;
Mo.front = function (B, part, slot, x0, x1, y0, y1, z, style, o) {
  o = o || {}; const g = 0.0015; x0 += g; x1 -= g; y0 += g; y1 -= g; const w = x1 - x0, h = y1 - y0, T = 0.02, wide = w > h * 1.25, R = { rot: wide, uo: x0 + (Math.round(x0 * 37) % 5) * 0.013, vo: y0 * 0.2 };
  if (!o.noback) B.bx(part, 'x_gap', x0 - g, x1 + g, y0 - g, y1 + g, z - 0.004, z + 0.0015, 0);
  if ((style === 'slab' && !o.glass) || w < 0.16 || h < 0.13) { B.bx(part, slot, x0, x1, y0, y1, z, z + T, 0.002, R); return; }
  const s = Math.min(o.glass ? 0.05 : style === 'slim' ? 0.028 : 0.062, w * 0.22, h * 0.3);
  B.bx(part, slot, x0, x0 + s, y0, y1, z, z + T, 0.002, { uo: x0 * 2.3 }); B.bx(part, slot, x1 - s, x1, y0, y1, z, z + T, 0.002, { uo: x1 * 2.9 });
  B.bx(part, slot, x0 + s, x1 - s, y0, y0 + s, z, z + T, 0.002, { rot: true, vo: y0 }); B.bx(part, slot, x0 + s, x1 - s, y1 - s, y1, z, z + T, 0.002, { rot: true, vo: y1 });
  if (o.glass) { B.bx(part, '#glass', x0 + s, x1 - s, y0 + s, y1 - s, z + 0.008, z + 0.012, 0); if (o.glass === 2) { B.bx(part, slot, x0 + s, x1 - s, y0 + h * 0.62, y0 + h * 0.62 + 0.016, z + 0.004, z + 0.016, 0.001); B.bx(part, slot, (x0 + x1) / 2 - 0.008, (x0 + x1) / 2 + 0.008, y0 + s, y1 - s, z + 0.004, z + 0.016, 0.001); } return; }
  B.bx(part, slot, x0 + s, x1 - s, y0 + s, y1 - s, z, z + 0.008, 0, R);
  B.aolin((x0 + x1) / 2, y1 - s - 0.011, z + 0.0086, w - 2 * s, 0.022, 0, true);
  if (style === 'raised') B.bx(part, slot, x0 + s + 0.024, x1 - s - 0.024, y0 + s + 0.024, y1 - s - 0.024, z + 0.004, z + 0.017, 0.008, R);
  if (style === 'bead') { const n = Math.max(2, Math.round((w - 2 * s) / 0.05)), bw = (w - 2 * s) / n; for (let i = 0; i < n; i++) B.bx(part, slot, x0 + s + i * bw + 0.002, x0 + s + (i + 1) * bw - 0.002, y0 + s, y1 - s, z + 0.004, z + 0.013, 0.004); }
};
Mo.pull = function (B, part, type, x, y, z, vert, len, slot) {
  slot = slot || '@hardware'; len = len || 0.15;
  if (type === 'bar') { B.cyl(part, slot, 0.0055, len, x, y, z + 0.032, { rz: vert ? 0 : PI / 2, seg: 10 }); for (const s of [-1, 1]) B.cyl(part, slot, 0.0045, 0.03, x + (vert ? 0 : s * len * 0.36), y + (vert ? s * len * 0.36 : 0), z + 0.017, { rx: PI / 2, seg: 8 }); }
  else if (type === 'knob' || (type === 'cup' && vert)) B.lathe(part, slot, [[0, 0], [0.007, 0], [0.007, 0.012], [0.016, 0.019], [0.017, 0.026], [0.011, 0.031], [0, 0.032]], x, y, z, { rx: PI / 2, seg: 14 });
  else if (type === 'cup') B.add(part, slot, new THREE.SphereGeometry(0.026, 14, 8, 0, PI * 2, 0, PI / 2), x, y - 0.012, z, 0, 0, 0, 1.9, 1.15, 0.85);
  else if (type === 'edge') B.box(part, slot, vert ? 0.012 : 0.1, vert ? 0.1 : 0.012, 0.03, x, y, z + 0.012, 0.002);
};
Mo.base = function (B, part, slot, x0, x1, K, type, o) {
  o = o || {}; const w = x1 - x0, z = BD, d0 = o.z0 || 0;
  B.bx(part, slot, x0, x1, 0.1, CH, d0, BD, 0.001, { uo: x0 }); B.bx(part, 'x_dark', x0 + 0.002, x1 - 0.002, 0, 0.1, d0 + 0.02, BD - 0.06, 0);
  if (type === 'blank') return;
  const edge = K.pull === 'edge';
  if (type === 'drawers') { const ys = [0.1, 0.385, 0.665, CH]; for (let i = 0; i < 3; i++) { Mo.front(B, part, slot, x0, x1, ys[i], ys[i + 1], z, K.door); Mo.pull(B, part, K.pull, (x0 + x1) / 2, edge ? ys[i + 1] - 0.008 : ys[i + 1] - (i === 2 ? 0.1 : 0.09), z + 0.02, false, Math.min(0.3, w * 0.4)); } return; }
  let top = CH; const n = w > 0.56 ? 2 : 1, dw = w / n;
  if (type !== 'sinkbase' && !o.full) { top = 0.7; for (let i = 0; i < n; i++) { Mo.front(B, part, slot, x0 + i * dw, x0 + (i + 1) * dw, top, CH, z, K.door); Mo.pull(B, part, K.pull, x0 + (i + 0.5) * dw, edge ? CH - 0.008 : (top + CH) / 2, z + 0.02, false, Math.min(0.16, dw * 0.4)); } }
  for (let i = 0; i < n; i++) { const a = x0 + i * dw, b = a + dw, left = n === 1 ? !!o.hingeLeft : i === 1; Mo.front(B, part, slot, a, b, 0.1, top, z, K.door); Mo.pull(B, part, K.pull, left ? a + 0.04 : b - 0.04, edge ? top - 0.008 : top - 0.13, z + 0.02, !edge, 0.15); }
};
Mo.upper = function (B, part, slot, x0, x1, K, o) {
  o = o || {}; const y0 = o.y0 == null ? 1.42 : o.y0, y1 = o.y1 || 2.32, d = o.d || 0.33, w = x1 - x0, n = w > 0.56 ? 2 : 1, dw = w / n, edge = K.pull === 'edge';
  if (o.glass) { B.bx(part, slot, x0, x1, y0, y0 + 0.02, 0, d, 0.001); B.bx(part, slot, x0, x1, y1 - 0.02, y1, 0, d, 0.001); B.bx(part, slot, x0, x0 + 0.018, y0, y1, 0, d, 0.001); B.bx(part, slot, x1 - 0.018, x1, y0, y1, 0, d, 0.001); B.bx(part, slot, x0, x1, y0, y1, 0, 0.012, 0);
    for (const sy of [y0 + (y1 - y0) / 3, y0 + (y1 - y0) * 2 / 3]) B.bx(part, slot, x0 + 0.018, x1 - 0.018, sy - 0.009, sy + 0.009, 0.012, d - 0.03, 0);
    const r = rng(Math.round(x0 * 97) + 5); for (let i = 0; i < 3; i++) { const sy = i === 0 ? y0 + 0.02 : y0 + (y1 - y0) * i / 3 + 0.009, px = x0 + 0.12 + r() * Math.max(0.01, w - 0.24); if (r() < 0.6) Mo.stack(B, px, sy, d * 0.5, 3 + Math.floor(r() * 4)); else for (let k = 0; k < 2; k++) B.lathe('_', '#clearbowl', [[0.012, 0], [0.03, 0.002], [0.034, 0.1], [0.032, 0.1], [0.028, 0.006], [0, 0.006]], px - 0.04 + k * 0.085, sy, d * 0.5, { seg: 12 }); }
  } else B.bx(part, slot, x0, x1, y0, y1, 0, d, 0.001, { uo: x0 });
  for (let i = 0; i < n; i++) { const a = x0 + i * dw, b = a + dw, left = n === 1 ? !!o.hingeLeft : i === 1; Mo.front(B, part, slot, a, b, y0, y1, d, K.door, { glass: o.glass ? 2 : 0 }); Mo.pull(B, part, K.pull, left ? a + 0.04 : b - 0.04, edge ? y0 + 0.008 : y0 + 0.12, d + 0.02, !edge, 0.15); }
};
Mo.slab = function (B, part, slot, x0, x1, z0, z1, y, t, holes) {
  const r = 0.004; if (x1 - x0 < 0.001) return; if (!holes || !holes.length) { B.bx(part, slot, x0, x1, y, y + t, z0, z1, r, { uo: x0 * 0.37, vo: z0 * 0.5 }); return; }
  const h = holes[0]; Mo.slab(B, part, slot, x0, h.x0, z0, z1, y, t); Mo.slab(B, part, slot, h.x1, x1, z0, z1, y, t, holes.slice(1)); B.bx(part, slot, h.x0, h.x1, y, y + t, z0, h.z0, r, { uo: h.x0 * 0.37 }); if (z1 - h.z1 > 0.002) B.bx(part, slot, h.x0, h.x1, y, y + t, h.z1, z1, r, { uo: h.x0 * 0.37, vo: 0.5 });
};
Mo.basin = function (B, part, mat, x0, x1, z0, z1, yTop, depth) { const t = 0.012, yb = yTop - depth; B.bx(part, mat, x0, x1, yb - t, yb, z0, z1, 0.002); B.bx(part, mat, x0 - t, x0, yb, yTop, z0, z1, 0.002); B.bx(part, mat, x1, x1 + t, yb, yTop, z0, z1, 0.002); B.bx(part, mat, x0, x1, yb, yTop, z0 - t, z0, 0.002); B.bx(part, mat, x0, x1, yb, yTop, z1, z1 + t, 0.002); B.cyl(part, 'x_chrome', 0.03, 0.004, (x0 + x1) / 2, yb + 0.003, (z0 + z1) / 2, { seg: 16 }); B.ao((x0 + x1) / 2, yb, (z0 + z1) / 2, (x1 - x0) * 1.1, (z1 - z0) * 1.1); };
Mo.kfaucet = function (B, part, model, x, y, z) {
  const s = '@faucet';
  if (model === 'goose') { B.cyl(part, s, 0.026, 0.05, x, y + 0.025, z, { rt: 0.021 }); B.tube(part, s, [[0, 0.04, 0], [0, 0.3, 0], [0, 0.4, 0.03], [0, 0.44, 0.11], [0, 0.4, 0.19], [0, 0.33, 0.2]], 0.013, x, y, z, { seg: 30 }); B.cyl(part, s, 0.016, 0.03, x, y + 0.32, z + 0.2); B.cyl(part, s, 0.007, 0.09, x + 0.05, y + 0.07, z, { rz: -1.1 }); }
  else if (model === 'spring') { B.cyl(part, s, 0.028, 0.06, x, y + 0.03, z, { rt: 0.022 }); B.cyl(part, s, 0.012, 0.5, x, y + 0.3, z); const pts = []; for (let i = 0; i <= 90; i++) { const a = i * 0.9, t = i / 90; pts.push([Math.cos(a) * 0.022, 0.5 + Math.sin(t * PI) * 0.1, 0.01 + t * 0.2 + Math.sin(a) * 0.004]); } B.tube(part, s, pts, 0.004, x, y, z, { seg: 180, rs: 6 }); B.tube(part, s, [[0, 0.52, 0], [0, 0.6, 0.1], [0, 0.5, 0.21], [0, 0.4, 0.21]], 0.008, x, y, z); B.cyl(part, s, 0.022, 0.09, x, y + 0.36, z + 0.21, { rt: 0.016 }); B.bx(part, s, x - 0.006, x + 0.006, y + 0.38, y + 0.4, z, z + 0.2, 0.002); B.cyl(part, s, 0.007, 0.09, x + 0.05, y + 0.08, z, { rz: -1.1 }); }
  else if (model === 'bridge') { for (const sx of [-0.1, 0.1]) { B.cyl(part, s, 0.02, 0.012, x + sx, y + 0.006, z); B.cyl(part, s, 0.011, 0.12, x + sx, y + 0.06, z); B.cyl(part, s, 0.016, 0.03, x + sx, y + 0.135, z); B.cyl(part, s, 0.005, 0.07, x + sx, y + 0.16, z, { rz: PI / 2 }); B.cyl(part, s, 0.005, 0.07, x + sx, y + 0.16, z, { rx: PI / 2 }); } B.cyl(part, s, 0.01, 0.2, x, y + 0.1, z, { rz: PI / 2 }); B.tube(part, s, [[0, 0.1, 0], [0, 0.27, 0], [0, 0.34, 0.03], [0, 0.36, 0.1], [0, 0.32, 0.17], [0, 0.27, 0.18]], 0.011, x, y, z); }
  else { B.bx(part, s, x - 0.02, x + 0.02, y, y + 0.34, z - 0.014, z + 0.014, 0.003); B.bx(part, s, x - 0.02, x + 0.02, y + 0.31, y + 0.34, z - 0.014, z + 0.21, 0.003); B.bx(part, s, x - 0.016, x + 0.016, y + 0.285, y + 0.31, z + 0.175, z + 0.205, 0.002); B.bx(part, s, x + 0.02, x + 0.075, y + 0.06, y + 0.074, z - 0.007, z + 0.007, 0.002); }
};
Mo.frustum = function (w0, d0, w1, d1, h) { const g = new THREE.BoxGeometry(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setX(i, p.getX(i) * (top ? w1 : w0)); p.setZ(i, (p.getZ(i) + 0.5) * (top ? d1 : d0)); } g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w0, u.getY(i) * h); return g; };
Mo.stack = function (B, x, y, z, n) { for (let i = 0; i < n; i++) B.cyl('_', 'x_ceramic', 0.085, 0.012, x, y + 0.006 + i * 0.014, z, { rt: 0.1, seg: 18 }); };
Mo.pendant = function (B, model, x, yc, z, drop, o) {
  const s = '@lights', y = yc - drop; o = o || {};
  if (model === 'linear') { const L = o.len || 1.3; for (const sx of [-L * 0.4, L * 0.4]) B.cyl('lights', s, 0.003, drop, x + sx, yc - drop / 2, z, { seg: 6 }); B.box('lights', s, L, 0.035, 0.05, x, y, z, 0.004); B.box('lights', '#bulb', L - 0.04, 0.006, 0.03, x, y - 0.02, z, 0); B.light(x, y - 0.1, z, { power: 1.3 }); B.glow(x - L * 0.25, y - 0.03, z, 0.5); B.glow(x + L * 0.25, y - 0.03, z, 0.5); return; }
  B.cyl('lights', s, 0.045, 0.02, x, yc - 0.01, z, { seg: 16 }); B.cyl('lights', 'x_dark', 0.0025, drop - 0.1, x, yc - (drop - 0.1) / 2, z, { seg: 6 });
  if (model === 'globe') { B.cyl('lights', s, 0.022, 0.07, x, y + 0.13, z, { rt: 0.014 }); B.sph('lights', '#clearbowl', 0.13, x, y, z); B.sph('lights', '#bulb', 0.032, x, y + 0.03, z); }
  else if (model === 'dome') { B.add('lights', s, new THREE.SphereGeometry(0.2, 24, 10, 0, PI * 2, 0, PI / 2), x, y - 0.05, z, 0, 0, 0, 1, 0.75, 1); B.add('lights', 'x_white', new THREE.SphereGeometry(0.195, 24, 10, 0, PI * 2, 0, PI / 2), x, y - 0.05, z, PI, 0, 0, 1, -0.74, 1); B.cyl('lights', s, 0.02, 0.06, x, y + 0.12, z); B.sph('lights', '#bulb', 0.04, x, y - 0.02, z); }
  else if (model === 'lantern') { const a = 0.11, h = 0.34; for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('lights', s, 0.012, h, 0.012, x + sx * a, y, z + sz * a, 0.001); for (const yy of [y - h / 2, y + h / 2]) { B.box('lights', s, a * 2 + 0.012, 0.012, 0.012, x, yy, z - a, 0.001); B.box('lights', s, a * 2 + 0.012, 0.012, 0.012, x, yy, z + a, 0.001); B.box('lights', s, 0.012, 0.012, a * 2, x - a, yy, z, 0.001); B.box('lights', s, 0.012, 0.012, a * 2, x + a, yy, z, 0.001); } B.add('lights', s, Mo.frustum(a * 2, a * 2, 0.03, 0.03, 0.09), x, y + h / 2 + 0.045, z - a); for (const sx of [-0.035, 0.035]) { B.cyl('lights', 'x_wax', 0.011, 0.09, x + sx, y - 0.06, z, { seg: 8 }); B.sph('lights', '#bulb', 0.016, x + sx, y + 0.005, z, 0.8, 1.5, 0.8); } }
  else { B.add('lights', 'x_shade', new THREE.CylinderGeometry(0.035, 0.21, 0.2, 64, 1, true), x, y, z); B.cyl('lights', s, 0.037, 0.05, x, y + 0.12, z, { seg: 24, rt: 0.02 }); B.sph('lights', '#bulb', 0.04, x, y - 0.03, z); }
  B.light(x, y - 0.12, z, { power: 1 }); B.glow(x, y - 0.02, z, model === 'globe' ? 0.55 : 0.4);
};
Mo.window = function (B, x, y0, w, h, o) {
  o = o || {}; const t = '@trim', f = 0.05, dz = 0.1;
  B.bx('wall', t, x - w / 2 - f, x + w / 2 + f, y0 + h, y0 + h + f, -dz, 0.02, 0.003); B.bx('wall', t, x - w / 2 - f, x + w / 2 + f, y0 - f, y0, -dz, o.door ? 0.02 : 0.05, 0.003);
  B.bx('wall', t, x - w / 2 - f, x - w / 2, y0, y0 + h, -dz, 0.02, 0.003); B.bx('wall', t, x + w / 2, x + w / 2 + f, y0, y0 + h, -dz, 0.02, 0.003);
  const cols = o.cols || Math.max(1, Math.round(w / 0.7)), rows = o.rows || 1;
  for (let i = 1; i < cols; i++) B.bx('wall', t, x - w / 2 + w * i / cols - 0.018, x - w / 2 + w * i / cols + 0.018, y0, y0 + h, -0.07, -0.03, 0.002);
  for (let i = 1; i <= rows - 1; i++) B.bx('wall', t, x - w / 2, x + w / 2, y0 + h * i / rows - 0.012, y0 + h * i / rows + 0.012, -0.065, -0.035, 0.002);
  B.bx('wall', '#winglass', x - w / 2, x + w / 2, y0, y0 + h, -0.052, -0.048, 0);
  (B.wins = B.wins || []).push({ pos: B.wp(x, y0 + h / 2, 0.03), dir: B.wp(x, y0 + h / 2, 1.03), w, h });
  return { x0: x - w / 2, x1: x + w / 2, y0, y1: y0 + h };
};
Mo.wall = function (B, slot, L, H, holes, o) {
  holes = (holes || []).slice().sort((a, b) => a.x0 - b.x0); let x = 0; const P = (a, b, y0, y1) => { if (b - a > 0.001 && y1 - y0 > 0.001) B.add('wall', slot, Kit.suv(new THREE.PlaneGeometry(b - a, y1 - y0), b - a, y1 - y0), (a + b) / 2, (y0 + y1) / 2, 0); };
  for (const h of holes) { P(x, h.x0, 0, H); P(h.x0, h.x1, 0, h.y0); P(h.x0, h.x1, h.y1, H); for (const s of [[h.x0, 1], [h.x1, -1]]) B.add('wall', slot, new THREE.PlaneGeometry(0.1, h.y1 - h.y0), s[0], (h.y0 + h.y1) / 2, -0.05, 0, s[1] * PI / 2); B.add('wall', slot, new THREE.PlaneGeometry(h.x1 - h.x0, 0.1), (h.x0 + h.x1) / 2, h.y1, -0.05, PI / 2); x = h.x1; }
  P(x, L, 0, H);
  if (!(o && o.nobase)) { let bx = 0; const BB = (a, b) => { if (b - a > 0.02) B.bx('wall', '@trim', a, b, 0, 0.1, 0, 0.012, 0.003); }; for (const h of holes) { if (h.y0 < 0.1) { BB(bx, h.x0); bx = h.x1; } } BB(bx, L); }
  B.aolin(L / 2, 0.11, 0.004, L, 0.22, 0, false); B.aolin(L / 2, H - 0.14, 0.004, L, 0.28, 0, true);
};
Mo.room = function (B, W, D, H, walls, o) {
  o = o || {};
  B.add('floor', '@floor', Kit.suv(new THREE.PlaneGeometry(W, D), W, D), 0, 0, 0, -PI / 2);
  if (!o.noceil) B.add('wall', o.ceil || 'x_ceil', Kit.suv(new THREE.PlaneGeometry(W, D), W, D), 0, H, 0, PI / 2);
  const def = { slot: '@wall', holes: [] }, w = (n) => Object.assign({}, def, walls[n] || {});
  B.push(-W / 2, 0, -D / 2, 0); Mo.wall(B, w('back').slot, W, H, w('back').holes); B.pop();
  B.push(-W / 2, 0, D / 2, PI / 2); Mo.wall(B, w('left').slot, D, H, w('left').holes); B.pop();
  B.push(W / 2, 0, -D / 2, -PI / 2); Mo.wall(B, w('right').slot, D, H, w('right').holes); B.pop();
  B.push(W / 2, 0, D / 2, PI); Mo.wall(B, w('front').slot, W, H, w('front').holes, { nobase: true }); B.pop();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.aolin(sx * (W / 2 - 0.003), H / 2, sz * (D / 2 - 0.09), 0.18, H, sx > 0 ? -PI / 2 : PI / 2, false);
};
Mo.beams = function (B, W, D, H, n, slot) { for (let i = 0; i < n; i++) { const z = -D / 2 + D * (i + 0.5) / n; B.box('wall', slot, W, 0.16, 0.13, 0, H - 0.08, z, 0.006, { rot: true, vo: i * 0.3 }); } };
Mo.plant = function (B, x, y, z, s, kind, seed) {
  const r = rng(seed || 7); s = s || 1;
  B.lathe('_', kind === 2 ? 'x_terracotta' : 'x_ceramic', [[0, 0], [0.07 * s, 0], [0.095 * s, 0.16 * s], [0.085 * s, 0.16 * s], [0.07 * s, 0.02 * s], [0, 0.02 * s]], x, y, z, { seg: 18 }); B.cyl('_', 'x_soil', 0.082 * s, 0.01, x, y + 0.14 * s, z, { seg: 14 });
  const n = kind === 3 ? 30 : 15;
  for (let i = 0; i < n; i++) { const a = r() * 6.283, t = 0.25 + r() * 0.75, h = (kind === 3 ? 0.9 : 0.42) * s * t, rad = (kind === 3 ? 0.32 : 0.2) * s * (0.4 + r() * 0.6), lx = x + Math.cos(a) * rad * 0.6, lz = z + Math.sin(a) * rad * 0.6, ly = y + 0.16 * s + h;
    B.cyl('_', 'x_leaf', 0.004 * s, h, x + Math.cos(a) * rad * 0.3, y + 0.15 * s + h / 2, z + Math.sin(a) * rad * 0.3, { rz: -Math.cos(a) * 0.3 * rad / h * 2, rx: Math.sin(a) * 0.3 * rad / h * 2, seg: 5 });
    const ls = (kind === 3 ? 0.085 : 0.06) * s * (0.7 + r() * 0.6); B.add('_', r() < 0.5 ? 'x_leaf' : 'x_leaf2', new THREE.SphereGeometry(ls, 16, 10), lx, ly, lz, (r() - 0.5) * 1.2, a, 0.5 + r() * 0.6, 1, 0.05, 0.5); }
};
Mo.bowl = function (B, x, y, z, fruit) { B.lathe('_', 'x_ceramic', [[0, 0], [0.06, 0], [0.13, 0.07], [0.14, 0.085], [0.13, 0.085], [0.055, 0.012], [0, 0.012]], x, y, z, { seg: 22 }); const r = rng(3); if (fruit) for (let i = 0; i < 6; i++) B.sph('_', fruit, 0.034, x + (r() - 0.5) * 0.13, y + 0.05 + (i > 3 ? 0.04 : 0), z + (r() - 0.5) * 0.13, 1, 0.88, 1.12); };
Mo.books = function (B, x, y, z, n, ry) { let yy = y; const m = ['x_book1', 'x_book2', 'x_cream', 'x_stonedark']; for (let i = 0; i < n; i++) { const h = 0.025 + (i % 2) * 0.01; B.box('_', m[i % 4], 0.2 - i * 0.012, h, 0.26 - i * 0.015, x, yy + h / 2, z, 0.003, { ry: (ry || 0) + i * 0.12 }); yy += h; } return yy; };
Mo.boards = function (B, x, y, z) { B.box('_', 'w_walnut', 0.3, 0.42, 0.022, x, y + 0.2, z + 0.03, 0.006, { rx: -0.14 }); B.box('_', 'w_oak', 0.22, 0.32, 0.02, x + 0.17, y + 0.155, z + 0.055, 0.006, { rx: -0.16 }); };
Mo.vase = function (B, x, y, z, s) { s = s || 1; B.lathe('_', 'x_ceramic', [[0, 0], [0.05 * s, 0], [0.085 * s, 0.1 * s], [0.07 * s, 0.22 * s], [0.035 * s, 0.28 * s], [0.045 * s, 0.31 * s], [0.035 * s, 0.31 * s], [0, 0.3 * s]], x, y, z, { seg: 20 }); const r = rng(11); for (let i = 0; i < 7; i++) { const a = r() * 6.28, l = (0.3 + r() * 0.25) * s, t = 0.25 + r() * 0.3; B.cyl('_', 'x_leaf', 0.003, l, x + Math.cos(a) * t * l * 0.5, y + 0.3 * s + l * 0.45, z + Math.sin(a) * t * l * 0.5, { rz: -Math.cos(a) * t, rx: Math.sin(a) * t, seg: 5 }); B.add('_', i % 2 ? 'x_leaf2' : 'x_leaf', new THREE.SphereGeometry(0.05 * s, 8, 6), x + Math.cos(a) * t * l, y + 0.3 * s + l * 0.9, z + Math.sin(a) * t * l, r(), a, 0.8, 1, 0.1, 0.5); } };
Mo.crock = function (B, x, y, z) { B.lathe('_', 'x_stonedark', [[0, 0], [0.06, 0], [0.065, 0.15], [0.058, 0.15], [0.055, 0.01], [0, 0.01]], x, y, z, { seg: 16 }); const r = rng(5); for (let i = 0; i < 5; i++) { const a = r() * 6.28; B.cyl('_', 'w_oak', 0.006, 0.3, x + Math.cos(a) * 0.03, y + 0.2, z + Math.sin(a) * 0.03, { rz: Math.cos(a) * 0.2, rx: Math.sin(a) * 0.2, seg: 6 }); B.sph('_', 'w_oak', 0.022, x + Math.cos(a) * 0.06, y + 0.36, z + Math.sin(a) * 0.06, 1, 1.5, 0.4); } };
Mo.kettle = function (B, x, y, z) { B.lathe('_', 'x_steel', [[0, 0], [0.095, 0], [0.1, 0.03], [0.085, 0.11], [0.05, 0.14], [0.02, 0.145], [0.02, 0.16], [0, 0.165]], x, y, z, { seg: 20 }); B.tube('_', 'x_dark', [[-0.07, 0.12, 0], [-0.06, 0.2, 0], [0, 0.235, 0], [0.06, 0.2, 0], [0.07, 0.12, 0]], 0.008, x, y, z); B.cyl('_', 'x_steel', 0.012, 0.09, x + 0.1, y + 0.09, z, { rz: -0.9, rt: 0.008 }); };
Mo.stool = function (B, x, z, ry, mat) { B.push(x, 0, z, ry || 0); B.cyl('_', 'w_oak', 0.17, 0.035, 0, 0.665, 0, { seg: 24, rt: 0.175 }); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a), s = Math.sin(a); B.cyl('_', mat, 0.01, 0.655, c * 0.15, 0.325, s * 0.15, { rz: c * 0.1, rx: -s * 0.1, seg: 10 }); } B.add('_', mat, Kit.torus(0.175, 0.007), 0, 0.24, 0, PI / 2); B.ao(0, 0, 0, 0.6, 0.6); B.pop(); };
Mo.rug = function (B, x, z, w, d, mat) { B.box('_', mat || 'x_rug', w, 0.012, d, x, 0.006, z, 0.005); B.ao(x, 0, z, w * 1.12, d * 1.15); };
Mo.art = function (B, x, y, w, h, hue) { B.bx('_', 'x_dark', x - w / 2, x + w / 2, y - h / 2, y + h / 2, 0.002, 0.03, 0.002); B.bx('_', 'x_white', x - w / 2 + 0.02, x + w / 2 - 0.02, y - h / 2 + 0.02, y + h / 2 - 0.02, 0.03, 0.033, 0); B.bx('_', hue || 'x_book1', x - w * 0.22, x + w * 0.22, y - h * 0.25, y + h * 0.2, 0.033, 0.035, 0); B.aolin(x, y - h / 2 - 0.03, 0.003, w, 0.07, 0, true); };
