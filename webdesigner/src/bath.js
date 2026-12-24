/* Bathroom: vanity wall, wet corner with glass shower, tub, toilet, lights and styling. */
const Bath = (function () {
  const VT = 0.86, VD = 0.53;
  function panel(B, part, slot, x0, x1, y0, y1) { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) B.bx(part, slot, x0, x1, y0, y1, 0.001, 0.011, 0, { uo: x0, vo: y0 }); }
  function faucet(B, S, x, y, z, wallY) {
    const m = S.faucet.model, f = '@faucet', P = 'faucet';
    if (m === 'wall') { B.cyl(P, f, 0.03, 0.012, x, wallY, 0.02, { rx: PI / 2, seg: 20 }); B.cyl(P, f, 0.011, 0.19, x, wallY, 0.11, { rx: PI / 2, seg: 14 }); B.cyl(P, f, 0.012, 0.03, x, wallY - 0.012, 0.2, { seg: 12 }); for (const sx of [-0.11, 0.11]) { B.cyl(P, f, 0.026, 0.012, x + sx, wallY, 0.02, { rx: PI / 2, seg: 18 }); B.cyl(P, f, 0.012, 0.05, x + sx, wallY, 0.045, { rx: PI / 2, seg: 12 }); B.box(P, f, 0.07, 0.012, 0.012, x + sx, wallY, 0.07, 0.004); } return; }
    if (m === 'tall') { B.cyl(P, f, 0.024, 0.01, x, y + 0.005, z, { seg: 20 }); B.cyl(P, f, 0.016, 0.3, x, y + 0.15, z, { seg: 16 }); B.cyl(P, f, 0.011, 0.15, x, y + 0.27, z + 0.07, { rx: PI / 2, seg: 12 }); B.cyl(P, f, 0.005, 0.07, x + 0.03, y + 0.2, z, { rz: -PI / 2, seg: 8 }); return; }
    if (m === 'wide') { B.cyl(P, f, 0.022, 0.03, x, y + 0.015, z, { seg: 18, rt: 0.016 }); B.tube(P, f, [[0, 0.03, 0], [0, 0.17, 0], [0, 0.21, 0.04], [0, 0.2, 0.1], [0, 0.15, 0.125]], 0.011, x, y, z); for (const sx of [-0.1, 0.1]) { B.cyl(P, f, 0.02, 0.035, x + sx, y + 0.018, z, { seg: 16, rt: 0.014 }); B.box(P, f, 0.07, 0.011, 0.011, x + sx, y + 0.045, z, 0.004); B.box(P, f, 0.011, 0.011, 0.07, x + sx, y + 0.045, z, 0.004); } return; }
    B.cyl(P, f, 0.024, 0.012, x, y + 0.006, z, { seg: 20 }); B.cyl(P, f, 0.019, 0.11, x, y + 0.06, z, { seg: 16, rt: 0.017 }); B.tube(P, f, [[0, 0.1, 0], [0, 0.15, 0.03], [0, 0.155, 0.09], [0, 0.125, 0.125]], 0.011, x, y, z); B.box(P, f, 0.014, 0.012, 0.075, x, y + 0.13, z - 0.03, 0.004, { rx: 0.5 });
  }
  function vanity(B, S, x0, x1, H) {
    const m = S.vanity.model, c = '@vanity', P = 'vanity', K = S.vanity, w = x1 - x0, top = VT - 0.03, two = S.layout.sinks === 'two' && w > 1.35;
    let y0 = 0.1;
    if (m === 'floating') { y0 = 0.34; B.bx(P, c, x0, x1, y0, top, 0.01, VD - 0.022, 0.003); B.aolin((x0 + x1) / 2, y0 - 0.1, 0.02, w, 0.2, 0, true); }
    else if (m === 'furniture') { y0 = 0.2; B.bx(P, c, x0, x1, y0, top, 0.01, VD - 0.022, 0.003); for (const sx of [x0 + 0.04, x1 - 0.04]) for (const sz of [0.05, VD - 0.06]) B.cyl(P, c, 0.022, 0.2, sx, 0.1, sz, { rt: 0.03, seg: 12 }); }
    else if (m === 'console') { y0 = top - 0.2; B.bx(P, c, x0, x1, y0, top, 0.01, VD - 0.022, 0.003); for (const sx of [x0 + 0.02, x1 - 0.02]) for (const sz of [0.03, VD - 0.04]) B.cyl(P, '@hardware', 0.011, y0, sx, y0 / 2, sz, { seg: 10 }); B.bx(P, c, x0 + 0.02, x1 - 0.02, 0.22, 0.245, 0.03, VD - 0.04, 0.003); for (let i = 0; i < 3; i++) B.box('_', 'fb_linen', 0.3, 0.07, 0.24, x0 + 0.25 + i * 0.02, 0.28 + i * 0.07, VD / 2, 0.02); B.box('_', 'x_wicker', 0.34, 0.22, 0.28, x1 - 0.3, 0.356, VD / 2, 0.02); }
    else { B.bx(P, c, x0, x1, 0.1, top, 0.01, VD - 0.022, 0.003); B.bx(P, 'x_dark', x0 + 0.01, x1 - 0.01, 0, 0.1, 0.03, VD - 0.08, 0); }
    const n = Math.max(2, Math.round(w / 0.5)), dw = w / n, zf = VD - 0.022, pull = (x, y, v, len) => { if (K.pull !== 'none') Mo.pull(B, P, K.pull, x, y, zf + 0.02, v, len); };
    for (let i = 0; i < n; i++) { const a = x0 + i * dw, b = a + dw;
      if (m === 'console') { Mo.front(B, P, c, a, b, y0, top, zf, K.door === 'glass' ? 'slab' : K.door); pull((a + b) / 2, (y0 + top) / 2, false, Math.min(0.2, dw * 0.4)); }
      else if (m === 'floating' || (m === 'furniture' && i % 2 === 0 && n > 2)) { const mid = (y0 + top) / 2; Mo.front(B, P, c, a, b, mid, top, zf, K.door); Mo.front(B, P, c, a, b, y0, mid, zf, K.door); pull((a + b) / 2, top - 0.07, false, Math.min(0.22, dw * 0.45)); pull((a + b) / 2, mid - 0.07, false, Math.min(0.22, dw * 0.45)); }
      else { Mo.front(B, P, c, a, b, y0, top, zf, K.door); pull(i % 2 ? a + 0.05 : b - 0.05, top - 0.14, true, 0.14); } }
    const sk = S.top.sink, t = '@top', xs = two ? [x0 + w * 0.27, x0 + w * 0.73] : [(x0 + x1) / 2];
    if (sk === 'trough') { const a = x0 + 0.12, b = x1 - 0.12; B.bx('top', t, x0 - 0.008, x1 + 0.008, top, VT + 0.07, 0, 0.09, 0.003); B.bx('top', t, x0 - 0.008, x1 + 0.008, top, VT + 0.07, VD - 0.06, VD, 0.003); B.bx('top', t, x0 - 0.008, a, top, VT + 0.07, 0.09, VD - 0.06, 0.003); B.bx('top', t, b, x1 + 0.008, top, VT + 0.07, 0.09, VD - 0.06, 0.003); B.bx('top', t, a, b, top, top + 0.02, 0.09, VD - 0.06, 0.001); for (const x of xs) B.cyl('top', '@faucet', 0.022, 0.004, x, top + 0.022, VD / 2 + 0.01, { seg: 16 }); }
    else { B.bx('top', t, x0 - 0.008, x1 + 0.008, top, VT, 0, VD, 0.004); B.bx('top', t, x0 - 0.008, x1 + 0.008, VT, VT + 0.08, 0, 0.018, 0.003);
      for (const x of xs) { if (sk === 'vessel') { B.lathe('top', 'x_porcelain', [[0, 0.012], [0.07, 0.012], [0.19, 0.1], [0.2, 0.125], [0.19, 0.125], [0.075, 0.03], [0, 0.03]], x, VT, VD / 2 + 0.02, { seg: 36 }); B.cyl('top', '@faucet', 0.02, 0.004, x, VT + 0.034, VD / 2 + 0.02, { seg: 14 }); }
        else { B.lathe('top', 'x_porcelain', [[0, -0.12], [0.1, -0.115], [0.19, -0.05], [0.215, 0.002], [0.235, 0.002], [0.235, 0.0035], [0.2, 0.0035], [0.18, -0.045], [0.09, -0.1], [0, -0.104]], x, VT, VD / 2 + 0.02, { seg: 36, sz: 0.74 }); B.cyl('top', '@faucet', 0.02, 0.004, x, VT - 0.1, VD / 2 + 0.02, { seg: 14 }); } } }
    const fy = sk === 'trough' ? VT + 0.07 : VT, wallY = VT + (sk === 'vessel' ? 0.3 : 0.22);
    for (const x of xs) faucet(B, S, x, fy, sk === 'vessel' ? 0.07 : 0.06, wallY);
    return { xs, y0, fy };
  }
  function frame(B, x, cy, w, h, z, f) { const t = 0.016; B.bx('mirror', f, x - w / 2 - t, x + w / 2 + t, cy + h / 2, cy + h / 2 + t, 0.002, z + 0.012, 0.002); B.bx('mirror', f, x - w / 2 - t, x + w / 2 + t, cy - h / 2 - t, cy - h / 2, 0.002, z + 0.012, 0.002); B.bx('mirror', f, x - w / 2 - t, x - w / 2, cy - h / 2, cy + h / 2, 0.002, z + 0.012, 0.002); B.bx('mirror', f, x + w / 2, x + w / 2 + t, cy - h / 2, cy + h / 2, 0.002, z + 0.012, 0.002); }
  function mirrorAt(B, S, x, w) {
    const m = S.mirror.model, f = '@mirror', P = 'mirror', z = 0.03; let mw, mh, cy, shape = m;
    if (m === 'round') { mw = mh = Math.min(0.8, w); cy = 1.58; B.add(P, f, Kit.torus(mw / 2, 0.011, 0, 96), x, cy, z); }
    else if (m === 'wide') { mw = w; mh = 0.95; cy = 1.56; shape = 'rect'; frame(B, x, cy, mw, mh, z, f); }
    else if (m === 'rect') { mw = Math.min(0.68, w); mh = 0.95; cy = 1.58; frame(B, x, cy, mw, mh, z, f); }
    else { mw = m === 'pill' ? Math.min(0.5, w) : Math.min(0.62, w); mh = m === 'pill' ? 1.1 : 1.02; cy = 1.6; const r = mw / 2, pts = []; if (m === 'pill') for (let i = 0; i <= 20; i++) { const a = PI + i / 20 * PI; pts.push([Math.cos(a) * r, -mh / 2 + r + Math.sin(a) * r, 0]); } else pts.push([-r, -mh / 2, 0], [r, -mh / 2, 0]); for (let i = 0; i <= 20; i++) { const a = i / 20 * PI; pts.push([Math.cos(a) * r, mh / 2 - r + Math.sin(a) * r, 0]); } B.tube(P, f, pts, 0.011, x, cy, z, { closed: true, seg: 90 }); }
    B.mirror(shape, mw - 0.012, mh - 0.012, x, cy, z + 0.002, 0); return { w: mw, h: mh, cy };
  }
  function sconces(B, S, x, mi, H) {
    const m = S.lights.model, f = '@lights', P = 'lights', sx = mi.w / 2 + 0.17;
    if (m === 'bar') { const L = Math.min(mi.w * 0.9, 0.8), y = mi.cy + mi.h / 2 + 0.16; B.box(P, f, 0.12, 0.05, 0.02, x, y, 0.012, 0.004); B.cyl(P, f, 0.008, 0.07, x, y, 0.05, { rx: PI / 2, seg: 8 }); B.cyl(P, '#opal', 0.028, L, x, y, 0.09, { rz: PI / 2, seg: 20 }); for (const e of [-1, 1]) B.cyl(P, f, 0.03, 0.012, x + e * L / 2, y, 0.09, { rz: PI / 2, seg: 20 }); B.light(x, y - 0.05, 0.3, { power: 1.3, dist: 4.5 }); B.glow(x, y, 0.1, 0.7); return; }
    for (const e of [-1, 1]) { const lx = x + e * sx, y = mi.cy + 0.08;
      if (m === 'pendant') { Mo.pendant(B, 'globe', lx, H, 0.22, H - y - 0.1, { small: 1 }); continue; }
      if (m === 'tube') { B.box(P, f, 0.05, 0.14, 0.016, lx, y, 0.01, 0.004); B.cyl(P, f, 0.006, 0.05, lx, y, 0.04, { rx: PI / 2, seg: 8 }); B.cyl(P, '#opal', 0.024, 0.42, lx, y, 0.065, { seg: 20 }); for (const t of [-1, 1]) B.cyl(P, f, 0.026, 0.018, lx, y + t * 0.218, 0.065, { seg: 20 }); }
      else { B.cyl(P, f, 0.045, 0.012, lx, y, 0.008, { rx: PI / 2, seg: 24 }); B.tube(P, f, [[0, 0, 0.01], [0, 0, 0.09], [0, 0.03, 0.11], [0, 0.07, 0.11]], 0.007, lx, y, 0); B.cyl(P, f, 0.022, 0.02, lx, y + 0.075, 0.11, { seg: 14 }); B.sph(P, '#opal', 0.075, lx, y + 0.15, 0.11); }
      B.light(lx, y + 0.1, 0.3, { power: 0.9, dist: 4 }); B.glow(lx, y + 0.1, 0.12, 0.55); }
  }
  function toilet(B, S, x, z0) {
    const m = S.toilet.model, c = 'x_porcelain', P = 'toilet', bz = m === 'wallhung' ? 0.3 : 0.5;
    if (m === 'wallhung') { B.box(P, 'x_steel', 0.24, 0.16, 0.012, x, 1.02, z0 + 0.008, 0.004); for (const sx of [-0.05, 0.05]) B.cyl(P, 'x_steel', 0.032, 0.006, x + sx, 1.02, z0 + 0.016, { rx: PI / 2, seg: 18 }); B.lathe(P, c, [[0, 0.2], [0.1, 0.2], [0.17, 0.27], [0.185, 0.4], [0, 0.4]], x, 0, z0 + bz, { seg: 28, sz: 1.42 }); }
    else if (m === 'classic') { B.lathe(P, c, [[0, 0], [0.11, 0], [0.12, 0.03], [0.085, 0.13], [0.1, 0.22], [0.175, 0.33], [0.185, 0.4], [0, 0.4]], x, 0, z0 + bz, { seg: 28, sz: 1.38 }); B.box(P, c, 0.4, 0.37, 0.18, x, 0.6, z0 + 0.1, 0.03); B.box(P, c, 0.42, 0.03, 0.2, x, 0.8, z0 + 0.1, 0.012); B.cyl(P, 'x_steel', 0.012, 0.04, x - 0.15, 0.72, z0 + 0.2, { rx: PI / 2, seg: 10 }); }
    else { B.box(P, c, 0.34, 0.4, 0.58, x, 0.2, z0 + 0.36, 0.06); B.box(P, c, 0.38, 0.36, 0.17, x, 0.6, z0 + 0.095, 0.03); B.box(P, c, 0.4, 0.028, 0.19, x, 0.794, z0 + 0.095, 0.012); B.cyl(P, 'x_steel', 0.02, 0.008, x, 0.812, z0 + 0.095, { seg: 16 }); }
    B.lathe(P, c, [[0, 0.4], [0.185, 0.4], [0.192, 0.412], [0.185, 0.425], [0, 0.425]], x, 0, z0 + bz, { seg: 28, sz: 1.4 }); B.lathe(P, c, [[0, 0.427], [0.188, 0.427], [0.19, 0.44], [0.17, 0.448], [0, 0.45]], x, 0, z0 + bz, { seg: 28, sz: 1.4 });
    B.ao(x, 0, z0 + 0.35, 0.6, 0.85); B.block(x - 0.25, x + 0.25, z0, z0 + 0.75);
    B.cyl('_', '@faucet', 0.008, 0.14, x + 0.42, 0.72, z0 + 0.07, { rx: PI / 2, seg: 8 }); B.cyl('_', 'x_white', 0.055, 0.1, x + 0.42, 0.72, z0 + 0.1, { rz: PI / 2, seg: 20 });
  }
  function tub(B, S, x, z, ry, L) {
    const m = S.tub.model, c = '@tub', P = 'tub', f = '@faucet'; B.push(x, 0, z, ry);
    const filler = (fx, fz) => { B.cyl(P, f, 0.03, 0.01, fx, 0.005, fz, { seg: 16 }); B.cyl(P, f, 0.014, 0.95, fx, 0.475, fz, { seg: 14 }); B.tube(P, f, [[0, 0.95, 0], [0, 1.0, 0.02], [0, 1.0, 0.16], [0, 0.94, 0.2]], 0.013, fx, 0, fz); B.cyl(P, f, 0.008, 0.07, fx + 0.035, 0.8, fz, { rz: PI / 2, seg: 8 }); };
    if (m === 'alcove') { B.bx(P, 'x_porcelain', -L / 2, L / 2, 0, 0.54, -0.38, 0.38, 0.012); B.bx(P, 'x_dark', -L / 2 + 0.09, L / 2 - 0.09, 0.535, 0.548, -0.29, 0.29, 0.02); B.cyl(P, f, 0.013, 0.14, -L / 2 + 0.12, 0.62, 0, { seg: 12 }); B.tube(P, f, [[0, 0.68, 0], [0.03, 0.71, 0], [0.13, 0.7, 0], [0.16, 0.66, 0]], 0.012, -L / 2 + 0.12, 0, 0); }
    else if (m === 'rect') { const w = 0.4, t = 0.035; B.bx(P, c, -L / 2, L / 2, 0.02, 0.1, -w, w, 0.02); B.bx(P, c, -L / 2, L / 2, 0.1, 0.58, -w, -w + t, 0.014); B.bx(P, c, -L / 2, L / 2, 0.1, 0.58, w - t, w, 0.014); B.bx(P, c, -L / 2, -L / 2 + t, 0.1, 0.58, -w + t, w - t, 0.014); B.bx(P, c, L / 2 - t, L / 2, 0.1, 0.58, -w + t, w - t, 0.014); B.bx(P, 'x_porcelain', -L / 2 + t, L / 2 - t, 0.1, 0.14, -w + t, w - t, 0); filler(-L / 2 - 0.12, 0); }
    else { const R = L / 2, sl = m === 'slipper', prof = [[0, sl ? 0.18 : 0.05], [R * 0.72, sl ? 0.18 : 0.05], [R * 0.9, 0.24], [R * 0.985, 0.5], [R, 0.6], [R * 0.985, 0.612], [R * 0.955, 0.6], [R * 0.9, 0.36], [R * 0.72, 0.22], [0, 0.2]];
      const g = Kit.lathe(prof, 48); if (sl) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const xx = p.getX(i), yy = p.getY(i); if (yy > 0.4) p.setY(i, yy + Math.max(0, xx / R) * 0.2 * ((yy - 0.4) / 0.22)); } g.computeVertexNormals(); }
      B.add(P, c, g, 0, 0, 0, 0, 0, 0, 1, 1, 0.47); B.add(P, 'x_porcelain', new THREE.CircleGeometry(R * 0.8, 40), 0, 0.225, 0, -PI / 2, 0, 0, 1, 0.47, 1);
      if (sl) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.sph(P, f, 0.05, sx * R * 0.55, 0.05, sz * 0.24, 1, 1, 1); B.cyl(P, f, 0.03, 0.12, sx * R * 0.55, 0.12, sz * 0.22, { rt: 0.045, seg: 10 }); }
      filler(-R - 0.1, 0.05); }
    B.ao(0, 0, 0, L * 1.15, 1.05); B.block(-L / 2 - 0.05, L / 2 + 0.05, -0.45, 0.45); B.pop();
  }
  function build(B, S) {
    const L = S.layout, dm = DIMS.bath[L.size], W = dm[0], D = dm[1], H = 2.6, sh = L.shape, hasSh = sh !== 'tub', hasTub = sh !== 'shower', wt = '@walltile', ext = S.walltile.extent;
    const lw = { x: D * 0.5, y0: 1.15, w: Math.min(1.1, D - 1.2), h: 0.95 };
    Mo.room(B, W, D, H, { left: { holes: [{ x0: lw.x - lw.w / 2, x1: lw.x + lw.w / 2, y0: lw.y0, y1: lw.y0 + lw.h }] }, back: { slot: '@accent' } });
    B.push(-W / 2, 0, D / 2, PI / 2); Mo.window(B, lw.x, lw.y0, lw.w, lw.h, { rows: 1 }); const sf = B.wp(lw.x, lw.y0 + lw.h * 0.6, 0); B.pop();
    B.sun = { from: sf.clone().add(new THREE.Vector3(-2.4, 3.6, 0.7)), to: sf.clone().add(new THREE.Vector3(1.7, -lw.y0 - lw.h * 0.6, -0.4)) };
    const SW = 1.05, SD = Math.min(1.5, D - 1.2), wet0 = hasSh ? W - SW : W;
    B.push(-W / 2, 0, -D / 2, 0);
    if (ext === 'wet') { if (hasSh) panel(B, 'walltile', wt, wet0 - 0.02, W, 0, H); } else panel(B, 'walltile', wt, 0, W, 0, H);
    if (ext === 'wains') { B.pop(); B.push(-W / 2, 0, D / 2, PI / 2); panel(B, 'walltile', wt, 0, D, 0, 1.1); B.pop(); B.push(-W / 2, 0, -D / 2, 0); }
    const two = L.sinks === 'two', vw = Math.min(two ? 1.65 : 1.15, wet0 - 1.25), vx0 = 0.32, vx1 = vx0 + vw, vc = (vx0 + vx1) / 2;
    const v = vanity(B, S, vx0, vx1, H); B.block(vx0 - 0.05, vx1 + 0.05, 0, VD + 0.05);
    if (S.mirror.model === 'wide' || v.xs.length === 1) { const mi = mirrorAt(B, S, vc, vw - 0.1); sconces(B, S, vc, mi, H); }
    else { let mi; for (const x of v.xs) mi = mirrorAt(B, S, x, vw / 2 - 0.25); if (S.lights.model === 'bar') for (const x of v.xs) sconces(B, S, x, mi, H); else sconces(B, S, vc, { w: (v.xs[1] - v.xs[0]) + mi.w, h: mi.h, cy: mi.cy }, H); }
    B.view('vanity', 'Vanity', [vc + 0.5, 1.5, 2.1], [vc, 1.15, 0.1]);
    B.lathe('_', 'x_stonedark', [[0, 0], [0.03, 0], [0.034, 0.1], [0.02, 0.12], [0.012, 0.15], [0, 0.15]], vx0 + 0.12, v.fy, 0.14, { seg: 14 }); Mo.vase(B, vx1 - 0.13, v.fy, 0.15, 0.55);
    const tx = (vx1 + wet0) / 2 + 0.05; if (wet0 - vx1 > 0.75) toilet(B, S, tx, 0);
    if (hasSh) {
      const x0 = wet0, f = '@faucet', gl = { clear: '#glass', frosted: '#frost', reeded: '#reeded' }[S.shower.glass], fr = S.shower.frame, P = 'shower', GH = 2.05;
      B.pop(); B.push(W / 2, 0, -D / 2, -PI / 2); panel(B, 'walltile', wt, 0, SD + 0.02, 0, H); B.pop(); B.push(-W / 2, 0, -D / 2, 0);
      B.bx(P, '@top', x0 - 0.05, x0 + 0.02, 0, 0.06, 0, SD + 0.05, 0.004); B.bx(P, '@top', x0 - 0.05, W, 0, 0.06, SD - 0.02, SD + 0.05, 0.004); B.box(P, 'x_steel', 0.11, 0.004, 0.11, (x0 + W) / 2, 0.004, SD / 2, 0.001);
      const nx = x0 + SW / 2; B.bx(P, 'x_stonedark', nx - 0.2, nx + 0.2, 1.1, 1.45, 0.011, 0.014, 0); B.bx(P, '@top', nx - 0.22, nx + 0.22, 1.08, 1.1, 0.008, 0.06, 0.003); for (const [dx, hh, mt] of [[-0.12, 0.17, 'x_terracotta'], [-0.03, 0.2, 'x_white'], [0.08, 0.13, 'x_stonedark']]) B.cyl('_', mt, 0.027, hh, nx + dx, 1.1 + hh / 2, 0.04, { seg: 14 });
      const door = 0.66, fx = SD - 0.012;
      B.bx(P, gl, x0 - 0.016, x0 - 0.006, 0.06, GH, 0.004, SD, 0.001); B.bx(P, gl, x0, W - door - 0.004, 0.06, GH, fx - 0.005, fx + 0.005, 0.001); B.bx(P, gl, W - door, W - 0.008, 0.07, GH, fx - 0.005, fx + 0.005, 0.001);
      const bar = (a, b, c, d, e, g2, mt) => B.bx(P, mt, a, b, c, d, e, g2, 0.002);
      if (fr === 'frameless') { for (const y of [0.3, GH - 0.3]) { bar(x0 - 0.03, x0, y - 0.025, y + 0.025, 0.0, 0.03, f); bar(W - 0.03, W - 0.002, y - 0.03, y + 0.03, fx - 0.02, fx + 0.02, f); } bar(x0 - 0.02, W - door, 0.06, 0.075, fx - 0.012, fx + 0.012, f); bar(x0 - 0.022, x0, 0.06, 0.075, 0, SD, f); B.cyl(P, f, 0.012, SW - 0.05, x0 + SW / 2 - 0.02, GH + 0.012, fx, { rz: PI / 2, seg: 10 }); }
      else { const mt = fr === 'grid' ? 'x_dark' : f, t = fr === 'grid' ? 0.024 : 0.018; for (const y of [0.06, GH]) { bar(x0 - 0.024, x0 + 0.002, y, y + t, 0, SD + 0.008, mt); bar(x0 - 0.02, W, y, y + t, fx - 0.013, fx + 0.013, mt); } for (const zz of [0.0, SD - 0.01]) bar(x0 - 0.024, x0 + 0.002, 0.06, GH, zz, zz + t, mt); for (const xx of [W - door - t / 2, W - t]) bar(xx, xx + t, 0.06, GH, fx - 0.013, fx + 0.013, mt);
        if (fr === 'grid') { for (const y of [0.72, 1.38]) { bar(x0 - 0.022, x0, y, y + 0.018, 0, SD, mt); bar(x0, W, y, y + 0.018, fx - 0.011, fx + 0.011, mt); } bar(x0 - 0.022, x0, 0.06, GH, SD / 2, SD / 2 + 0.018, mt); bar(W - door / 2 - 0.009, W - door / 2 + 0.009, 0.06, GH, fx - 0.011, fx + 0.011, mt); } }
      B.cyl(P, f, 0.011, 0.3, W - door + 0.07, 1.05, fx + 0.045, { seg: 12 }); for (const y of [0.93, 1.17]) B.cyl(P, f, 0.007, 0.05, W - door + 0.07, y, fx + 0.022, { rx: PI / 2, seg: 8 });
      const hx = x0 + SW * 0.5, hd = S.shower.head; B.cyl(P, f, 0.07, 0.01, hx, 1.12, 0.018, { rx: PI / 2, seg: 28 }); B.box(P, f, 0.02, 0.014, 0.08, hx, 1.12, 0.06, 0.004); B.cyl(P, f, 0.03, 0.03, hx, 0.92, 0.025, { rx: PI / 2, seg: 18 });
      if (hd === 'rain') { B.cyl(P, f, 0.012, 0.3, hx, H - 0.15, SD * 0.45, { seg: 12 }); B.cyl(P, f, 0.15, 0.012, hx, H - 0.3, SD * 0.45, { seg: 36 }); B.cyl(P, f, 0.03, 0.01, hx, H - 0.005, SD * 0.45, { seg: 16 }); }
      else if (hd === 'wall') { B.cyl(P, f, 0.028, 0.01, hx, 2.02, 0.016, { rx: PI / 2, seg: 16 }); B.tube(P, f, [[0, 2.02, 0.015], [0, 2.04, 0.16], [0, 1.99, 0.24]], 0.011, hx, 0, 0); B.cyl(P, f, 0.075, 0.03, hx, 1.965, 0.255, { rx: 0.5, rt: 0.03, seg: 24 }); }
      if (hd !== 'wall') { const sxp = x0 + SW * 0.82; B.cyl(P, f, 0.009, 0.7, sxp, 1.45, 0.05, { seg: 10 }); for (const y of [1.11, 1.79]) B.cyl(P, f, 0.008, 0.05, sxp, y, 0.027, { rx: PI / 2, seg: 8 }); B.cyl(P, f, 0.013, 0.2, sxp, 1.56, 0.085, { rx: 0.35, seg: 12 }); B.cyl(P, f, 0.036, 0.02, sxp, 1.67, 0.12, { rx: PI / 2 + 0.35, seg: 18 }); }
      B.light(hx, H - 0.25, SD / 2, { power: 0.8, dist: 4 }); B.cyl('_', '#bulb', 0.04, 0.004, hx, H - 0.004, SD / 2 + 0.3, { seg: 16 }); B.glow(hx, H - 0.03, SD / 2 + 0.3, 0.4, 0.6);
      B.block(x0 - 0.06, W, 0, SD + 0.06); B.view('shower', 'Shower', [x0 - 1.0, 1.55, SD + 1.3], [x0 + SW / 2, 1.2, SD / 2]);
    }
    B.pop();
    if (hasTub) { const alc = S.tub.model === 'alcove';
      if (hasSh) { const tl = Math.min(1.7, D - 1.25), tz = D / 2 - 0.22 - tl / 2, tx = -W / 2 + (alc ? 0.39 : 0.62); tub(B, S, tx, tz, PI / 2, tl); if (alc) { B.push(-W / 2, 0, D / 2, PI / 2); panel(B, 'walltile', wt, 0, tl + 0.3, 0.54, 1.5); B.pop(); } B.view('tub', 'Bathtub', [tx + 2.0, 1.45, tz + 1.3], [tx, 0.5, tz]); }
      else { const TL = Math.min(1.7, D - 0.9), tz = -D / 2 + 0.2 + TL / 2 + (alc ? -0.2 : 0.15), tx = W / 2 - (alc ? 0.39 : 0.6); tub(B, S, tx, tz, -PI / 2, TL); B.push(W / 2, 0, -D / 2, -PI / 2); panel(B, 'walltile', wt, 0, TL + 0.5, 0, alc ? H : 1.2); B.pop(); B.view('tub', 'Bathtub', [tx - 2.0, 1.5, tz + 1.4], [tx, 0.5, tz]); } }
    const f = '@faucet'; if (hasSh) B.push(W / 2, 0, -D / 2, -PI / 2); else B.push(-W / 2, 0, D / 2, PI / 2); const bx = hasSh ? SD + (D - SD) * 0.5 : 0.5; B.cyl('_', f, 0.009, 0.6, bx, 1.2, 0.07, { rz: PI / 2, seg: 10 }); for (const e of [-0.28, 0.28]) B.cyl('_', f, 0.008, 0.07, bx + e, 1.2, 0.035, { rx: PI / 2, seg: 8 }); B.box('_', 'fb_linen', 0.36, 0.55, 0.035, bx - 0.02, 0.95, 0.075, 0.015); B.box('_', 'fb_linen', 0.36, 0.3, 0.03, bx - 0.02, 1.07, 0.1, 0.014); B.pop();
    Mo.rug(B, -W / 2 + 0.32 + 0.58, -D / 2 + VD + 0.5, 0.95, 0.6);
    for (const [cx, cz] of [[-W * 0.2, 0.2], [W * 0.22, 0.3]]) { B.cyl('_', 'x_white', 0.055, 0.006, cx, H - 0.003, cz, { seg: 20 }); B.cyl('_', '#bulb', 0.04, 0.004, cx, H - 0.007, cz, { seg: 16 }); B.light(cx, H - 0.3, cz, { power: 0.7, dist: 5 }); B.glow(cx, H - 0.03, cz, 0.35, 0.6); }
    B.view('room', 'Whole room', [0, 1.5, D / 2 + Math.max(2, W * 0.6)], [0, 1.1, -D / 2 + 0.5]);
    B.bounds = [-W / 2 + 0.3, W / 2 - 0.3, -D / 2 + 0.3, D / 2 - 0.3]; B.size = [W, D, H]; B.note = '';
  }
  return { build };
})();
