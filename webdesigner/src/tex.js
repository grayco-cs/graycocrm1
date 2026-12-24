/* Procedural textures, made on the device when a material is first needed.
   Every generator is a function of (u, v) in 0..1 so the same code makes the
   full texture and the small swatch. Outputs: colour, height (-> normal map), roughness. */
const Tex = (function () {
  const G = { ix: 0, iy: 0, lx: 0, ly: 0, d: 0 };   // scratch for layout results

  /* ---------- layouts ---------- */
  function jb(i, r, n, m, j, seed) { return i + (hash2(pmod(i, n), pmod(r, m), seed) - 0.5) * j; }
  // jittered grid: a,b in cell units. Sets G (d = distance to nearest edge, cell units of the shorter kind)
  function jgrid(a, b, cols, rows, jx, jy, brick, seed, ax, ay) {
    let r = Math.floor(b);
    if (jy) { if (b < jb(r, 0, rows, 1, jy, seed + 3)) r--; else if (b >= jb(r + 1, 0, rows, 1, jy, seed + 3)) r++; }
    const y0 = jy ? jb(r, 0, rows, 1, jy, seed + 3) : r, y1 = jy ? jb(r + 1, 0, rows, 1, jy, seed + 3) : r + 1;
    const rr = pmod(r, rows);
    const aa = a + (brick ? brick * rr : 0) + (jx ? hash2(rr, 7, seed) : 0);
    let c = Math.floor(aa);
    if (jx) { if (aa < jb(c, rr, cols, rows, jx, seed)) c--; else if (aa >= jb(c + 1, rr, cols, rows, jx, seed)) c++; }
    const x0 = jx ? jb(c, rr, cols, rows, jx, seed) : c, x1 = jx ? jb(c + 1, rr, cols, rows, jx, seed) : c + 1;
    G.ix = pmod(c, cols); G.iy = rr; G.lx = (aa - x0) / (x1 - x0); G.ly = (b - y0) / (y1 - y0);
    G.d = Math.min((aa - x0) * ax, (x1 - aa) * ax, (b - y0) * ay, (y1 - b) * ay);
  }
  // herringbone, bricks k units long and 1 unit wide; x,y in units, period 2k
  function herring(x, y, k, unit) {
    const yf = Math.floor(y), t = pmod(x - yf, 2 * k);
    if (t < k) { G.ix = pmod(Math.floor((x - yf) / (2 * k)), 64); G.iy = pmod(yf, 2 * k); G.lx = t / k; G.ly = y - yf; G.d = Math.min(t, k - t, G.ly, 1 - G.ly) * unit; G.h = 0; }
    else { const xc = Math.floor(x), ti = Math.floor(t), y0 = yf - (2 * k - 1 - ti); G.ix = pmod(xc, 2 * k) + 100; G.iy = pmod(y0, 2 * k); G.lx = (y - y0) / k; G.ly = x - xc; G.d = Math.min(y - y0, k - (y - y0), G.ly, 1 - G.ly) * unit; G.h = 1; }
  }
  function hexg(a, b, cols, rows, w) {
    let best = 1e9, bi = 0, bj = 0, bd = 0;
    const r0 = Math.floor(b);
    for (let r = r0; r <= r0 + 1; r++) {
      const off = pmod(r, 2) * 0.5, cx = Math.round(a - off) + off;
      const dx = Math.abs(a - cx) * w, dy = Math.abs(b - r) * w * 0.866, e = dx * dx + dy * dy;
      if (e < best) { best = e; bi = Math.floor(cx); bj = r; bd = Math.max(dx, dx * 0.5 + dy * 0.866); }
    }
    G.ix = pmod(bi, cols); G.iy = pmod(bj, rows); G.lx = 0.5; G.ly = 0.5; G.d = w / 2 - bd;
  }
  function voro(a, b, cols, rows, seed) {
    const xi = Math.floor(a), yi = Math.floor(b); let f1 = 9, f2 = 9, ix = 0, iy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = pmod(xi + i, cols), cy = pmod(yi + j, rows);
      const px = xi + i + 0.15 + 0.7 * hash2(cx, cy, seed), py = yi + j + 0.15 + 0.7 * hash2(cx, cy, seed + 1);
      const d = Math.hypot(a - px, b - py);
      if (d < f1) { f2 = f1; f1 = d; ix = cx; iy = cy; } else if (d < f2) f2 = d;
    }
    G.ix = ix; G.iy = iy; G.d = (f2 - f1) * 0.5;
  }

  /* ---------- surfaces ---------- */
  function marble(u, v, P, o, ox, oy) {
    // clean ground, crisp thin main veins that fade in and out, finer feathering branches
    const s = P.seed, per = P.per || 2;
    const w1 = fbm(u * 2 + ox, v * 2 + oy, 2, 2, s, 4), w2 = fbm(u * 2 + oy, v * 2 + ox, 2, 2, s + 9, 4);
    const x = u * per + (w1 - 0.5) * P.warp + ox, y = v * per + (w2 - 0.5) * P.warp + oy * 1.3;
    const n = fbm(x, y, per, per, s + 3, 2), l1 = 1 - Math.abs(2 * n - 1);
    const fade = sstep(0.3, 0.6, fbm(x * 1.5 + 4, y * 1.5, per * 2, per * 2, s + 21, 2));
    let t = sstep(1 - P.w1, 1 - P.w1 * 0.25, l1) * (0.35 + 0.65 * fade) * P.a;
    const n2 = fbm(x * 3 + 11 + (w2 - 0.5) * 2, y * 3 + (w1 - 0.5) * 2, per * 3, per * 3, s + 5, 2), l2 = 1 - Math.abs(2 * n2 - 1);
    const near = sstep(0.55, 0.95, l1) * 0.8 + 0.2 * sstep(0.5, 0.7, fbm(x * 2, y * 2 + 9, per * 2, per * 2, s + 33, 2));
    t += sstep(1 - P.w2, 1 - P.w2 * 0.2, l2) * near * P.b;
    const n3 = fbm(x * 7 + 3, y * 7, per * 7, per * 7, s + 6, 2), l3 = 1 - Math.abs(2 * n3 - 1);
    t += sstep(1 - P.w2 * 0.8, 1, l3) * sstep(0.7, 0.97, l1) * P.b * 0.6;
    const cloud = fbm(u * 3 + ox, v * 3 + oy, 3, 3, s + 30, 3);
    t = clamp(t + Math.max(0, cloud - 0.5) * P.c * 0.5, 0, 1);
    const g = clamp((fbm(x * 0.7 + 3, y * 0.7, per, per, s + 40, 3) - 0.42) * 2.4, 0, 1);
    const vc = P.vein2 ? mixc(P.vein, P.vein2, g) : P.vein, c = mixc(P.base, vc, t), k = 1 + (cloud - 0.5) * (P.tone || 0.03);
    o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; o.h = 0.5; o.ro = P.rough + t * 0.04;
  }
  function speckle(u, v, P, o) {
    // rounded mineral grains at three sizes with soft edges
    const s = P.seed, cl = fbm(u * 5, v * 5, 5, 5, s + 2, 4);
    let c = mixc(P.base, P.c3, clamp((cl - 0.4) * P.cloud, 0, 1));
    const wu = (fbm(u * 24, v * 24, 24, 24, s + 50, 2) - 0.5), wv = (fbm(u * 24 + 7, v * 24, 24, 24, s + 51, 2) - 0.5);
    for (let i = 0; i < P.sc.length; i++) { const n = P.sc[i]; voro(u * n + wu * n * 0.03, v * n + wv * n * 0.03, n, n, s + i * 13);
      const h = hash2(G.ix, G.iy, s + i * 7 + 1), e = sstep(0.0, 0.22, G.d), al = P.al[i];
      if (h < P.pd) c = mixc(c, P.c1, e * al * (0.55 + 0.45 * hash2(G.iy, G.ix, s + 3)));
      else if (h > 1 - P.pl) c = mixc(c, P.c2, e * al * (0.5 + 0.5 * hash2(G.iy, G.ix, s + 4)));
      else if (h > 0.45 && h < 0.45 + (P.pm || 0)) c = mixc(c, P.c3, e * al * 0.8); }
    o.r = c[0]; o.g = c[1]; o.b = c[2]; o.h = 0.5; o.ro = P.rough;
  }
  function concrete(u, v, P, o) {
    const s = P.seed, n = fbm(u * 4, v * 4, 4, 4, s, 5), n2 = fbm(u * 14, v * 14, 14, 14, s + 7, 3), sp = vnoise(u * 200, v * 200, 200, 200, s + 2);
    let c = mixc(P.base, P.c2, clamp((n - 0.35) * 1.8, 0, 1)); c = mixc(c, P.c3 || P.c2, (n2 - 0.5) * 0.5);
    const k = 1 + (sp - 0.5) * 0.09; o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
    o.h = 0.5 + (n2 - 0.5) * 0.25 + (sp - 0.5) * 0.12; o.ro = P.rough + (n - 0.5) * 0.15;
  }
  function wood(x, y, Ly, sd, P, o) {
    const cy = Math.max(1, Math.round(Ly * 1.3)), yn = y / Ly;
    const w = fbm(x * 9 + sd * 13.7, yn * cy, 4096, cy, 5, 3);
    let g = 0.5 + 0.5 * Math.sin((x * P.rings + w * P.wob + sd * 9) * 6.2832); g = Math.pow(g, P.sharp);
    const f1 = vnoise(x * 460 + sd * 7, yn * cy * 12, 8192, cy * 12, 9), f2 = vnoise(x * 150 + sd, yn * cy * 4, 8192, cy * 4, 4);
    let t = g * P.contrast + (f1 - 0.5) * P.fiber + (f2 - 0.5) * P.fiber * 0.9 + (w - 0.5) * P.cloud;
    if (P.pore) { const pr = vnoise(x * 1100 + sd * 3, yn * cy * 36, 8192, cy * 36, 21); if (pr > 0.7) t += (pr - 0.7) * P.pore; }
    if (P.knot) { // a few knots per board
      const kx = (hash2(sd * 977 | 0, 3, 5) - 0.5) * 0.08 + P.kx, ky = hash2(sd * 977 | 0, 4, 5) * Ly;
      let dy = Math.abs(y - ky); dy = Math.min(dy, Ly - dy); const dk = Math.hypot((x - Math.floor(x / 0.2) * 0.2 - 0.1 - kx) * 2.2, dy * 0.8);
      if (dk < 0.045) t += (1 - dk / 0.045) * P.knot * (0.6 + 0.4 * Math.sin(dk * 700));
    }
    t = clamp(0.35 + t, 0, 1);
    const c = mixc(P.light, P.dark, t), tone = 1 + (hash2(sd * 7919 | 0, 1, 3) - 0.5) * P.vary;
    o.r = c[0] * tone; o.g = c[1] * tone; o.b = c[2] * tone; o.h = 0.55 - t * 0.14 + (f1 - 0.5) * 0.06; o.ro = P.rough + t * 0.08;
  }

  /* ---------- definitions: { su, sv, fn, bump, rmap } ---------- */
  const WOODS = {
    oak:     { light: hex('#d9b98c'), dark: hex('#a8825a'), rings: 26, wob: 9, sharp: 1.6, contrast: 0.42, fiber: 0.3, cloud: 0.35, pore: 1.6, vary: 0.14, rough: 0.5 },
    whiteoak:{ light: hex('#e3cfae'), dark: hex('#b89b74'), rings: 30, wob: 8, sharp: 1.5, contrast: 0.36, fiber: 0.28, cloud: 0.3, pore: 1.4, vary: 0.1, rough: 0.52 },
    bleached:{ light: hex('#e9dfcd'), dark: hex('#c9b99f'), rings: 28, wob: 8, sharp: 1.5, contrast: 0.3, fiber: 0.26, cloud: 0.3, pore: 1.2, vary: 0.09, rough: 0.56 },
    walnut:  { light: hex('#8a6344'), dark: hex('#3f2a1c'), rings: 18, wob: 11, sharp: 1.2, contrast: 0.5, fiber: 0.28, cloud: 0.5, pore: 0.6, vary: 0.16, rough: 0.42 },
    hickory: { light: hex('#b98a5c'), dark: hex('#5d3d25'), rings: 14, wob: 13, sharp: 1.1, contrast: 0.55, fiber: 0.3, cloud: 0.7, pore: 0.8, vary: 0.34, rough: 0.55, knot: 0.9, kx: 0 },
    cedar:   { light: hex('#c98a55'), dark: hex('#8a4f2b'), rings: 22, wob: 10, sharp: 1.4, contrast: 0.45, fiber: 0.3, cloud: 0.5, pore: 0, vary: 0.2, rough: 0.7, knot: 0.7, kx: 0.02 },
    fir:     { light: hex('#d6a56c'), dark: hex('#a3693a'), rings: 34, wob: 6, sharp: 2.2, contrast: 0.5, fiber: 0.22, cloud: 0.3, pore: 0, vary: 0.12, rough: 0.66 },
    darkstain:{ light: hex('#5a3f2c'), dark: hex('#2a1b12'), rings: 22, wob: 10, sharp: 1.4, contrast: 0.5, fiber: 0.3, cloud: 0.5, pore: 0.5, vary: 0.14, rough: 0.6 },
    espresso:{ light: hex('#4a372b'), dark: hex('#1f1612'), rings: 20, wob: 9, sharp: 1.3, contrast: 0.45, fiber: 0.3, cloud: 0.4, pore: 0.8, vary: 0.1, rough: 0.45 },
    graywash:{ light: hex('#b9b1a4'), dark: hex('#7f776c'), rings: 24, wob: 9, sharp: 1.5, contrast: 0.42, fiber: 0.3, cloud: 0.4, pore: 1.2, vary: 0.14, rough: 0.6 },
    maple:   { light: hex('#e6cfa6'), dark: hex('#cfae7c'), rings: 20, wob: 7, sharp: 1.2, contrast: 0.22, fiber: 0.16, cloud: 0.3, pore: 0, vary: 0.08, rough: 0.45 },
    whitewash:{ light: hex('#efeae0'), dark: hex('#d5cdbf'), rings: 26, wob: 8, sharp: 1.5, contrast: 0.3, fiber: 0.2, cloud: 0.25, pore: 0.6, vary: 0.06, rough: 0.6 },
    teak:    { light: hex('#b9854f'), dark: hex('#7c5230'), rings: 24, wob: 8, sharp: 1.4, contrast: 0.4, fiber: 0.28, cloud: 0.4, pore: 0.7, vary: 0.12, rough: 0.6 }
  };
  function veneerDef(P) { // continuous boards, grain along v
    const S = 1.2, nb = 4;
    return { su: S, sv: S, bump: 0.5, fn(u, v, o) { const b = Math.floor(u * nb), sd = hash2(b, 2, 77) * 0.25; wood(u * S + sd * 40, v * S, S, sd, Object.assign({}, P, { vary: P.vary * 0.25 }), o); } };
  }
  function planksDef(P, opt) { // planks run along u
    const S = opt.S || 2.0, pw = opt.w || 0.18, rows = Math.round(S / pw), nj = opt.joints === 0 ? 1 : (opt.joints || 2), gap = opt.gap || 0.0016, bev = opt.bev || 0.004, hb = opt.herring;
    if (hb) { const k = 4, unit = S / (2 * k * 2); return { su: S, sv: S, bump: 1.6, fn(u, v, o) { herring(u * 4 * k, v * 4 * k, k, unit); const sd = hash2(G.ix, G.iy, 31); wood(G.ly * unit + sd * 50, G.lx * k * unit, k * unit, sd, P, o); const e = sstep(gap * 0.4, gap + bev, G.d); o.r *= 0.35 + 0.65 * e; o.g *= 0.35 + 0.65 * e; o.b *= 0.35 + 0.65 * e; o.h = o.h * e; } }; }
    return { su: S, sv: S, bump: opt.bump || 1.6, fn(u, v, o) {
      const yv = v * rows, row = Math.floor(yv), fy = yv - row, xu = u * nj + hash2(row, 1, 41), j = Math.floor(xu), fx = xu - j, sd = hash2(row, pmod(j, nj), 46);
      wood(fy * pw + sd * 50, fx * S / nj, S / nj, sd, P, o);
      let d = Math.min(fy, 1 - fy) * pw; if (opt.joints !== 0) d = Math.min(d, Math.min(fx, 1 - fx) * S / nj);
      const e = sstep(gap * 0.4, gap + bev, d); const k = (opt.dark || 0.35) + (1 - (opt.dark || 0.35)) * e; o.r *= k; o.g *= k; o.b *= k; o.h = o.h * e;
    } };
  }
  function butcherDef(P) { const S = 1.2, rows = 30; return { su: S, sv: S, bump: 0.4, fn(u, v, o) { const yv = v * rows, row = Math.floor(yv), fy = yv - row, xu = u * 3 + hash2(row, 1, 5), j = Math.floor(xu), sd = hash2(row, pmod(j, 3), 6); wood(fy * 0.04 + sd * 30, (xu - j) * 0.4, 0.4, sd, P, o); const d = Math.min(fy, 1 - fy, (xu - j) * 10, (1 - xu + j) * 10); const k = 0.82 + 0.18 * sstep(0, 0.06, d); o.r *= k; o.g *= k; o.b *= k; } }; }

  const TILE_KIND = {
    gloss:  { var: 0.03, cloud: 0.02, wav: 0.05, chip: 0, rough: 0.12, bev: 0.004 },
    matte:  { var: 0.05, cloud: 0.08, wav: 0.04, chip: 0, rough: 0.7, bev: 0.002 },
    zellige:{ var: 0.2, cloud: 0.22, wav: 0.55, chip: 0.0016, rough: 0.1, bev: 0.004, tilt: 0.5 },
    stone:  { var: 0.1, cloud: 0.25, wav: 0.2, chip: 0.0006, rough: 0.6, bev: 0.002 },
    terra:  { var: 0.16, cloud: 0.3, wav: 0.3, chip: 0.0012, rough: 0.8, bev: 0.004 }
  };
  // P: {w,h,layout,vertical,grout,gw,base,kind,marble}
  function tileDef(P) {
    const K = Object.assign({}, TILE_KIND[P.kind || 'gloss'], P.k || {}), gw = P.gw == null ? 0.003 : P.gw, seed = P.seed || 5;
    let w = P.w, h = P.h, lay = P.layout || 'brick', su, sv, cols, rows, k = 1, unit = 0, rep = 1;
    if (lay === 'hex') { cols = Math.max(2, Math.round(0.5 / w)); rows = Math.max(2, 2 * Math.round(0.25 / (w * 0.866))); su = cols * w; sv = rows * w * 0.866; }
    else if (lay === 'herring') { const lo = Math.min(w, h), hi = Math.max(w, h); k = Math.max(2, Math.round(hi / lo)); unit = lo; rep = Math.max(1, Math.round(0.5 / (2 * k * unit))); su = sv = 2 * k * unit * rep; }
    else { cols = Math.max(1, Math.round(0.6 / w)); rows = Math.max(2, 2 * Math.round(0.3 / h)); su = cols * w; sv = rows * h; }
    const vert = P.vertical && lay !== 'hex' && lay !== 'herring';
    const def = { su: vert ? sv : su, sv: vert ? su : sv, bump: P.bump || 2.2, rmap: true, fn(uu, vv, o) {
      const u = vert ? vv : uu, v = vert ? uu : vv;
      if (lay === 'hex') hexg(u * cols, v * rows, cols, rows, w);
      else if (lay === 'herring') herring(u * 2 * k * rep, v * 2 * k * rep, k, unit);
      else jgrid(u * cols, v * rows, cols, rows, 0, 0, lay === 'brick' ? 0.5 : lay === 'third' ? 1 / 3 : 0, seed, w, h);
      const id = hash2(G.ix, G.iy, seed), id2 = hash2(G.ix, G.iy, seed + 9);
      let d = G.d; if (K.chip) d += (vnoise(u * 90, v * 90, 90, 90, seed + 2) - 0.5) * K.chip * 2;
      const n = fbm(u * 8 + id * 30, v * 8 + id2 * 30, 4096, 4096, seed + 4, 3), nf = vnoise(u * 60 + id * 9, v * 60, 4096, 4096, seed + 6);
      if (P.marble) marble(u, v, P.marble, o, id * 7, id2 * 5);
      else { const tone = 1 + (id - 0.5) * K.var * 2 + (n - 0.5) * K.cloud * 2; let c = P.base; if (P.base2) c = mixc(P.base, P.base2, clamp(id2 * 1.2 - 0.1 + (n - 0.5) * 0.5, 0, 1)); o.r = c[0] * tone; o.g = c[1] * tone; o.b = c[2] * tone; o.ro = K.rough + (nf - 0.5) * 0.06; }
      if (P.marble) o.ro = P.marble.rough;
      const e = sstep(gw * 0.5, gw * 0.5 + K.bev, d);
      let hh = 0.62 + (n - 0.5) * K.wav + (nf - 0.5) * K.wav * 0.25; if (K.tilt) hh += ((G.lx - 0.5) * (id - 0.5) + (G.ly - 0.5) * (id2 - 0.5)) * K.tilt;
      if (d < gw * 0.5 + K.bev * 0.3) { const gt = 1 - sstep(gw * 0.3, gw * 0.5 + K.bev * 0.3, d), gn = 1 + (vnoise(u * 300, v * 300, 300, 300, 3) - 0.5) * 0.12; o.r = lerp(o.r, P.grout[0] * gn, gt); o.g = lerp(o.g, P.grout[1] * gn, gt); o.b = lerp(o.b, P.grout[2] * gn, gt); o.ro = lerp(o.ro, 0.95, gt); }
      o.h = lerp(0.3, hh, e);
    } };
    return def;
  }
  function ledgerDef(P) { // stacked stone
    const S = 1.0, cols = 4, rows = P.rows || 14;
    return { su: S, sv: S, bump: P.bump || 7, fn(u, v, o) {
      jgrid(u * cols, v * rows, cols, rows, 0.85, 0.5, 0, P.seed, S / cols, S / rows);
      const id = hash2(G.ix, G.iy, P.seed + 1), id2 = hash2(G.ix, G.iy, P.seed + 2), n = fbm(u * 24, v * 24, 24, 24, P.seed + 3, 4), n2 = vnoise(u * 160, v * 160, 160, 160, 8);
      let c = id2 < 0.4 ? mixc(P.c1, P.c2, id2 * 2.5) : mixc(P.c2, P.c3, (id2 - 0.4) * 1.66); const tone = 0.86 + n * 0.3 + (n2 - 0.5) * 0.1;
      const e = sstep(0.0012, P.gap || 0.006, G.d), k = (P.mortar ? 1 : 0.22 + 0.78 * e) * tone;
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      if (P.mortar) { o.r = lerp(P.mortar[0], o.r, e); o.g = lerp(P.mortar[1], o.g, e); o.b = lerp(P.mortar[2], o.b, e); }
      o.h = e * (0.35 + id * 0.55 + (n - 0.5) * 0.3 + (G.ly - 0.5) * (id2 - 0.5) * 0.3); o.ro = 0.9;
    } };
  }
  function brickDef(P) {
    const cols = 4, rows = 12, su = cols * 0.215, sv = rows * 0.075;
    return { su, sv, bump: 4, fn(u, v, o) {
      jgrid(u * cols, v * rows, cols, rows, 0, 0, 0.5, 3, 0.215, 0.075);
      const id = hash2(G.ix, G.iy, P.seed), n = fbm(u * 30, v * 30, 30, 30, 5, 3), n2 = vnoise(u * 200, v * 200, 200, 200, 2);
      const c = mixc(P.c1, P.c2, clamp(id * 1.2 + (n - 0.5) * 0.8, 0, 1)), e = sstep(0.004, 0.008, G.d + (n2 - 0.5) * 0.002), tone = 0.9 + n2 * 0.2;
      o.r = lerp(P.mortar[0], c[0] * tone, e); o.g = lerp(P.mortar[1], c[1] * tone, e); o.b = lerp(P.mortar[2], c[2] * tone, e);
      o.h = e * (0.6 + (n - 0.5) * 0.3 + (n2 - 0.5) * 0.15) + (1 - e) * 0.25; o.ro = 0.92;
    } };
  }
  function stampedDef(P) { // stamped concrete, ashlar pattern
    const S = 2.4, cols = 3, rows = 4;
    return { su: S, sv: S, bump: 3.2, fn(u, v, o) {
      concrete(u, v, P, o);
      jgrid(u * cols, v * rows, cols, rows, 0.7, 0.55, 0, P.seed + 4, S / cols, S / rows);
      const id = hash2(G.ix, G.iy, 3), cl = fbm(u * 18 + id * 20, v * 18, 4096, 4096, 9, 4), e = sstep(0.004, 0.02, G.d);
      const tone = (0.9 + id * 0.16) * (0.82 + 0.18 * e) * (0.92 + cl * 0.16);
      const a = clamp((cl - 0.55) * 2.2, 0, 1) * 0.5 + (1 - e) * 0.5; const c2 = P.release;
      o.r = lerp(o.r * tone, c2[0], a); o.g = lerp(o.g * tone, c2[1], a); o.b = lerp(o.b * tone, c2[2], a);
      o.h = e * (0.6 + (cl - 0.5) * 0.5); o.ro = 0.62 + (1 - e) * 0.2;
    } };
  }
  function flagDef(P) {
    const S = 2.4, n = 5;
    return { su: S, sv: S, bump: 3.5, fn(u, v, o) {
      voro(u * n + (fbm(u * 3, v * 3, 3, 3, 4, 2) - 0.5) * 0.3, v * n, n, n, P.seed);
      const id = hash2(G.ix, G.iy, 2), id2 = hash2(G.ix, G.iy, 8), cl = fbm(u * 20 + id * 9, v * 20, 4096, 4096, 3, 4), sp = vnoise(u * 180, v * 180, 180, 180, 1);
      const c = id2 < 0.5 ? mixc(P.c1, P.c2, id2 * 2) : mixc(P.c2, P.c3, id2 * 2 - 1), e = sstep(0.02, 0.05, G.d), tone = 0.86 + cl * 0.26 + (sp - 0.5) * 0.08;
      o.r = lerp(P.grout[0], c[0] * tone, e); o.g = lerp(P.grout[1], c[1] * tone, e); o.b = lerp(P.grout[2], c[2] * tone, e);
      o.h = e * (0.55 + id * 0.2 + (cl - 0.5) * 0.45) + (1 - e) * 0.2; o.ro = 0.8;
    } };
  }
  function sidingDef(P) { // lap siding or board & batten: colour is flat, the relief does the work
    const S = 1.2, n = P.batten ? 3 : 8;
    return { su: S, sv: S, bump: 5, fn(u, v, o) {
      const g = vnoise(u * (P.batten ? 300 : 12), v * (P.batten ? 12 : 300), 4096, 4096, 3);
      const k = 1 + (g - 0.5) * 0.05; o.r = P.c[0] * k; o.g = P.c[1] * k; o.b = P.c[2] * k; o.ro = 0.75;
      if (P.batten) { const f = (u * n) % 1, d = Math.abs(f - 0.5); o.h = d < 0.07 ? 1 : 0.4; if (d > 0.07 && d < 0.09) { o.r *= 0.8; o.g *= 0.8; o.b *= 0.8; } }
      else { const f = (v * n) % 1; o.h = 0.2 + f * 0.8; if (f < 0.06) { const s = 0.62 + f * 6; o.r *= s; o.g *= s; o.b *= s; } }
    } };
  }
  const DEFS = {
    paintbump: () => ({ su: 0.6, sv: 0.6, bump: 0.5, normalOnly: true, fn(u, v, o) { o.h = 0.5 + (fbm(u * 60, v * 60, 60, 60, 2, 3) - 0.5) * 0.6; } }),
    fabric: () => ({ su: 0.12, sv: 0.12, bump: 1.6, normalOnly: true, fn(u, v, o) { const a = Math.sin(u * 40 * 6.2832), b = Math.sin(v * 40 * 6.2832); o.h = 0.5 + a * b * 0.3 + (vnoise(u * 90, v * 90, 90, 90, 3) - 0.5) * 0.35; } }),
    reeded: () => ({ su: 0.15, sv: 0.15, bump: 5, normalOnly: true, fn(u, v, o) { o.h = Math.abs(Math.sin(u * 8 * 3.14159)); } }),
    frost: () => ({ su: 0.2, sv: 0.2, bump: 1.2, normalOnly: true, fn(u, v, o) { o.h = vnoise(u * 120, v * 120, 120, 120, 5); } }),
    water: () => ({ su: 2.2, sv: 2.2, bump: 2.6, normalOnly: true, fn(u, v, o) { o.h = fbm(u * 5, v * 5, 5, 5, 11, 4) * 0.7 + 0.3 * (0.5 + 0.5 * Math.sin((u * 3 + fbm(u * 3, v * 3, 3, 3, 2, 2)) * 6.2832)); } }),
    brushed: () => ({ su: 0.3, sv: 0.3, bump: 0.35, normalOnly: true, fn(u, v, o) { o.h = vnoise(u * 6, v * 400, 6, 400, 8); } }),
    grass: () => ({ su: 3, sv: 3, bump: 1.5, fn(u, v, o) { const n = fbm(u * 5, v * 5, 5, 5, 3, 4), b = vnoise(u * 260, v * 90, 260, 90, 5), b2 = vnoise(u * 90, v * 260, 90, 260, 7); const c = mixc(mixc([58, 92, 40], [104, 138, 62], n), [36, 66, 30], (b * b2) * 0.9); o.r = c[0]; o.g = c[1]; o.b = c[2]; o.h = b * 0.5 + b2 * 0.5; o.ro = 0.95; } }),
    shingle: () => ({ su: 1.2, sv: 1.2, bump: 4, fn(u, v, o) { jgrid(u * 4, v * 8, 4, 8, 0.3, 0, 0.5, 6, 0.3, 0.15); const id = hash2(G.ix, G.iy, 2), sp = vnoise(u * 260, v * 260, 260, 260, 3), k = (0.8 + id * 0.3) * (0.85 + sp * 0.3) * (0.6 + 0.4 * sstep(0, 0.25, 1 - G.ly)); o.r = 62 * k; o.g = 60 * k; o.b = 62 * k; o.h = (1 - G.ly) * 0.8 + sp * 0.2; o.ro = 0.95; } }),
    rug: (P) => ({ su: 1, sv: 1, bump: 1.8, fn(u, v, o) { const a = Math.sin(u * 160 * 6.2832) * Math.sin(v * 160 * 6.2832), n = fbm(u * 6, v * 6, 6, 6, 4, 3); let c = mixc(P.c1, P.c2, clamp((n - 0.35) * 1.6, 0, 1)); const m = Math.abs(((u * 6) % 1) - 0.5) + Math.abs(((v * 6) % 1) - 0.5); if (P.pat && Math.abs(m - 0.42) < 0.035) c = mixc(c, P.c3, 0.75); const k = 0.92 + a * 0.08; o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; o.h = 0.5 + a * 0.4; o.ro = 1; } }),
    felt: () => ({ su: 0.5, sv: 0.5, bump: 0.6, normalOnly: true, fn(u, v, o) { o.h = vnoise(u * 200, v * 200, 200, 200, 3); } })
  };

  /* ---------- rasterise ---------- */
  function raster(def, N, crop) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), d = img.data;
    const H = def.bump ? new Float32Array(N * N) : null, R = def.rmap ? new Uint8ClampedArray(N * N) : null, o = { r: 128, g: 128, b: 128, h: 0.5, ro: 0.5 };
    let i = 0, p = 0;
    for (let y = 0; y < N; y++) { const v = (y + 0.5) / N * crop; for (let x = 0; x < N; x++) { def.fn((x + 0.5) / N * crop, v, o); d[i] = o.r; d[i + 1] = o.g; d[i + 2] = o.b; d[i + 3] = 255; if (H) H[p] = o.h; if (R) R[p] = o.ro * 255; i += 4; p++; } }
    return { cv, ctx, img, H, R, N };
  }
  function toCanvas(N, fill) { const cv = document.createElement('canvas'); cv.width = cv.height = N; const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N); fill(img.data); ctx.putImageData(img, 0, 0); return cv; }
  function tex(cv, def, srgb) { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / def.su, 1 / def.sv); t.anisotropy = Tex.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
  function build(def, N) {
    const r = raster(def, N, 1), out = { su: def.su, sv: def.sv };
    if (!def.normalOnly) { r.ctx.putImageData(r.img, 0, 0); out.map = tex(r.cv, def, true); }
    if (r.H) { const H = r.H, s = def.bump * N / 512;
      out.normalMap = tex(toCanvas(N, (d) => { let i = 0; for (let y = 0; y < N; y++) { const ym = ((y + N - 1) % N) * N, yp = ((y + 1) % N) * N, y0 = y * N; for (let x = 0; x < N; x++) { const xm = (x + N - 1) % N, xp = (x + 1) % N; let nx = -(H[y0 + xp] - H[y0 + xm]) * s, ny = -(H[yp + x] - H[ym + x]) * s; const l = 1 / Math.sqrt(nx * nx + ny * ny + 1); d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255; i += 4; } } }), def, false); }
    if (r.R) { const R = r.R; out.roughnessMap = tex(toCanvas(N, (d) => { for (let p = 0, i = 0; p < R.length; p++, i += 4) { d[i] = d[i + 1] = d[i + 2] = R[p]; d[i + 3] = 255; } }), def, false); }
    return out;
  }
  function swatch(def, N) { const zoom = Math.min(1, 0.45 / Math.min(def.su, def.sv)); const r = raster(def, N || 72, zoom); r.ctx.putImageData(r.img, 0, 0); return r.cv.toDataURL('image/jpeg', 0.86); }
  return { WOODS, DEFS, veneerDef, planksDef, butcherDef, tileDef, ledgerDef, brickDef, stampedDef, flagDef, sidingDef, marble, speckle, concrete, build, swatch, aniso: 4, hi: false };
})();
