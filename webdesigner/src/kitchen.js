/* Kitchen: runs of cabinets along the walls, an island, appliances and styling. */
const Kitchen = (function () {
  const CO = 0.625, UY0 = 1.42, UY1 = 2.32;
  function panel(B, part, slot, x0, x1, y0, y1, holes, z) {
    const P = (a, b, c, d) => { if (b - a > 0.004 && d - c > 0.004) B.bx(part, slot, a, b, c, d, 0.001, z || 0.012, 0, { uo: a, vo: c }); };
    let x = x0; for (const h of (holes || []).filter((h) => h.x1 > x0 && h.x0 < x1 && h.y1 > y0 && h.y0 < y1).sort((a, b) => a.x0 - b.x0)) { const a = Math.max(x0, h.x0), b = Math.min(x1, h.x1); P(x, a, y0, y1); P(a, b, y0, Math.max(y0, h.y0)); P(a, b, Math.min(y1, h.y1), y1); x = b; } P(x, x1, y0, y1);
  }
  function knob(B, x, y, z, r) { B.cyl('range', 'x_steel', r, 0.03, x, y, z + 0.015, { rx: PI / 2, seg: 14 }); B.cyl('range', 'x_dark', r * 0.5, 0.008, x, y, z + 0.033, { rx: PI / 2, seg: 10 }); }
  function range(B, S, m, CT) {
    const x0 = m.x0 + 0.004, x1 = m.x1 - 0.004, xc = (x0 + x1) / 2, w = x1 - x0, a = '@appl', pro = S.range.model === 'pro', zf = 0.63;
    B.bx('range', a, x0, x1, pro ? 0.14 : 0.1, CT - 0.012, 0.02, zf, 0.004); if (pro) { for (const sx of [x0 + 0.05, x1 - 0.05]) for (const sz of [0.08, zf - 0.06]) B.cyl('range', a, 0.022, 0.14, sx, 0.07, sz); } else B.bx('range', 'x_dark', x0, x1, 0, 0.1, 0.04, zf - 0.06, 0);
    B.bx('range', pro ? a : 'x_blackglass', x0, x1, CT - 0.012, CT + 0.003, 0.02, zf + (pro ? 0.03 : 0), 0.004);
    const nb = pro ? 6 : 5, cols = pro ? 3 : 2; for (let i = 0; i < cols; i++) { const gx0 = x0 + 0.03 + i * (w - 0.06) / cols, gx1 = gx0 + (w - 0.06) / cols - 0.012;
      for (const gz of [0.1, 0.3, 0.5]) B.bx('range', 'x_iron', gx0, gx1, CT + 0.022, CT + 0.034, gz, gz + 0.012, 0.002); for (const gx of [gx0, (gx0 + gx1) / 2 - 0.006, gx1 - 0.012]) B.bx('range', 'x_iron', gx, gx + 0.012, CT + 0.022, CT + 0.034, 0.1, 0.512, 0.002);
      for (const gz of [0.2, 0.42]) B.cyl('range', 'x_iron', 0.045, 0.014, (gx0 + gx1) / 2, CT + 0.01, gz, { seg: 16 }); }
    B.bx('range', a, x0, x1, CT - 0.13, CT - 0.012, zf, zf + 0.022, 0.004); for (let i = 0; i < nb; i++) knob(B, x0 + w * (i + 0.5) / nb, CT - 0.07, zf + 0.022, pro ? 0.024 : 0.018);
    const dy0 = pro ? 0.18 : 0.2, dy1 = CT - 0.15; B.bx('range', a, x0 + 0.004, x1 - 0.004, dy0, dy1, zf, zf + 0.026, 0.004); B.bx('range', 'x_blackglass', x0 + 0.09, x1 - 0.09, dy0 + 0.13, dy1 - 0.11, zf + 0.024, zf + 0.029, 0.002);
    B.cyl('range', a, pro ? 0.014 : 0.01, w - 0.1, xc, dy1 - 0.045, zf + 0.065, { rz: PI / 2, seg: 12 }); for (const sx of [-1, 1]) B.cyl('range', a, 0.008, 0.04, xc + sx * (w / 2 - 0.09), dy1 - 0.045, zf + 0.045, { rx: PI / 2, seg: 8 });
    if (!pro) B.bx('range', a, x0 + 0.004, x1 - 0.004, 0.105, 0.19, zf, zf + 0.022, 0.004);
    B.aolin(xc, 0.08, zf + 0.001, w, 0.16, 0, false); Mo.kettle(B, x0 + w * 0.28, CT + 0.034, 0.42);
    B.box('_', 'x_towel2', 0.2, 0.3, 0.012, xc + w * 0.2, dy1 - 0.19, zf + 0.078, 0.004);
  }
  function hood(B, S, xc, w, H, K, CT) {
    const mo = S.hood.model, y0 = 1.6;
    if (mo === 'chimney') { B.box('hood', '@appl', w + 0.1, 0.06, 0.5, xc, y0 + 0.03, 0.25, 0.004); B.add('hood', '@appl', Mo.frustum(w + 0.1, 0.5, 0.34, 0.3, 0.26), xc, y0 + 0.19, 0); B.bx('hood', '@appl', xc - 0.17, xc + 0.17, y0 + 0.32, H, 0, 0.3, 0.003); }
    else if (mo === 'shroud') { B.add('hood', '@cabinets', Mo.frustum(w + 0.14, 0.52, w - 0.16, 0.36, 0.62), xc, y0 + 0.35, 0); B.bx('hood', '@cabinets', xc - (w - 0.16) / 2, xc + (w - 0.16) / 2, y0 + 0.66, H, 0, 0.36, 0.002); B.box('hood', 'w_walnut', w + 0.18, 0.09, 0.55, xc, y0 + 0.045, 0.275, 0.006, { rot: true }); B.box('hood', '@hardware', w + 0.185, 0.012, 0.555, xc, y0 + 0.045, 0.2775, 0.002); }
    else if (mo === 'plaster') { const pts = [[0, 0], [0.54, 0], [0.54, 0.07], [0.5, 0.16], [0.4, 0.42], [0.33, 0.75], [0.3, H - y0], [0, H - y0]]; B.add('hood', 'x_white', Kit.extrude(pts, w + 0.14), xc, y0, 0, 0, -PI / 2, 0); }
    else if (mo === 'box') { B.bx('hood', '@cabinets', xc - w / 2 - 0.06, xc + w / 2 + 0.06, y0 + 0.02, UY1, 0, 0.42, 0.002); B.bx('hood', 'x_steel', xc - w / 2 - 0.05, xc + w / 2 + 0.05, y0 - 0.012, y0 + 0.02, 0.01, 0.41, 0.002); B.bx('hood', 'x_dark', xc - w / 2 + 0.03, xc + w / 2 - 0.03, y0 - 0.016, y0 - 0.011, 0.06, 0.36, 0); for (const sx of [-0.2, 0.2]) B.cyl('hood', '#bulb', 0.022, 0.003, xc + sx, y0 - 0.018, 0.3, { seg: 14 }); B.light(xc, y0 - 0.2, 0.3, { power: 0.5, dist: 2.5 }); }
    else B.box('hood', 'x_steel', w - 0.02, 0.04, 0.3, xc, 1.73, 0.17, 0.003);
    if (mo !== 'insert' && mo !== 'box') { B.box('hood', 'x_dark', w - 0.1, 0.01, 0.36, xc, y0 - 0.003, 0.22, 0); B.aolin(xc, y0 - 0.12, 0.014, w + 0.1, 0.24, 0, true); }
    B.wash(xc, (CT + y0) / 2 + 0.1, 0.016, w, y0 - CT, 0); B.light(xc, y0 - 0.15, 0.3, { power: 0.5, dist: 3 });
  }
  function fridge(B, S, m, K) {
    const x0 = m.x0, x1 = m.x1, mo = S.fridge.model, a = '@appl', c = '@cabinets';
    B.bx('cabinets', c, x0, x0 + 0.02, 0, UY1, 0, 0.66, 0.001); B.bx('cabinets', c, x1 - 0.02, x1, 0, UY1, 0, 0.66, 0.001); B.bx('cabinets', c, x0, x1, 1.86, UY1, 0, 0.62, 0.001); Mo.front(B, 'cabinets', c, x0 + 0.02, (x0 + x1) / 2, 1.86, UY1, 0.62, K.door); Mo.front(B, 'cabinets', c, (x0 + x1) / 2, x1 - 0.02, 1.86, UY1, 0.62, K.door);
    const f0 = x0 + 0.024, f1 = x1 - 0.024, fc = (f0 + f1) / 2, zf = 0.66; B.bx('fridge', 'x_dark', f0, f1, 0, 0.08, 0.05, zf - 0.05, 0);
    if (mo === 'builtin') { B.bx('fridge', c, f0, f1, 0.08, 1.855, 0.02, 0.62, 0.001); Mo.front(B, 'fridge', c, f0, fc, 0.72, 1.855, 0.62, K.door); Mo.front(B, 'fridge', c, fc, f1, 0.72, 1.855, 0.62, K.door); Mo.front(B, 'fridge', c, f0, f1, 0.08, 0.72, 0.62, K.door);
      for (const sx of [-0.04, 0.04]) Mo.pull(B, 'fridge', 'bar', fc + sx, 1.2, 0.64, true, 0.6); Mo.pull(B, 'fridge', 'bar', fc, 0.62, 0.64, false, 0.5); return; }
    B.bx('fridge', a, f0, f1, 0.08, 1.85, 0.02, zf - 0.05, 0.004);
    if (mo === 'column') { for (const d of [[f0, fc - 0.002], [fc + 0.002, f1]]) B.bx('fridge', a, d[0], d[1], 0.09, 1.85, zf - 0.05, zf, 0.006); for (const sx of [-0.045, 0.045]) { B.cyl('fridge', a, 0.011, 1.1, fc + sx, 1.05, zf + 0.05, { seg: 10 }); for (const yy of [0.56, 1.54]) B.cyl('fridge', a, 0.008, 0.05, fc + sx, yy, zf + 0.025, { rx: PI / 2, seg: 8 }); } }
    else { B.bx('fridge', a, f0, fc - 0.002, 0.74, 1.85, zf - 0.05, zf, 0.008); B.bx('fridge', a, fc + 0.002, f1, 0.74, 1.85, zf - 0.05, zf, 0.008); B.bx('fridge', a, f0, f1, 0.09, 0.735, zf - 0.05, zf, 0.008);
      for (const sx of [-0.04, 0.04]) { B.cyl('fridge', a, 0.01, 0.8, fc + sx, 1.25, zf + 0.05, { seg: 10 }); for (const yy of [0.89, 1.61]) B.cyl('fridge', a, 0.007, 0.05, fc + sx, yy, zf + 0.025, { rx: PI / 2, seg: 8 }); }
      B.cyl('fridge', a, 0.01, 0.7, fc, 0.66, zf + 0.05, { rz: PI / 2, seg: 10 }); for (const sx of [-0.31, 0.31]) B.cyl('fridge', a, 0.007, 0.05, fc + sx, 0.66, zf + 0.025, { rx: PI / 2, seg: 8 }); }
    B.aolin(fc, 0.07, zf + 0.001, f1 - f0, 0.14, 0, false);
  }
  function walloven(B, S, m, K) {
    const x0 = m.x0, x1 = m.x1, xc = (x0 + x1) / 2, c = '@cabinets', a = '@appl', z = 0.6;
    B.bx('cabinets', c, x0, x1, 0.1, UY1, 0, z, 0.001); B.bx('cabinets', 'x_dark', x0, x1, 0, 0.1, 0.02, z - 0.06, 0); Mo.front(B, 'cabinets', c, x0, x1, 0.1, 0.42, z, K.door); Mo.pull(B, 'cabinets', K.pull, xc, 0.33, z + 0.02, false, 0.3); Mo.front(B, 'cabinets', c, x0, x1, 0.42, 0.72, z, K.door); Mo.pull(B, 'cabinets', K.pull, xc, 0.63, z + 0.02, false, 0.3); Mo.front(B, 'cabinets', c, x0, x1, 1.86, UY1, z, K.door);
    B.bx('range', a, x0 + 0.03, x1 - 0.03, 0.74, 1.36, z - 0.01, z + 0.024, 0.004); B.bx('range', 'x_blackglass', x0 + 0.08, x1 - 0.08, 0.82, 1.2, z + 0.022, z + 0.027, 0.002); B.cyl('range', a, 0.01, x1 - x0 - 0.16, xc, 1.27, z + 0.06, { rz: PI / 2, seg: 10 }); for (const sx of [-1, 1]) B.cyl('range', a, 0.007, 0.04, xc + sx * (x1 - x0 - 0.2) / 2, 1.27, z + 0.04, { rx: PI / 2, seg: 8 });
    B.bx('range', a, x0 + 0.03, x1 - 0.03, 1.4, 1.84, z - 0.01, z + 0.024, 0.004); B.bx('range', 'x_blackglass', x0 + 0.06, x1 - 0.2, 1.45, 1.79, z + 0.022, z + 0.027, 0.002); B.bx('range', 'x_blackglass', x1 - 0.17, x1 - 0.06, 1.45, 1.79, z + 0.022, z + 0.026, 0.002);
  }
  function dishwasher(B, m, S, K) { const a = '@appl', xc = (m.x0 + m.x1) / 2; if (S.fridge.model === 'builtin') { B.bx('cabinets', 'x_dark', m.x0, m.x1, 0, 0.1, 0.02, BD - 0.06, 0); B.bx('range', '@cabinets', m.x0, m.x1, 0.1, CH, 0, BD, 0.001); Mo.front(B, 'range', '@cabinets', m.x0, m.x1, 0.1, CH, BD, K.door); Mo.pull(B, 'range', K.pull === 'none' ? 'edge' : K.pull, xc, CH - 0.06, BD + 0.02, false, 0.3); return; } B.bx('cabinets', 'x_dark', m.x0, m.x1, 0, 0.1, 0.02, BD - 0.06, 0); B.bx('range', 'x_dark', m.x0, m.x1, 0.1, CH, 0, BD - 0.01, 0); B.bx('range', a, m.x0 + 0.003, m.x1 - 0.003, 0.105, CH - 0.003, BD - 0.01, BD + 0.02, 0.004); B.bx('range', 'x_blackglass', m.x0 + 0.01, m.x1 - 0.01, CH - 0.06, CH - 0.01, BD + 0.018, BD + 0.022, 0); B.cyl('range', a, 0.009, m.w - 0.12, xc, CH - 0.12, BD + 0.055, { rz: PI / 2, seg: 10 }); for (const sx of [-1, 1]) B.cyl('range', a, 0.007, 0.04, xc + sx * (m.w / 2 - 0.1), CH - 0.12, BD + 0.036, { rx: PI / 2, seg: 8 }); }
  function wine(B, part, x0, x1) { B.bx(part, 'x_dark', x0, x1, 0, 0.1, 0.02, BD - 0.06, 0); B.bx(part, 'x_dark', x0, x1, 0.1, CH, 0, BD, 0); B.bx(part, 'x_steel', x0 + 0.004, x1 - 0.004, 0.105, CH - 0.004, BD, BD + 0.02, 0.003); B.bx(part, '#tv', x0 + 0.04, x1 - 0.04, 0.15, CH - 0.05, BD + 0.018, BD + 0.022, 0); for (let i = 0; i < 5; i++) B.bx(part, 'w_oak', x0 + 0.045, x1 - 0.045, 0.2 + i * 0.125, 0.212 + i * 0.125, BD + 0.022, BD + 0.024, 0); B.cyl(part, 'x_steel', 0.008, 0.5, x1 - 0.03, 0.5, BD + 0.05, { seg: 8 }); }
  function micro(B, part, slot, x0, x1, K) { B.bx(part, slot, x0, x1, 0.1, CH, 0, BD, 0.001); B.bx(part, 'x_dark', x0, x1, 0, 0.1, 0.02, BD - 0.06, 0); Mo.front(B, part, slot, x0, x1, 0.1, 0.5, BD, K.door); Mo.pull(B, part, K.pull, (x0 + x1) / 2, 0.42, BD + 0.02, false, 0.25); B.bx(part, 'x_steel', x0 + 0.01, x1 - 0.01, 0.51, CH - 0.01, BD, BD + 0.022, 0.004); B.bx(part, 'x_blackglass', x0 + 0.03, x1 - 0.03, 0.6, CH - 0.03, BD + 0.02, BD + 0.024, 0); B.cyl(part, 'x_steel', 0.008, x1 - x0 - 0.1, (x0 + x1) / 2, 0.555, BD + 0.045, { rz: PI / 2, seg: 8 }); }
  function sink(B, S, m, CT, zmax) {
    const mo = S.sink.model, xc = (m.x0 + m.x1) / 2, apron = mo === 'apron' || mo === 'apronsteel', mat = mo === 'apron' ? 'x_porcelain' : 'x_steel', a = m.x0 + 0.09, b = m.x1 - 0.09, z0 = 0.13;
    if (apron) { B.bx('sink', mat, a - 0.02, b + 0.02, 0.63, CT + 0.004, 0.5, 0.655, 0.014); Mo.basin(B, 'sink', mat, a, b, z0, 0.62, CT - 0.004, 0.21); }
    else if (mo === 'double') { Mo.basin(B, 'sink', mat, a, xc - 0.012, z0, 0.5, CT - 0.004, 0.2); Mo.basin(B, 'sink', mat, xc + 0.012, b, z0, 0.5, CT - 0.004, 0.2); }
    else Mo.basin(B, 'sink', mat, a, b, z0, 0.5, CT - 0.004, 0.2);
    Mo.kfaucet(B, 'faucet', S.faucet.model, xc, CT, 0.07);
    B.lathe('_', '#bottle', [[0, 0], [0.028, 0], [0.03, 0.12], [0.012, 0.15], [0.012, 0.18], [0, 0.18]], b + 0.02, CT, 0.09, { seg: 12 });
    return { x0: a, x1: b, z0, z1: apron ? zmax : 0.5 };
  }
  function run(B, S, K, mods, o) {
    const CT = o.CT, t = o.t, H = o.H; let x = 0; for (const m of mods) { m.x0 = x; m.x1 = x + m.w; x += m.w; }
    const holes = [];
    for (const m of mods) {
      const xc = (m.x0 + m.x1) / 2;
      if (m.t === 'doors' || m.t === 'drawers' || m.t === 'blank') Mo.base(B, 'cabinets', '@cabinets', m.x0, m.x1, K, m.t, m);
      else if (m.t === 'sink') { Mo.base(B, 'cabinets', '@cabinets', m.x0, m.x1, K, 'sinkbase'); holes.push(sink(B, S, m, CT, CO)); B.view('sink', 'Sink', [xc + 0.5, 1.55, 2.0], [xc, 1.0, 0.2]); }
      else if (m.t === 'dw') dishwasher(B, m, S, K);
      else if (m.t === 'range') { if (S.range.model === 'cooktop') { Mo.base(B, 'cabinets', '@cabinets', m.x0, m.x1, K, 'drawers'); B.bx('range', 'x_blackglass', m.x0 + 0.04, m.x1 - 0.04, CT, CT + 0.006, 0.07, 0.56, 0.002); for (const p of [[0.28, 0.2, 0.1], [0.72, 0.2, 0.08], [0.28, 0.43, 0.08], [0.72, 0.43, 0.1]]) B.add('range', 'x_stonedark', Kit.torus(p[2], 0.003), m.x0 + m.w * p[0], CT + 0.007, p[1], PI / 2); } else range(B, S, m, CT); hood(B, S, xc, m.w, H, K, CT); B.view('range', 'Range', [xc - 0.6, 1.5, 2.1], [xc, 1.15, 0.2]); }
      else if (m.t === 'fridge') fridge(B, S, m, K);
      else if (m.t === 'oven') walloven(B, S, m, K);
      m.counter = !(m.t === 'fridge' || m.t === 'oven' || (m.t === 'range' && S.range.model !== 'cooktop'));
    }
    let i = 0; const full = S.backsplash.height === 'full', um = o.uppers;
    while (i < mods.length) {
      if (!mods[i].counter) { i++; continue; } let j = i; while (j + 1 < mods.length && mods[j + 1].counter) j++;
      const a = mods[i].x0, b = mods[j].x1, a2 = a - (i === 0 && o.freeL ? 0.02 : 0), b2 = b + (j === mods.length - 1 && o.freeR ? 0.02 : 0);
      Mo.slab(B, 'counter', '@counter', a2, b2, 0, CO, CH, t, holes.filter((h) => h.x0 > a && h.x1 < b)); B.aolin((a + b) / 2, CH - 0.02, BD + 0.022, b - a, 0.05, 0, true);
      B.aolin((a + b) / 2, CT + 0.05, 0.0135, b - a, 0.1, 0, false); i = j + 1;
    }
    const wins = o.wins || [];
    for (const m of mods) { if (m.t === 'fridge' || m.t === 'oven') continue; const top = full ? H : m.t === 'range' ? (S.hood.model === 'insert' ? 1.75 : 1.62) : UY0; panel(B, 'backsplash', '@backsplash', m.x0, m.x1, m.t === 'range' && S.range.model !== 'cooktop' ? CT - 0.02 : CT, top, wins.map((w) => ({ x0: w.x0 - 0.05, x1: w.x1 + 0.05, y0: w.y0 - 0.05, y1: w.y1 + 0.05 }))); }
    let seg = []; const flush = () => { if (!seg.length) return; const a = seg[0].x0, b = seg[seg.length - 1].x1, L = b - a; seg = []; if (L < 0.28) return;
      const mode = um === 'mix' ? (o.mixShelves ? 'shelves' : 'cabinets') : um;
      if (mode === 'shelves') { const mat = FIN[S.cabinets.finish].t === 'veneer' ? '@cabinets' : 'w_whiteoak'; let k = 0; for (const y of [1.5, 1.92]) { B.bx('cabinets', mat, a + 0.04, b - 0.04, y, y + 0.045, 0, 0.26, 0.004, { rot: true, vo: y }); B.aolin((a + b) / 2, y - 0.06, 0.014, L - 0.08, 0.12, 0, true); const r = rng(Math.round(a * 31 + y * 7)); let px = a + 0.2; while (px < b - 0.2) { const c = r(); if (c < 0.3) Mo.stack(B, px, y + 0.045, 0.13, 3 + (k % 3)); else if (c < 0.5) Mo.plant(B, px, y + 0.045, 0.13, 0.55, 1, k + 3); else if (c < 0.7) Mo.bowl(B, px, y + 0.045, 0.13); else if (c < 0.85) Mo.books(B, px, y + 0.045, 0.13, 3, 0.2); else Mo.vase(B, px, y + 0.045, 0.13, 0.6); px += 0.32 + r() * 0.25; k++; } } }
      else { const n = Math.max(1, Math.round(L / 0.8)), w = L / n; for (let q = 0; q < n; q++) Mo.upper(B, 'cabinets', '@cabinets', a + q * w, a + (q + 1) * w, K, { glass: mode === 'glass', hingeLeft: q % 2 }); B.aolin((a + b) / 2, UY0 - 0.1, 0.014, L, 0.2, 0, true); B.box('cabinets', '#bulb', L - 0.1, 0.006, 0.02, (a + b) / 2, UY0 - 0.004, 0.08, 0); }
      B.wash((a + b) / 2, UY0 - 0.26, 0.016, L, 0.52, 0); B.light((a + b) / 2, 1.3, 0.25, { power: 0.45, dist: 2.6 }); };
    for (const m of mods) { const blocked = m.t === 'fridge' || m.t === 'oven' || (m.t === 'range' && S.hood.model !== 'insert') || wins.some((w) => w.x0 - 0.1 < m.x1 && w.x1 + 0.1 > m.x0); if (blocked) flush(); else if (m.t === 'range') { flush(); Mo.upper(B, 'cabinets', '@cabinets', m.x0, m.x1, K, { y0: 1.75 }); } else seg.push(m); }
    flush();
    B.block(mods[0].x0, mods[mods.length - 1].x1, 0, 0.72);
    for (const m of mods) if (m.t !== 'fridge' && m.t !== 'oven') B.ao((m.x0 + m.x1) / 2, 0, 0.62, m.w, 0.5);
  }
  function fill(len, kinds) { if (len < 0.05) return []; if (len < 0.3) return [{ t: 'blank', w: len }]; const n = Math.max(1, Math.round(len / 0.72)), out = []; for (let i = 0; i < n; i++) out.push({ t: kinds[i % kinds.length], w: len / n, hingeLeft: i % 2 }); return out; }
  const sum = (mods) => mods.reduce((a, m) => a + m.w, 0);
  function build(B, S) {
    const L = S.layout, dim = DIMS.kitchen[L.size], W = dim[0], D = dim[1], H = 2.7, K = { door: S.cabinets.door, pull: S.cabinets.pull };
    const t = S.counter.edge === 'eased' ? 0.03 : 0.06, CT = CH + t, sh = L.shape, rw = S.range.model === 'pro' ? 0.92 : 0.77, um = S.cabinets.uppers;
    const hasL = sh !== 'straight', hasR = sh === 'U' || sh === 'galley', hasB = sh !== 'galley', sideLen = D - 0.35, o = { CT, t, H, uppers: um };
    const lw = hasL ? { x: 0.35 + sideLen * 0.5 - (sh === 'galley' ? 0 : 0.3), y0: 1.04, w: Math.min(1.7, sideLen - 1.4), h: 1.3 } : { x: D / 2, y0: 0.5, w: Math.min(1.9, D - 1.4), h: 1.75 };
    const hole = (w) => ({ x0: w.x - w.w / 2, x1: w.x + w.w / 2, y0: w.y0, y1: w.y0 + w.h });
    const walls = { left: { holes: [hole(lw)] }, back: { slot: '@accent', holes: [] }, right: {}, front: {} };
    let bwin = null;
    if (sh === 'straight') bwin = { x: W * 0.69, y0: 1.1, w: 0.95, h: 1.0 };
    if (sh === 'galley') bwin = { x: W / 2, y0: 0.06, w: Math.min(1.8, W - 1.9), h: 2.1, door: 1 };
    if (bwin) walls.back.holes.push(hole(bwin));
    const ceil = S.wall.ceiling; Mo.room(B, W, D, H, walls, { ceil: ceil === 'tg' ? (S.wall.trim === 'white' ? 'tg_white' : 'tg_whiteoak') : 'x_ceil' });
    if (ceil === 'beams') Mo.beams(B, W, D, H, L.size === 'S' ? 3 : 4, S.wall.trim === 'black' ? 'w_dark' : 'w_oak');
    B.push(-W / 2, 0, D / 2, PI / 2); Mo.window(B, lw.x, lw.y0, lw.w, lw.h, { rows: hasL ? 1 : 2 }); const sunFrom = B.wp(lw.x, lw.y0 + lw.h * 0.6, 0); B.pop();
    B.sun = { from: sunFrom.clone().add(new THREE.Vector3(-2.2, 4.6, 0.9)), to: sunFrom.clone().add(new THREE.Vector3(1.9, -lw.y0 - lw.h * 0.6, -0.5)) };
    if (bwin) { B.push(-W / 2, 0, -D / 2, 0); Mo.window(B, bwin.x, bwin.y0, bwin.w, bwin.h, { door: bwin.door, rows: bwin.door ? 1 : 2, cols: 2 }); B.pop(); }
    if (sh === 'straight') { const sw = 0.84, rest = W - 0.94 - rw - sw - 0.6; let mods = [{ t: 'fridge', w: 0.94 }].concat(fill(rest * 0.42, ['drawers', 'doors']), [{ t: 'range', w: rw }]); mods = mods.concat(fill(bwin.x - sw / 2 - sum(mods), ['doors', 'drawers']), [{ t: 'sink', w: sw }, { t: 'dw', w: 0.6 }]); mods = mods.concat(fill(W - sum(mods), ['doors']));
      B.push(-W / 2, 0, -D / 2, 0); run(B, S, K, mods, Object.assign({ wins: [hole(bwin)], mixShelves: false }, o)); B.pop(); }
    if (hasL) { const sw = 0.84, pre = lw.x - 0.35 - sw / 2 - 0.6; let mods = fill(Math.max(0, pre), ['drawers', 'doors']).concat([{ t: 'dw', w: 0.6 }, { t: 'sink', w: sw }]);
      mods = mods.concat(fill(sideLen - sum(mods) - (hasB ? CO : 0), sh === 'galley' ? ['drawers', 'doors'] : ['doors', 'drawers'])); if (hasB) mods.push({ t: 'blank', w: CO });
      const lh = hole(lw); lh.x0 -= 0.35; lh.x1 -= 0.35; B.push(-W / 2, 0, D / 2 - 0.35, PI / 2); run(B, S, K, mods, Object.assign({ wins: [lh], mixShelves: true, freeL: true }, o)); B.pop(); }
    if (hasB && hasL) { const len = W - CO - (hasR ? CO : 0); let mods;
      if (hasR) { const side = (len - rw) / 2; mods = fill(side, ['drawers', 'doors']).concat([{ t: 'range', w: rw }], fill(side, ['doors', 'drawers'])); }
      else { const rest = len - rw - 0.94; mods = fill(rest * 0.5, ['drawers', 'doors']).concat([{ t: 'range', w: rw }], fill(rest * 0.5, ['doors', 'drawers']), [{ t: 'fridge', w: 0.94 }]); }
      B.push(-W / 2 + CO, 0, -D / 2, 0); run(B, S, K, mods, Object.assign({ mixShelves: false }, o));
      if (um !== 'shelves') { B.bx('cabinets', '@cabinets', -(CO - 0.33), 0, UY0, UY1, 0, 0.35, 0.001); if (hasR) B.bx('cabinets', '@cabinets', len, len + CO - 0.33, UY0, UY1, 0, 0.35, 0.001); }
      B.pop(); }
    if (hasR) { const oven = S.range.model === 'cooktop'; let mods;
      if (sh === 'galley') { const rest = sideLen - rw - 0.94 - (oven ? 0.77 : 0); mods = [{ t: 'fridge', w: 0.94 }].concat(oven ? [{ t: 'oven', w: 0.77 }] : [], fill(rest * 0.45, ['drawers']), [{ t: 'range', w: rw }], fill(rest * 0.55, ['doors', 'drawers'])); B.push(W / 2, 0, -D / 2, -PI / 2); run(B, S, K, mods, Object.assign({ mixShelves: false, freeR: true }, o)); B.pop(); }
      else { const rest = sideLen - CO - 0.94; mods = [{ t: 'blank', w: CO }].concat(fill(rest, ['drawers', 'doors']), [{ t: 'fridge', w: 0.94 }]); B.push(W / 2, 0, -D / 2, -PI / 2); run(B, S, K, mods, Object.assign({ mixShelves: true }, o)); B.pop(); } }
    const clearL = hasL ? CO + 1.0 : 0.9, clearR = hasR ? CO + 1.0 : 0.9, Li = Math.min(2.5, W - clearL - clearR), isl = L.island === 'on' && sh !== 'galley' && Li >= 1.25, zc = -D / 2 + CO + 1.05 + 0.32, xc = (clearL - clearR) / 2, ph = S.lights.model;
    if (isl) {
      const seats = S.island.seats === 'stools', ex = S.island.extra, over = seats ? 0.3 : 0.03, wf = S.counter.edge === 'waterfall';
      B.push(xc + Li / 2, 0, zc + 0.29, PI); let mods = []; if (ex === 'wine' || ex === 'both') mods.push({ t: 'wine', w: 0.4 }); if (ex === 'micro' || ex === 'both') mods.push({ t: 'micro', w: 0.62 }); mods = mods.concat(fill(Li - sum(mods), ['drawers', 'doors'])); let x = 0;
      for (const m of mods) { if (m.t === 'wine') wine(B, 'island', x, x + m.w); else if (m.t === 'micro') micro(B, 'island', '@island', x, x + m.w, K); else Mo.base(B, 'island', '@island', x, x + m.w, K, m.t, m); x += m.w; } B.pop();
      B.push(xc - Li / 2, 0, zc + 0.29, 0); const np = Math.max(2, Math.round(Li / 0.6)), pw = Li / np; B.bx('island', 'x_dark', 0.01, Li - 0.01, 0, 0.1, -0.06, -0.01, 0);
      for (let i = 0; i < np; i++) { Mo.front(B, 'island', '@island', i * pw, (i + 1) * pw, 0.1, CH, 0, K.door); if (!seats) Mo.pull(B, 'island', K.pull, (i % 2 ? i * pw + 0.04 : (i + 1) * pw - 0.04), CH - 0.13, 0.02, K.pull !== 'edge', 0.15); }
      B.pop();
      const cx0 = xc - Li / 2 - 0.03, cx1 = xc + Li / 2 + 0.03, cz0 = zc - 0.32, cz1 = zc + 0.31 + over;
      B.bx('counter', '@counter', cx0, cx1, CH, CH + t, cz0, cz1, 0.004, { uo: 1.3, vo: 0.7 });
      if (wf) for (const sx of [cx0 - t, cx1]) B.bx('counter', '@counter', sx, sx + t, 0, CH + t, cz0, cz1, 0.004, { uo: sx });
      else for (const sx of [xc - Li / 2 - 0.02, xc + Li / 2]) B.bx('island', '@island', sx, sx + 0.02, 0.1, CH, zc - 0.29, zc + 0.31, 0.001);
      B.aolin(xc, CH - 0.03, zc + 0.311, Li, 0.06, 0, true); B.ao(xc, 0, zc, Li + 0.7, 1.5); B.ao(xc, 0, zc, Li + 0.2, 0.9);
      if (seats) { const ns = Li > 2.1 ? 3 : 2; for (let i = 0; i < ns; i++) Mo.stool(B, xc - Li / 2 + Li * (i + 0.5) / ns, cz1 - 0.02, i * 0.4, S.lights.finish === 'm_brass' ? 'm_brass' : 'x_iron'); }
      Mo.bowl(B, xc - Li * 0.22, CH + t, zc + 0.05, 'x_lemon'); Mo.vase(B, xc + Li * 0.27, CH + t, zc - 0.02, 1); Mo.books(B, xc + Li * 0.02, CH + t, zc + 0.12, 2, 0.3); B.box('_', 'fb_linen', 0.3, 0.018, 0.2, xc - Li * 0.02, CH + t + 0.01, zc - 0.14, 0.008, { ry: 0.2 }); for (const gx of [0.34, 0.42]) B.add('_', '#glass', new THREE.CylinderGeometry(0.036, 0.03, 0.1, 24, 1, true), xc + Li * gx - 0.3, CH + t + 0.05, zc + 0.14 - (gx - 0.34) * 0.9);
      if (ph === 'linear') Mo.pendant(B, ph, xc, H, zc, 0.85, { len: Math.min(1.5, Li - 0.4) }); else { const n = Li > 2.1 ? 3 : 2; for (let i = 0; i < n; i++) Mo.pendant(B, ph, xc - Li / 2 + Li * (i + 0.5) / n, H, zc, ph === 'lantern' ? 0.9 : 0.95); }
      B.block(cx0 - 0.05, cx1 + 0.05, cz0 - 0.05, cz1 + (seats ? 0.3 : 0.05)); B.view('island', 'Island', [xc - Li / 2 - 1.2, 1.6, zc - 0.9], [xc, 0.9, zc + 0.1]);
    } else { Mo.pendant(B, ph, 0, H, sh === 'galley' ? 0 : D * 0.12, 0.5, { len: 1.1 }); if (sh === 'galley') Mo.rug(B, 0, 0.1, 0.9, D - 1.4); else Mo.rug(B, xc, D * 0.14, Math.min(2.4, W - 2.2), 1.5); }
    for (const cx of [-W / 4, W / 4]) for (const cz of [-D / 4, D / 4]) { B.cyl('lights', '#bulb', 0.05, 0.004, cx, H - 0.002, cz, { seg: 16 }); B.cyl('lights', 'x_white', 0.065, 0.003, cx, H - 0.0015, cz, { seg: 16 }); }
    if (!hasR) { B.push(W / 2, 0, -D / 2, -PI / 2); Mo.art(B, D * 0.55, 1.5, 0.8, 1.0, 'p_oat'); B.pop();  }
    if (hasB) { B.push(-W / 2 + (hasL ? CO : 0), 0, -D / 2, 0); const r0 = sh === 'straight' ? 0.94 : 0; Mo.boards(B, r0 + 0.3, CT, 0.04); Mo.crock(B, r0 + 0.62, CT, 0.16); if (sh !== 'straight') Mo.plant(B, W - CO - (hasR ? CO + 0.3 : 1.35), CT, 0.2, 0.8, 2, 4); B.pop(); }
    if (hasL) { B.push(-W / 2, 0, D / 2 - 0.35, PI / 2); Mo.plant(B, 0.25, CT, 0.25, 0.75, 1, 12); Mo.bowl(B, sideLen - 1.0, CT, 0.3, 'x_red'); B.pop(); }
    if (hasL) { Mo.rug(B, -W / 2 + CO + 0.52, 0.15, 0.72, Math.min(2.2, D - 1.6)); }
    B.view('room', 'Whole room', [0, 1.55, D / 2 + Math.max(2.2, W * 0.55)], [0, 1.1, -D / 2 + 0.6]);
    B.bounds = [-W / 2 + 0.3, W / 2 - 0.3, -D / 2 + 0.3, D / 2 - 0.3]; B.size = [W, D, H];
    B.note = (L.island === 'on' && !isl && sh !== 'galley') ? 'This size is a little tight for an island, so it is left out. Try a bigger room.' : (L.island === 'on' && sh === 'galley') ? 'A galley kitchen has no island.' : '';
  }
  return { build };
})();
