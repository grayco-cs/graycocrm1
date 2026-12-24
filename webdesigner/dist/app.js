(function(){"use strict";
const THREE = GCV.THREE;
/* DRAFT — FOR THE OWNER'S APPROVAL. Not prices.
   Each choice gets a mark: 1 = $, 2 = $$, 3 = $$$. These drafts only reflect how such choices usually compare with each
   other in cost; GrayCo sets the real marks. The page labels them "Sample" until approved.
   "rules" match the start of a choice id; "ids" override single choices. */
var GC_TIERS = {
  draft: true,
  rules: [['p_', 1], ['c_', 1], ['w_', 2], ['s_', 2], ['t_', 1], ['f_', 2], ['m_', 2], ['a_', 2], ['tb_', 2], ['o_', 2], ['st_', 2], ['tg_', 2], ['fb_', 1], ['sd_', 1], ['pl_', 2]],
  ids: {
    w_walnut: 3, w_teak: 3, w_cherry: 3, s_quartz: 1, s_butcher: 1, s_concrete: 2, s_granite: 2, s_brown: 2, s_gold: 2, s_black: 2, s_veined: 2, s_terrazzo: 2,
    s_carrara: 3, s_calacatta: 3, s_soap: 3, s_nero: 3, s_blue: 3, s_crema: 3, s_lime: 3, s_walnutblock: 2, slab: 3,
    t_marble: 3, t_travertine: 3, t_slate: 2, t_terra: 2, t_seaglass: 2, t_pearl: 2, t_concrete: 2, f_walnut: 3, f_hickory: 2, f_gray: 1, f_oak: 2,
    m_black: 1, m_chrome: 1, m_nickel: 1, m_brass: 2, m_bronze: 2, m_copper: 3, a_white: 1, a_black: 1, a_steel: 2, a_blacksteel: 3, tb_white: 1, tb_black: 2, tb_stone: 3, tb_copper: 3,
    slab_door: 1, shaker: 1, slim: 2, raised: 2, bead: 2, glass: 3, none: 1, bar: 1, knob: 1, cup: 2, edge: 2,
    classic: 1, cooktop: 2, pro: 3, chimney: 1, insert: 1, shroud: 2, box: 2, plaster: 3, french: 1, builtin: 3, column: 3, under: 1, double: 1, apron: 2, apronsteel: 2,
    goose: 1, square: 2, spring: 2, bridge: 3, globe: 1, dome: 1, cone: 2, linear: 2, lantern: 3, floating: 2, furniture: 3, console: 1, vessel: 2, trough: 3,
    round: 1, rect: 1, arch: 2, pill: 2, wide: 2, oval: 2, slipper: 3, alcove: 1, clear: 1, frosted: 2, reeded: 3, frameless: 3, framed: 1, grid: 2, rain: 2, wall: 1, slide: 1,
    single: 1, tall: 2, onepiece: 2, wallhung: 3, tube: 2, pendant: 2, eased: 1, thick: 2, waterfall: 3, std: 1, full: 2
  }
};

/* Styles approved in the CRM are merged over the built-in list from here. Empty in the prototype: no network call. */
var GC_STYLE_DATA = [];
var GC_STYLE_PREVIEW = false; /* true shows a plain gray "Your photo here" box on style cards, for layout checks only */

/* Photo touch-up maths, shared by the page (and usable in a worker): grow an area from a tap, soften its edge, recolour it keeping the light and shadow. */
const PhotoCore = {
  // grow from (sx,sy) over pixels close in colour to the seed and to their neighbour; stops at edges. Returns a 0/1 mask.
  grow(d, w, h, sx, sy, tol) {
    const mask = new Uint8Array(w * h), st = new Int32Array(w * h), i0 = (sy * w + sx) * 4; let sr = 0, sg = 0, sb = 0, n = 0;
    for (let y = Math.max(0, sy - 2); y <= Math.min(h - 1, sy + 2); y++) for (let x = Math.max(0, sx - 2); x <= Math.min(w - 1, sx + 2); x++) { const i = (y * w + x) * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; } sr /= n; sg /= n; sb /= n;
    const sl = sr + sg + sb + 1, t2 = tol * tol, e2 = (tol * 0.5) * (tol * 0.5); let top = 0; st[top++] = sy * w + sx; mask[sy * w + sx] = 1; if (i0 < 0) return mask;
    while (top) { const p = st[--top], x = p % w, y = (p - x) / w, i = p * 4;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0 || mask[q]) continue; const j = q * 4, l = d[j] + d[j + 1] + d[j + 2] + 1, k = sl / l;
        // compare colour with the brightness taken out (so shadows on a wall stay in), and stop at sharp steps
        const dr = d[j] * k - sr, dg = d[j + 1] * k - sg, db = d[j + 2] * k - sb, er = d[j] - d[i], eg = d[j + 1] - d[i + 1], eb = d[j + 2] - d[i + 2], lum = (l - sl) / 3;
        if (dr * dr + dg * dg + db * db < t2 * 2.2 && er * er + eg * eg + eb * eb < e2 * 3 && lum * lum < t2 * 14) { mask[q] = 1; st[top++] = q; } } }
    return mask; },
  feather(mask, w, h, r) { const a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = mask[i]; for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / (2 * r + 1); } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / (2 * r + 1); } } } return a; },
  // paint the area with colour c, scaled by each pixel's own brightness against the area's typical brightness
  recolor(src, out, w, h, soft, c) { let sum = 0, n = 0; for (let i = 0; i < soft.length; i++) if (soft[i] > 0.6) { const j = i * 4; sum += src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11; n++; } const mean = n ? sum / n : 128;
    for (let i = 0; i < soft.length; i++) { const a = soft[i]; if (a <= 0.003) continue; const j = i * 4, l = (src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11) / mean, k = Math.min(2.2, Math.pow(l, 0.92)); for (let ch = 0; ch < 3; ch++) { const v = Math.min(255, c[ch] * k); out[j + ch] = out[j + ch] * (1 - a) + v * a; } } }
};

const PHOTO_CORE_SRC="/* Photo touch-up maths, shared by the page (and usable in a worker): grow an area from a tap, soften its edge, recolour it keeping the light and shadow. */\nconst PhotoCore = {\n  // grow from (sx,sy) over pixels close in colour to the seed and to their neighbour; stops at edges. Returns a 0/1 mask.\n  grow(d, w, h, sx, sy, tol) {\n    const mask = new Uint8Array(w * h), st = new Int32Array(w * h), i0 = (sy * w + sx) * 4; let sr = 0, sg = 0, sb = 0, n = 0;\n    for (let y = Math.max(0, sy - 2); y <= Math.min(h - 1, sy + 2); y++) for (let x = Math.max(0, sx - 2); x <= Math.min(w - 1, sx + 2); x++) { const i = (y * w + x) * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; } sr /= n; sg /= n; sb /= n;\n    const sl = sr + sg + sb + 1, t2 = tol * tol, e2 = (tol * 0.5) * (tol * 0.5); let top = 0; st[top++] = sy * w + sx; mask[sy * w + sx] = 1; if (i0 < 0) return mask;\n    while (top) { const p = st[--top], x = p % w, y = (p - x) / w, i = p * 4;\n      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0 || mask[q]) continue; const j = q * 4, l = d[j] + d[j + 1] + d[j + 2] + 1, k = sl / l;\n        // compare colour with the brightness taken out (so shadows on a wall stay in), and stop at sharp steps\n        const dr = d[j] * k - sr, dg = d[j + 1] * k - sg, db = d[j + 2] * k - sb, er = d[j] - d[i], eg = d[j + 1] - d[i + 1], eb = d[j + 2] - d[i + 2], lum = (l - sl) / 3;\n        if (dr * dr + dg * dg + db * db < t2 * 2.2 && er * er + eg * eg + eb * eb < e2 * 3 && lum * lum < t2 * 14) { mask[q] = 1; st[top++] = q; } } }\n    return mask; },\n  feather(mask, w, h, r) { const a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = mask[i]; for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / (2 * r + 1); } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / (2 * r + 1); } } } return a; },\n  // paint the area with colour c, scaled by each pixel's own brightness against the area's typical brightness\n  recolor(src, out, w, h, soft, c) { let sum = 0, n = 0; for (let i = 0; i < soft.length; i++) if (soft[i] > 0.6) { const j = i * 4; sum += src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11; n++; } const mean = n ? sum / n : 128;\n    for (let i = 0; i < soft.length; i++) { const a = soft[i]; if (a <= 0.003) continue; const j = i * 4, l = (src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11) / mean, k = Math.min(2.2, Math.pow(l, 0.92)); for (let ch = 0; ch < 3; ch++) { const v = Math.min(255, c[ch] * k); out[j + ch] = out[j + ch] * (1 - a) + v * a; } } }\n};\n";
const GC_THUMBS=[];
// ---- util.js
/* Small helpers: random, noise, colour, easing, storage. */
function rng(seed) { let s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s + 11, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function pmod(a, n) { return ((a % n) + n) % n; }
// value noise that repeats every px / py cells (so textures tile)
function vnoise(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = pmod(xi, px), x1 = (x0 + 1) % px, y0 = pmod(yi, py), y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, px, py, seed, oct) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, px, py, seed + i * 17); n += a; x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5; } return s / n; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeIO = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function cssc(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
const Store = {
  key: 'grayco.webdesigner.v1',
  load() { try { const s = window.localStorage.getItem(this.key); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  save(o) { try { window.localStorage.setItem(this.key, JSON.stringify(o)); } catch (e) { /* private mode: fine */ } },
  clear() { try { window.localStorage.removeItem(this.key); } catch (e) { /* fine */ } }
};
const REDUCED = (function () { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
function el(tag, attrs, kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  if (kids) for (const c of [].concat(kids)) if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}

// ---- tex.js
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

// ---- catalog.js
/* The product list: finishes (materials), pieces and their options, and the eight styles.
   Plain descriptions only: no makers, no prices. */
const FIN = {};
function F(id, n, d, spec) { FIN[id] = Object.assign({ id, n, d }, spec); }
// wall paints
[['p_white', 'Soft White', '#f1eee6'], ['p_linen', 'Warm Linen', '#e8dfd0'], ['p_oat', 'Oat', '#d9ccb6'], ['p_greige', 'Greige', '#c9c2b4'], ['p_mushroom', 'Mushroom', '#b3a596'],
 ['p_sage', 'Pale Sage', '#c3cbb6'], ['p_olive', 'Olive', '#7d8262'], ['p_forest', 'Deep Forest', '#2f4034'], ['p_mist', 'Mist Blue', '#c5d2d6'], ['p_denim', 'Denim Blue', '#5d7689'],
 ['p_ink', 'Ink Blue', '#27324a'], ['p_blush', 'Clay Blush', '#d8b9a6'], ['p_terra', 'Terracotta', '#b56a4a'], ['p_storm', 'Storm Gray', '#8a8d8f'], ['p_char', 'Charcoal', '#3d3e40'], ['p_black', 'Soft Black', '#1f1f20']
].forEach((a) => F(a[0], a[1], 'Wall paint, washable eggshell', { t: 'paint', c: a[2] }));
// cabinet / door paints (satin)
[['c_white', 'Bright White', '#f4f2ed'], ['c_cream', 'Cream', '#ebe3d2'], ['c_greige', 'Greige', '#bfb8aa'], ['c_mushroom', 'Mushroom', '#9f9283'], ['c_sage', 'Sage Green', '#8f9c84'],
 ['c_forest', 'Forest Green', '#2c4234'], ['c_dusty', 'Dusty Blue', '#8fa3b1'], ['c_midnight', 'Midnight Blue', '#232d45'], ['c_clay', 'Clay', '#a9674c'], ['c_char', 'Charcoal', '#3a3b3d'], ['c_black', 'Matte Black', '#19191a']
].forEach((a) => F(a[0], a[1], 'Painted finish, satin', { t: 'lacq', c: a[2] }));
[['w_whiteoak', 'White Oak', 'whiteoak'], ['w_oak', 'Natural Oak', 'oak'], ['w_walnut', 'Walnut', 'walnut'], ['w_hickory', 'Rustic Hickory', 'hickory'], ['w_espresso', 'Espresso Stain', 'espresso'], ['w_gray', 'Driftwood Gray', 'graywash'], ['w_maple', 'Maple', 'maple'],
 ['w_cedar', 'Clear Cedar', 'cedar'], ['w_fir', 'Douglas Fir', 'fir'], ['w_dark', 'Dark Walnut Stain', 'darkstain'], ['w_teak', 'Teak', 'teak'], ['w_whitewash', 'White Wash', 'whitewash']
].forEach((a) => F(a[0], a[1], 'Real wood grain, clear coat', { t: 'veneer', w: a[2] }));
// slabs
const MB = (base, vein, o) => Object.assign({ base: hex(base), vein: hex(vein), seed: 3, warp: 1.1, w1: 0.035, w2: 0.03, a: 0.8, b: 0.4, c: 0.25, rough: 0.16 }, o);
const SP = (o) => Object.assign({ sc: [26, 60, 130], al: [0.85, 0.8, 0.6], pd: 0.25, pl: 0.25, pm: 0.15, cloud: 1, rough: 0.2 }, o);
F('s_carrara', 'Carrara Marble', 'Soft gray veining on white, polished', { t: 'marble', p: MB('#efeeeb', '#8b9096', { seed: 3, w1: 0.09, w2: 0.06, a: 0.42, b: 0.3, c: 0.9, tone: 0.07, per: 3 }) });
F('s_calacatta', 'Calacatta Gold', 'Bold gray and gold veins, polished', { t: 'marble', p: MB('#f4f2ed', '#5f646a', { seed: 11, vein2: hex('#b28a4c'), w1: 0.03, w2: 0.02, a: 0.95, b: 0.55, c: 0.04, warp: 1.5 }) });
F('s_quartz', 'White Quartz', 'Clean white with a fine fleck', { t: 'speckle', p: SP({ seed: 2, base: hex('#f0efeb'), c1: hex('#dcdad3'), c2: hex('#faf9f6'), c3: hex('#e9e7e1'), sc: [150, 260, 420], al: [0.5, 0.5, 0.4], cloud: 0.5 }), S: 0.8 });
F('s_veined', 'Veined Quartz', 'White with soft warm veins', { t: 'marble', p: MB('#f2f0eb', '#a99c86', { seed: 23, w1: 0.02, w2: 0.016, a: 0.6, b: 0.3, c: 0.03, warp: 0.9, rough: 0.2 }) });
F('s_concrete', 'Concrete Gray', 'Honed, matte gray', { t: 'concrete', p: { seed: 4, base: hex('#a5a39d'), c2: hex('#8b8984'), c3: hex('#b5b3ad'), rough: 0.5 }, S: 1.8, bump: 0.12 });
F('s_granite', 'Salt & Pepper Granite', 'Speckled gray granite, polished', { t: 'speckle', p: SP({ seed: 6, base: hex('#aaa7a1'), c1: hex('#242424'), c2: hex('#e8e5dd'), c3: hex('#8a867f'), pd: 0.3, pl: 0.3 }), S: 0.8 });
F('s_brown', 'Brown Granite', 'Warm brown and gold granite', { t: 'speckle', p: SP({ seed: 8, base: hex('#8a694a'), c1: hex('#2b1f17'), c2: hex('#d4b383'), c3: hex('#6a4d36'), sc: [18, 44, 110], pd: 0.3, pl: 0.22, pm: 0.2, cloud: 1.6 }), S: 0.9 });
F('s_black', 'Black Granite', 'Deep black with a fine sparkle', { t: 'speckle', p: SP({ seed: 9, base: hex('#1b1b1c'), c1: hex('#060606'), c2: hex('#6a6c70'), c3: hex('#28282a'), sc: [60, 140, 300], al: [0.6, 0.5, 0.7], pd: 0.3, pl: 0.1, rough: 0.14 }), S: 0.8 });
F('s_soap', 'Soapstone', 'Charcoal with soft white veins, honed', { t: 'marble', p: MB('#3a3d3e', '#b4b9b7', { seed: 31, w1: 0.02, w2: 0.02, a: 0.55, b: 0.3, c: 0.3, tone: 0.1, rough: 0.42 }) });
F('s_nero', 'Black Marble', 'Black with white veins, polished', { t: 'marble', p: MB('#1a1a1c', '#e2dfd8', { seed: 17, w1: 0.03, w2: 0.02, a: 0.9, b: 0.5, c: 0.1, warp: 1.6, rough: 0.12 }) });
F('s_lime', 'Vein-cut Travertine', 'Honed cream stone with soft bands', { t: 'concrete', p: { seed: 14, base: hex('#d9cdb6'), c2: hex('#cfc2a9'), c3: hex('#e2d8c4'), rough: 0.5 }, S: 1.6, bump: 0.1 });
F('s_terrazzo', 'Terrazzo', 'Cream with stone chips', { t: 'speckle', p: SP({ seed: 19, base: hex('#e7e0d3'), c1: hex('#9a6f5a'), c2: hex('#6f7f7a'), c3: hex('#3f3d3a'), sc: [14, 30, 70], al: [0.95, 0.95, 0.9], pd: 0.16, pl: 0.14, pm: 0.06, cloud: 0.3, rough: 0.28 }), S: 0.7 });
F('s_butcher', 'Butcher Block', 'Oiled hardwood strips', { t: 'butcher', w: 'maple' });
F('s_walnutblock', 'Walnut Block', 'Oiled walnut strips', { t: 'butcher', w: 'walnut' });
// tile bodies
const TB = (id, n, d, o) => F(id, n, d, Object.assign({ t: 'tile' }, o));
TB('t_white', 'White Gloss', 'Glazed ceramic', { base: hex('#f2f1ec'), kind: 'gloss' });
TB('t_cream', 'Cream Handmade', 'Handmade look, wavy glaze', { base: hex('#ebe3d0'), base2: hex('#ddd2ba'), kind: 'zellige' });
TB('t_pearl', 'Pearl Handmade', 'Handmade look, soft white', { base: hex('#f0ede6'), base2: hex('#dedad0'), kind: 'zellige' });
TB('t_sage', 'Sage Handmade', 'Handmade look, green glaze', { base: hex('#9aa98b'), base2: hex('#74866a'), kind: 'zellige' });
TB('t_seaglass', 'Sea Glass', 'Pale blue-green glaze', { base: hex('#b8d1cd'), base2: hex('#9dbdb9'), kind: 'zellige', k: { var: 0.08, cloud: 0.1 } });
TB('t_forest', 'Deep Green', 'Rich green glaze', { base: hex('#2f4a3b'), base2: hex('#203529'), kind: 'zellige' });
TB('t_ink', 'Ink Blue', 'Deep blue glaze', { base: hex('#26395a'), base2: hex('#182640'), kind: 'zellige' });
TB('t_char', 'Charcoal Matte', 'Matte porcelain', { base: hex('#444547'), kind: 'matte' });
TB('t_blackg', 'Black Gloss', 'Glazed ceramic', { base: hex('#1d1d1f'), kind: 'gloss' });
TB('t_marble', 'Carrara Tile', 'Marble tile, honed', { kind: 'stone', marble: MB('#efeeeb', '#8b9096', { seed: 3, w1: 0.09, w2: 0.06, a: 0.42, b: 0.3, c: 0.9, tone: 0.07, per: 3, rough: 0.3 }), k: { wav: 0.03, chip: 0 } });
TB('t_terra', 'Terracotta', 'Fired clay, matte', { base: hex('#b9714b'), base2: hex('#a25c3c'), kind: 'terra' });
TB('t_slate', 'Slate', 'Natural cleft, dark gray', { base: hex('#4b4f52'), base2: hex('#3a3d40'), kind: 'stone' });
TB('t_sand', 'Sand Porcelain', 'Warm beige, matte', { base: hex('#d5c8b2'), base2: hex('#c8b99f'), kind: 'matte' });
TB('t_concrete', 'Concrete Look', 'Gray porcelain, matte', { base: hex('#a3a19b'), base2: hex('#8f8d88'), kind: 'matte', k: { cloud: 0.2 } });
TB('t_travertine', 'Travertine', 'Honed ivory stone', { base: hex('#e0d3bb'), base2: hex('#cfbf9f'), kind: 'stone' });
TB('t_brickpav', 'Clay Paver', 'Red-brown brick paver', { base: hex('#9c5a40'), base2: hex('#7f4631'), kind: 'terra' });
TB('t_graypav', 'Gray Paver', 'Concrete paver', { base: hex('#9b9a95'), base2: hex('#7f7e7a'), kind: 'terra' });
F('slab', 'Match the countertop', 'One slab running up the wall, no grout lines', { t: 'ref' });
const SHAPES = { subway: { n: 'Subway 3 × 6', w: 0.15, h: 0.075 }, long: { n: 'Long 2 × 8', w: 0.2, h: 0.05 }, square: { n: 'Square 4 × 4', w: 0.1, h: 0.1 }, finger: { n: 'Finger mosaic', w: 0.15, h: 0.025 }, hex: { n: 'Hexagon', w: 0.06, h: 0.06, hex: 1 }, large: { n: 'Large 12 × 24', w: 0.6, h: 0.3 }, big: { n: 'Square 24 × 24', w: 0.6, h: 0.6 }, paver: { n: 'Paver 4 × 8', w: 0.2, h: 0.1 }, check: { n: 'Square 12 × 12', w: 0.3, h: 0.3 } };
const LAYOUTS = { brick: 'Offset', stack: 'Stacked', vbrick: 'Vertical offset', vstack: 'Vertical stacked', herring: 'Herringbone' };
const GROUTS = { white: ['White', '#efeee9'], gray: ['Warm gray', '#a9a59c'], sand: ['Sand', '#cdbfa6'], charcoal: ['Charcoal', '#3b3a38'] };
// wood floors
[['f_oak', 'Natural Oak', 'oak'], ['f_whiteoak', 'White Oak', 'whiteoak'], ['f_bleached', 'Bleached Oak', 'bleached'], ['f_walnut', 'Walnut', 'walnut'], ['f_hickory', 'Hand-scraped Hickory', 'hickory'], ['f_gray', 'Driftwood Gray', 'graywash'], ['f_espresso', 'Espresso', 'espresso']
].forEach((a) => F(a[0], a[1], 'Wide-plank wood floor', { t: 'planks', w: a[2] }));
// metals
[['m_chrome', 'Polished Chrome', '#e6e8ea', 0.07], ['m_nickel', 'Brushed Nickel', '#c9c6bf', 0.3], ['m_black', 'Matte Black', '#1c1c1d', 0.5], ['m_brass', 'Brushed Brass', '#c8a15a', 0.27], ['m_bronze', 'Aged Bronze', '#4c3b2c', 0.4], ['m_copper', 'Copper', '#b87349', 0.25], ['m_steel', 'Stainless Steel', '#c4c6c8', 0.3]
].forEach((a) => F(a[0], a[1], 'Metal finish', { t: 'metal', c: a[2], r: a[3] }));
F('a_steel', 'Stainless Steel', 'Brushed stainless', { t: 'metal', c: '#a4a6a8', r: 0.36, brushed: 1 });
F('a_blacksteel', 'Black Stainless', 'Dark brushed steel', { t: 'metal', c: '#3a3b3e', r: 0.32, brushed: 1 });
F('a_white', 'Gloss White', 'White enamel', { t: 'lacq', c: '#f3f3f1', r: 0.2 });
F('a_black', 'Matte Black', 'Black enamel', { t: 'lacq', c: '#1a1a1b', r: 0.45 });
// tubs / porcelain
F('tb_white', 'Gloss White', 'White acrylic or enamel', { t: 'lacq', c: '#f6f5f2', r: 0.12 });
F('tb_black', 'Black Outside', 'Matte black shell, white inside', { t: 'lacq', c: '#1b1b1c', r: 0.4 });
F('tb_stone', 'Stone Gray', 'Matte stone resin', { t: 'lacq', c: '#9d9a93', r: 0.6 });
F('tb_copper', 'Hammered Copper', 'Warm copper shell', { t: 'metal', c: '#b87349', r: 0.32 });
// outdoor
F('o_stamp_gray', 'Stamped Concrete, Gray', 'Ashlar slate pattern with dark release', { t: 'stamped', p: { seed: 3, base: hex('#9c9a94'), c2: hex('#85837d'), c3: hex('#aeaca6'), rough: 0.6, release: hex('#55534f') } });
F('o_stamp_tan', 'Stamped Concrete, Sandstone', 'Ashlar slate pattern, warm tan', { t: 'stamped', p: { seed: 5, base: hex('#c2a885'), c2: hex('#a98e6b'), c3: hex('#d2bb9b'), rough: 0.6, release: hex('#6f5a42') } });
F('o_stamp_terra', 'Stamped Concrete, Clay', 'Ashlar slate pattern, clay red', { t: 'stamped', p: { seed: 7, base: hex('#a8745a'), c2: hex('#8f5f47'), c3: hex('#b98a70'), rough: 0.6, release: hex('#4f372c') } });
F('o_flag_blue', 'Bluestone Flagstone', 'Irregular natural stone', { t: 'flag', p: { seed: 2, c1: hex('#6f7a82'), c2: hex('#8a9196'), c3: hex('#5d666e'), grout: hex('#4a4a48') } });
F('o_flag_buff', 'Fieldstone Flagstone', 'Irregular buff and brown stone', { t: 'flag', p: { seed: 6, c1: hex('#b39a78'), c2: hex('#8f7658'), c3: hex('#c9b595'), grout: hex('#6a6052') } });
F('o_concrete', 'Broom-finish Concrete', 'Plain gray concrete', { t: 'concrete', p: { seed: 12, base: hex('#b3b1ab'), c2: hex('#9f9d97'), c3: hex('#c1bfb9'), rough: 0.85 }, S: 2.4, bump: 1.5 });
F('o_deck_cedar', 'Cedar Decking', 'Cedar deck boards', { t: 'deck', w: 'cedar' });
F('o_deck_gray', 'Gray Composite Decking', 'Low-care deck boards', { t: 'deck', w: 'graywash' });
F('st_ledge_gray', 'Stacked Ledgestone, Gray', 'Dry-stacked gray stone', { t: 'ledger', p: { seed: 3, c1: hex('#6d6a66'), c2: hex('#8f8b85'), c3: hex('#b0aba2') } });
F('st_ledge_buff', 'Stacked Ledgestone, Buff', 'Dry-stacked tan and cream stone', { t: 'ledger', p: { seed: 8, c1: hex('#8a7254'), c2: hex('#b39c7a'), c3: hex('#d3c3a5') } });
F('st_field', 'Tennessee Fieldstone', 'Chunky brown and gray stone, mortared', { t: 'ledger', p: { seed: 13, rows: 7, c1: hex('#6f5d4c'), c2: hex('#948471'), c3: hex('#b3a895'), mortar: hex('#a39c8f'), gap: 0.014, bump: 6 } });
F('st_brick', 'Red Brick', 'Classic red brick', { t: 'brick', p: { seed: 2, c1: hex('#8f4a36'), c2: hex('#a9614a'), mortar: hex('#b9b2a6') } });
F('st_whitebrick', 'Painted White Brick', 'Brick painted soft white', { t: 'brick', p: { seed: 4, c1: hex('#e6e2d9'), c2: hex('#f0ede6'), mortar: hex('#dedad0') } });
F('st_lime', 'Limestone Block', 'Smooth cut cream stone', { t: 'tilefix', base: hex('#d9cfbb'), base2: hex('#cbbfa7'), kind: 'stone', w: 0.6, h: 0.3, grout: '#b5ab97', gw: 0.006 });
F('st_stucco', 'Smooth Stucco, White', 'Troweled white stucco', { t: 'concrete', p: { seed: 21, base: hex('#ebe7de'), c2: hex('#e0dbd0'), c3: hex('#f2efe8'), rough: 0.9 }, S: 1.5, bump: 1.2 });
F('st_stucco_char', 'Smooth Stucco, Charcoal', 'Troweled dark stucco', { t: 'concrete', p: { seed: 22, base: hex('#4a4a4b'), c2: hex('#3d3d3e'), c3: hex('#565657'), rough: 0.9 }, S: 1.5, bump: 1.2 });
[['tg_cedar', 'Cedar Tongue & Groove', 'cedar'], ['tg_fir', 'Fir Tongue & Groove', 'fir'], ['tg_white', 'White Tongue & Groove', 'whitewash'], ['tg_dark', 'Dark Stained Tongue & Groove', 'darkstain'], ['tg_whiteoak', 'Oak Tongue & Groove', 'whiteoak']
].forEach((a) => F(a[0], a[1], 'V-groove boards', { t: 'tg', w: a[2] }));
F('tm_white', 'Painted White', 'Smooth painted timber', { t: 'lacq', c: '#f0eee8', r: 0.6 });
F('tm_black', 'Painted Black', 'Smooth painted timber', { t: 'lacq', c: '#1d1d1e', r: 0.6 });
[['pl_blue', 'Classic Blue', '#2f93c4', '#7fd3ee'], ['pl_teal', 'Tropical Teal', '#1fa3a0', '#84e0d2'], ['pl_lagoon', 'Deep Lagoon', '#14506a', '#3c8fa8'], ['pl_sand', 'Pebble Sand', '#63b7b8', '#c8ead9']
].forEach((a) => F(a[0], a[1], 'Pool interior finish', { t: 'water', c: a[2], c2: a[3] }));
[['fb_linen', 'Linen', '#e3dccd'], ['fb_gray', 'Pebble Gray', '#9d9c98'], ['fb_char', 'Charcoal', '#3f4043'], ['fb_blue', 'Harbor Blue', '#496781'], ['fb_sage', 'Sage', '#8b9a80'], ['fb_terra', 'Terracotta', '#b0664a']
].forEach((a) => F(a[0], a[1], 'Outdoor fabric', { t: 'fabric', c: a[2] }));
[['sd_white', 'White', '#eeebe4'], ['sd_cream', 'Cream', '#e0d6c2'], ['sd_gray', 'Dove Gray', '#a9aaa8'], ['sd_blue', 'Slate Blue', '#5f7385'], ['sd_green', 'Moss Green', '#5c6a55'], ['sd_char', 'Iron Gray', '#434548'], ['sd_tan', 'Sandstone', '#bfa988']
].forEach((a) => F(a[0], a[1], 'Siding colour', { t: 'siding', c: a[2] }));
// fixed helpers (never offered as a choice)
F('x_white', '', '', { t: 'paint', c: '#f3f1ec', r: 0.8, flat: 1 }); F('x_ceil', '', '', { t: 'paint', c: '#f5f3ee', r: 0.95 });
F('x_porcelain', '', '', { t: 'lacq', c: '#f6f5f2', r: 0.1 }); F('x_dark', '', '', { t: 'lacq', c: '#131314', r: 0.6 }); F('x_blackglass', '', '', { t: 'lacq', c: '#050506', r: 0.16, env: 0.35 }); F('x_gap', '', '', { t: 'lacq', c: '#0b0a09', r: 0.9, env: 0 }); F('x_shade', '', '', { t: 'lacq', c: '#e9e2d3', r: 0.85, side: 2 });
F('x_rubber', '', '', { t: 'lacq', c: '#222224', r: 0.85 }); F('x_cream', '', '', { t: 'lacq', c: '#e9e2d3', r: 0.7 }); F('x_terracotta', '', '', { t: 'lacq', c: '#b06b4b', r: 0.8 });
F('x_leaf', '', '', { t: 'lacq', c: '#4d7044', r: 0.55 }); F('x_leaf2', '', '', { t: 'lacq', c: '#7a9a5a', r: 0.6 }); F('x_lemon', '', '', { t: 'lacq', c: '#e7c545', r: 0.45 }); F('x_red', '', '', { t: 'lacq', c: '#9b2f26', r: 0.4 });
F('x_towel', '', '', { t: 'fabric', c: '#f1eee8' }); F('x_towel2', '', '', { t: 'fabric', c: '#b9a58b' }); F('x_book1', '', '', { t: 'lacq', c: '#7b8a8f', r: 0.8 }); F('x_book2', '', '', { t: 'lacq', c: '#c9b79b', r: 0.8 });
F('x_ceramic', '', '', { t: 'lacq', c: '#e9e5dc', r: 0.25 }); F('x_stonedark', '', '', { t: 'lacq', c: '#3b3b3c', r: 0.5 }); F('x_felt', '', '', { t: 'fabric', c: '#1f6a4a' }); F('x_log', '', '', { t: 'lacq', c: '#3d2a1e', r: 0.9 });
F('x_ash', '', '', { t: 'lacq', c: '#0c0b0a', r: 1 }); F('x_soil', '', '', { t: 'lacq', c: '#2a211a', r: 1 }); F('x_grass', '', '', { t: 'grass' }); F('x_shingle', '', '', { t: 'shingle' }); F('x_fence', '', '', { t: 'deckfix', w: 'cedar' });
F('x_rug', '', '', { t: 'rug', p: { c1: hex('#d9d0bf'), c2: hex('#c5b9a3'), c3: hex('#8b7d68'), pat: 1 } }); F('x_rug2', '', '', { t: 'rug', p: { c1: hex('#8f9aa0'), c2: hex('#727d84'), c3: hex('#e6e1d6'), pat: 1 } }); F('x_mat', '', '', { t: 'rug', p: { c1: hex('#efece5'), c2: hex('#e3dfd5'), c3: hex('#fff') } });
F('x_screen', '', '', { t: 'screen' }); F('x_wicker', '', '', { t: 'lacq', c: '#4a3b30', r: 0.7 }); F('x_candle', '', '', { t: 'lacq', c: '#f3ead8', r: 0.5 }); F('x_wax', '', '', { t: 'lacq', c: '#f5f1e6', r: 0.4 });
F('x_chrome', '', '', { t: 'metal', c: '#e6e8ea', r: 0.07 }); F('x_iron', '', '', { t: 'metal', c: '#2a2a2c', r: 0.55 }); F('x_steel', '', '', { t: 'metal', c: '#a4a6a8', r: 0.36, brushed: 1 });

// scanned (CC0) material bodies: [texture, real size in metres, tint, options]
F('w_cherry', 'Cherry', 'Real wood grain, clear coat', { t: 'veneer', w: 'walnut' });
F('s_crema', 'Crema Marble', 'Warm cream marble, polished', { t: 'marble', p: MB('#e9dfcc', '#b59a74', {}) });
F('s_gold', 'Gold Granite', 'Bold gold and brown granite', { t: 'speckle', p: SP({ seed: 5, base: hex('#b59a62'), c1: hex('#3a2c1c'), c2: hex('#e2cf9a'), c3: hex('#8a6f42') }), S: 0.9 });
F('s_blue', 'Blue-black Marble', 'Deep blue-gray with white veins', { t: 'marble', p: MB('#2a3038', '#c9d0d6', {}) });
F('o_pav_herring', 'Herringbone Pavers', 'Clay pavers in a herringbone', { t: 'concrete', p: { seed: 1, base: hex('#7a6a5c'), c2: hex('#6a5a4c'), c3: hex('#8a7a6c'), rough: 0.9 }, S: 2 });
F('o_pav_stone', 'Stone Pavers', 'Large cut stone pavers', { t: 'concrete', p: { seed: 1, base: hex('#6e675d'), c2: hex('#5e574d'), c3: hex('#7e776d'), rough: 0.9 }, S: 2 });
const SCAN = {
  w_whiteoak: ['whiteoak_light', 0.9], w_oak: ['oak_light', 1.05], w_walnut: ['walnut_veneer', 0.9, '#c4a48c'], w_espresso: ['mocha_oak_veneer', 0.9, '#6a5548'], w_gray: ['grey_oak_veneer_01', 0.9],
  w_maple: ['white_maple_veneer', 0.9], w_teak: ['teak_veneer', 0.9, null, { rot: 1 }], w_cherry: ['cherry_veneer', 0.9, '#c98a68', { rot: 1 }], w_dark: ['walnut_veneer', 0.9, '#6b4a38'],
  f_oak: ['wood_floor', 2.4], f_whiteoak: ['wood_floor_light', 2.4, '#f3e6d2'], f_bleached: ['wood_floor_light', 2.4], f_walnut: ['wood_floor', 2.4, '#a8806a'], f_hickory: ['oak_wood_planks', 2.2], f_gray: ['wood_floor_gray', 2.4], f_espresso: ['wood_floor', 2.4, '#6a5346'],
  s_carrara: ['Marble012w', 1.5], s_veined: ['Marble019', 1.4], s_soap: ['Marble016', 1.4, '#9aa0a0', { rm: 2.4 }], s_nero: ['Marble006', 1.4], s_crema: ['Marble014', 1.5], s_blue: ['Marble023', 1.4], s_lime: ['Travertine009', 1.6, null, { rm: 1.6 }],
  s_granite: ['Granite002A', 0.8], s_brown: ['Granite004A', 0.8], s_gold: ['Granite007A', 0.8], s_terrazzo: ['Terrazzo009', 0.9], s_concrete: ['white_plaster_02', 1.6, '#d6d4cf', { nk: 0.25 }],
  st_field: ['stacked_stone_wall', 1.7], st_brick: ['red_brick_03', 1.5], o_deck_cedar: ['wood_floor_deck', 2], x_grass: ['leafy_grass', 3], x_shingle: ['roof_slates_02', 2],
  tg_fir: ['hinoki_planks', 1.6, null, { rot: 1 }], tg_whiteoak: ['hinoki_planks', 1.6, '#e8d8c0', { rot: 1 }], o_pav_herring: ['herringbone_pavement', 2], o_pav_stone: ['stone_pavers', 2.4]
};
const HSCAN = { f_oak: ['herringbone_parquet', 1.6], f_whiteoak: ['herring_light', 1.6, '#f3e6d2'], f_bleached: ['herring_light', 1.6], f_walnut: ['herringbone_parquet', 1.6, '#a8806a'], f_hickory: ['herringbone_parquet', 1.6, '#c9a27a'], f_gray: ['herring_light', 1.6, '#b9b4aa'], f_espresso: ['herringbone_parquet', 1.6, '#6a5346'] };
Object.keys(SCAN).forEach((k) => { if (FIN[k]) FIN[k].scan = SCAN[k]; }); Object.keys(HSCAN).forEach((k) => { FIN[k].hscan = HSCAN[k]; });

const Mat = (function () {
  const cache = new Map(), sw = new Map(); let shared = {};
  function sh(name) { if (!shared[name]) shared[name] = Tex.build(Tex.DEFS[name](), 256); return shared[name]; }
  function split(key) { const a = key.split('~'); return { f: FIN[a[0]], a }; }
  function tileP(f, a, ctx) { const shp = SHAPES[a[1] || f.shape || 'subway'], lay = shp.hex ? 'hex' : (a[2] || 'brick'), g = GROUTS[a[3] || 'white']; return { w: shp.w, h: shp.h, layout: lay.replace(/^v/, ''), vertical: lay[0] === 'v', grout: hex(g[1]), gw: shp.w >= 0.3 ? 0.004 : 0.003, base: f.base, base2: f.base2, kind: f.kind, marble: f.marble, k: f.k, seed: 5 }; }
  function defOf(key) {
    const { f, a } = split(key); if (!f) return null;
    switch (f.t) {
      case 'veneer': return Tex.veneerDef(Tex.WOODS[f.w]);
      case 'planks': return Tex.planksDef(Tex.WOODS[f.w], { herring: a[1] === 'herring', w: a[1] === 'narrow' ? 0.09 : 0.18 });
      case 'deck': case 'deckfix': return Tex.planksDef(Tex.WOODS[f.w], { w: 0.14, joints: 1, gap: 0.004, bev: 0.004, dark: 0.15, bump: 2.4 });
      case 'tg': return Tex.planksDef(Tex.WOODS[f.w], { S: 1.2, w: 0.1, joints: 0, gap: 0.002, bev: 0.008, dark: 0.5, bump: 3 });
      case 'butcher': return Tex.butcherDef(Tex.WOODS[f.w]);
      case 'marble': { const wl = a[1] === 'wall'; return { su: wl ? 3.3 : 2.4, sv: wl ? 3.3 : 2.4, fn(u, v, o) { Tex.marble(u, v, f.p, o, wl ? 5.3 : 0, wl ? 2.1 : 0); } }; }
      case 'speckle': return { su: f.S || 0.8, sv: f.S || 0.8, fn(u, v, o) { Tex.speckle(u, v, f.p, o); } };
      case 'concrete': return { su: f.S, sv: f.S, bump: f.bump || 0.6, fn(u, v, o) { Tex.concrete(u, v, f.p, o); } };
      case 'tile': return Tex.tileDef(tileP(f, a));
      case 'tilefix': return Tex.tileDef({ w: f.w, h: f.h, layout: 'brick', grout: hex(f.grout), gw: f.gw, base: f.base, base2: f.base2, kind: f.kind });
      case 'stamped': return Tex.stampedDef(f.p);
      case 'flag': return Tex.flagDef(f.p);
      case 'ledger': return Tex.ledgerDef(f.p);
      case 'brick': return Tex.brickDef(f.p);
      case 'siding': return Tex.sidingDef({ c: hex(f.c), batten: a[1] === 'batten' });
      case 'grass': return Tex.DEFS.grass(); case 'shingle': return Tex.DEFS.shingle(); case 'rug': return Tex.DEFS.rug(f.p);
    }
    return null;
  }
  const TL = new THREE.TextureLoader(); let pending = 0; const waiters = [];
  function done() { pending--; if (Mat.onload) Mat.onload(); if (pending <= 0) { pending = 0; waiters.splice(0).forEach((w) => w()); } }
  function scanOf(f, a) { return (a[1] === 'herring' && f.hscan) || f.scan; }
  function loadScan(m, sc, a) {
    const o = sc[3] || {}, S = sc[1] * (a[1] === 'wall' ? 1.45 : 1), set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / S, 1 / S); if (o.rot) { t.rotation = Math.PI / 2; } if (a[1] === 'wall') t.offset.set(0.37, 0.21); t.anisotropy = Tex.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; };
    const ld = (suf, cb) => { pending++; TL.load('assets/tex/' + sc[0] + '_' + suf + '.webp', (t) => { cb(t); m.needsUpdate = true; done(); }, undefined, done); };
    ld('c', (t) => { set(t, true); m.map = t; m.color.set(sc[2] || '#ffffff'); }); ld('n', (t) => { set(t); m.normalMap = t; m.normalScale.set(o.nk || 1, o.nk || 1); }); ld('r', (t) => { set(t); m.roughnessMap = t; m.roughness = o.rm || 1; });
  }
  function make(key) {
    const { f, a } = split(key);
    if (!f) { console.warn('no finish', key); return new THREE.MeshStandardMaterial({ color: 0xff00ff }); }
    const S = THREE.MeshStandardMaterial, big = Tex.hi && /planks|marble|ledger|stamped|flag|deck/.test(f.t);
    let m;
    if (f.t === 'paint') { m = new S({ color: f.c, roughness: f.r || 0.86 }); if (!f.flat) { m.normalMap = sh('paintbump').normalMap; m.normalScale.set(0.25, 0.25); } }
    else if (f.t === 'lacq') { m = new S({ color: f.c, roughness: f.r || 0.4 }); if (f.env != null) m.envMapIntensity = f.env; if (f.side) m.side = THREE.DoubleSide; }
    else if (f.t === 'metal') { m = new S({ color: f.c, roughness: f.r, metalness: 1 }); if (f.brushed) { m.normalMap = sh('brushed').normalMap; m.normalScale.set(0.3, 0.3); } }
    else if (f.t === 'fabric') { m = new S({ color: f.c, roughness: 0.95 }); m.normalMap = sh('fabric').normalMap; m.normalScale.set(0.8, 0.8); }
    else if (f.t === 'water') { m = new THREE.MeshPhysicalMaterial({ color: f.c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.82, clearcoat: 1, clearcoatRoughness: 0.05 }); m.normalMap = sh('water').normalMap.clone(); m.normalMap.needsUpdate = true; m.normalScale.set(0.35, 0.35); m.userData.water = true; m.userData.c2 = f.c2; }
    else if (f.t === 'screen') m = new S({ color: 0x1a1c1e, roughness: 0.9, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    else if (scanOf(f, a)) { const sc = scanOf(f, a); m = new S({ color: f.avg || '#b9b0a4', roughness: 0.5 }); loadScan(m, sc, a); }
    else { const def = defOf(key), t = Tex.build(def, big ? 1024 : 512); m = new S({ map: t.map, roughness: 0.6 });
      if (t.normalMap) m.normalMap = t.normalMap; if (t.roughnessMap) { m.roughnessMap = t.roughnessMap; m.roughness = 1; }
      const R = { veneer: 0.5, planks: 0.42, deck: 0.75, deckfix: 0.8, tg: 0.6, butcher: 0.45, marble: f.p && f.p.rough, speckle: f.p && f.p.rough, concrete: f.p && f.p.rough, stamped: 0.62, flag: 0.8, ledger: 0.92, brick: 0.92, siding: 0.75, grass: 1, shingle: 0.95, rug: 1 }[f.t];
      if (!t.roughnessMap && R) m.roughness = R; if (f.t === 'veneer') m.roughness = Tex.WOODS[f.w].rough;
      if (f.t === 'ledger' || f.t === 'brick') m.normalScale.set(1.4, 1.4); }
    m.userData.key = key; m.userData.kind = f.t; return m;
  }
  return {
    get(key) { let m = cache.get(key); if (!m) { m = make(key); cache.set(key, m); } return m; },
    has(key) { return cache.has(key); }, defOf, shared: sh, onload: null, ready() { return new Promise((r) => { if (pending <= 0) r(); else waiters.push(r); }); },
    swatch(key) { // css background for a finish
      if (sw.has(key)) return sw.get(key); const { f } = split(key); let s = '#ccc';
      const sc = f && scanOf(f, key.split('~')); if (sc) { s = 'url(assets/tex/' + sc[0] + '_c.webp) center/260% ' + (sc[2] || '#fff'); sw.set(key, s); return s; }
      if (f) { if (f.t === 'metal') s = 'linear-gradient(135deg,' + f.c + ' 0%,#fff 38%,' + f.c + ' 55%,' + cssc(mixc(hex(f.c), [0, 0, 0], 0.35)) + ' 100%)';
        else if (f.t === 'water') s = 'linear-gradient(160deg,' + f.c2 + ',' + f.c + ')';
        else if (f.c) s = f.c; else { const d = defOf(key); if (d) s = 'url(' + Tex.swatch(d, 80) + ') center/cover'; } }
      sw.set(key, s); return s;
    },
    sweep(keep) { if (cache.size < 70) return; for (const [k, m] of cache) if (!keep.has(k) && FIN[k.split('~')[0]] && !/^(x_|m_|c_|p_|a_)/.test(k)) { ['map', 'normalMap', 'roughnessMap'].forEach((n) => { if (m[n] && n !== 'normalMap' || (n === 'normalMap' && m.map && m[n])) m[n].dispose(); }); m.dispose(); cache.delete(k); } }
  };
})();

/* ---------- pieces and their options ---------- */
const METALS = ['m_black', 'm_brass', 'm_nickel', 'm_chrome', 'm_bronze', 'm_copper'];
const CABS = ['c_white', 'c_cream', 'c_greige', 'c_mushroom', 'c_sage', 'c_forest', 'c_dusty', 'c_midnight', 'c_clay', 'c_char', 'c_black', 'w_whiteoak', 'w_oak', 'w_maple', 'w_walnut', 'w_cherry', 'w_teak', 'w_hickory', 'w_espresso', 'w_gray'];
const TOPS = ['s_quartz', 's_veined', 's_carrara', 's_calacatta', 's_crema', 's_concrete', 's_granite', 's_brown', 's_gold', 's_black', 's_soap', 's_nero', 's_blue', 's_lime', 's_terrazzo', 's_butcher', 's_walnutblock'];
const TILES = ['t_white', 't_pearl', 't_cream', 't_sage', 't_seaglass', 't_forest', 't_ink', 't_char', 't_blackg', 't_marble', 't_terra', 't_sand'];
const PAINTS = ['p_white', 'p_linen', 'p_oat', 'p_greige', 'p_mushroom', 'p_sage', 'p_olive', 'p_forest', 'p_mist', 'p_denim', 'p_ink', 'p_blush', 'p_terra', 'p_storm', 'p_char', 'p_black'];
const APPL = ['a_steel', 'a_blacksteel', 'a_white', 'a_black'];
const O = (id, n, d) => ({ id, n, d });   // a model / option
const fin = (id, n, opts, x) => Object.assign({ id, n, type: 'fin', opts }, x);
const mod = (id, n, opts, x) => Object.assign({ id, n, type: 'model', opts }, x);
const opt = (id, n, opts, x) => Object.assign({ id, n, type: 'opt', opts }, x);
const SHAPE_OPTS = (ids) => ids.map((k) => O(k, SHAPES[k].n, 'Tile size and shape'));
const LAY_OPTS = Object.keys(LAYOUTS).map((k) => O(k, LAYOUTS[k], 'How the tile is laid'));
const GROUT_OPTS = Object.keys(GROUTS).map((k) => O(k, GROUTS[k][0], 'Grout colour'));
const DOORS = [O('shaker', 'Shaker', 'Flat panel with a square frame'), O('slab', 'Flat slab', 'Smooth, modern, no frame'), O('raised', 'Raised panel', 'Traditional raised centre'), O('bead', 'Beadboard', 'Cottage-style grooved panel')];
const PULLS = [O('bar', 'Bar pulls', 'Slim straight bar'), O('knob', 'Round knobs', 'Classic round knob'), O('cup', 'Cup pulls', 'Bin pulls on drawers, knobs on doors'), O('edge', 'Edge pulls', 'Low-profile tab on the door edge'), O('none', 'No hardware', 'Push-to-open, clean fronts')];
const WALL = (extra) => ({ id: 'wall', n: 'Walls & trim', attrs: [fin('color', 'Wall colour', PAINTS), fin('accent', 'Accent wall', ['none'].concat(PAINTS)), opt('trim', 'Windows & trim', [O('white', 'White', 'White window frames and trim'), O('black', 'Black', 'Black window frames'), O('wood', 'Wood', 'Stained wood frames')])].concat(extra || []) });
F('none', 'No accent', 'All walls the same colour', { t: 'ref' });

const PARTS = {
  kitchen: [
    { id: 'cabinets', n: 'Cabinets', attrs: [fin('finish', 'Colour', CABS), mod('door', 'Door style', DOORS), mod('pull', 'Hardware', PULLS), fin('metal', 'Hardware finish', METALS),
      opt('uppers', 'Upper storage', [O('cabinets', 'Wall cabinets', 'Closed cabinets above the counter'), O('glass', 'Glass fronts', 'Glass doors on the wall cabinets'), O('shelves', 'Open shelves', 'Floating wood shelves'), O('mix', 'Mix', 'Cabinets plus an open shelf run')])] },
    { id: 'island', n: 'Island', attrs: [fin('finish', 'Colour', CABS), opt('extra', 'Built in', [O('plain', 'Storage only', 'Doors and drawers'), O('wine', 'Wine cooler', 'Glass-door wine cooler at the end'), O('micro', 'Microwave drawer', 'Pull-out microwave under the counter'), O('both', 'Wine cooler + microwave', 'Both built in')]), opt('seats', 'Seating', [O('stools', 'Counter stools', 'Three stools at the overhang'), O('none', 'No seating', 'Storage on both sides')])] },
    { id: 'counter', n: 'Countertops', attrs: [fin('material', 'Material', TOPS), opt('edge', 'Edge', [O('eased', 'Eased edge', 'Slim, softly squared'), O('thick', 'Thick mitred', 'Chunky built-up edge'), O('waterfall', 'Waterfall island', 'The slab runs down the island ends')])] },
    { id: 'backsplash', n: 'Backsplash', attrs: [fin('tile', 'Tile', TILES.concat(['slab'])), opt('shape', 'Tile size', SHAPE_OPTS(['subway', 'long', 'square', 'finger', 'hex', 'large'])), opt('layout', 'Layout', LAY_OPTS), opt('grout', 'Grout', GROUT_OPTS), opt('height', 'Height', [O('std', 'To the cabinets', 'Tile up to the wall cabinets'), O('full', 'To the ceiling', 'Tile the whole wall')])] },
    { id: 'floor', n: 'Floor', attrs: [fin('material', 'Material', ['f_oak', 'f_whiteoak', 'f_bleached', 'f_walnut', 'f_hickory', 'f_gray', 'f_espresso', 't_slate', 't_terra', 't_concrete', 't_marble', 't_travertine']), opt('pattern', 'Pattern', [O('straight', 'Straight', 'Planks or tiles laid straight'), O('herring', 'Herringbone', 'Classic zig-zag')])] },
    WALL([opt('ceiling', 'Ceiling', [O('flat', 'Smooth white', 'Painted ceiling'), O('beams', 'Wood beams', 'Exposed beams across the room'), O('tg', 'Tongue & groove', 'Wood plank ceiling')])]),
    { id: 'sink', n: 'Sink', attrs: [mod('model', 'Sink', [O('under', 'Undermount single', 'One large steel bowl under the counter'), O('double', 'Undermount double', 'Two steel bowls'), O('apron', 'Farmhouse apron', 'White fireclay apron front'), O('apronsteel', 'Steel apron', 'Stainless apron front')])] },
    { id: 'faucet', n: 'Faucet', attrs: [mod('model', 'Faucet', [O('goose', 'High arc', 'Tall gooseneck with one handle'), O('spring', 'Pro spring', 'Chef-style coil pull-down'), O('bridge', 'Bridge', 'Two handles on a bridge, vintage feel'), O('square', 'Modern square', 'Angular spout')]), fin('finish', 'Finish', METALS)] },
    { id: 'range', n: 'Range & oven', attrs: [mod('model', 'Cooking', [O('classic', 'Freestanding range', 'Five burners, one oven'), O('pro', 'Pro range', 'Wide pro-style range, six burners'), O('cooktop', 'Cooktop + wall oven', 'Smooth cooktop with a built-in oven and microwave')]), fin('finish', 'Appliance finish', APPL, { key: 'appl' })] },
    { id: 'hood', n: 'Range hood', attrs: [mod('model', 'Hood', [O('chimney', 'Steel chimney', 'Stainless canopy with a flue'), O('shroud', 'Wood shroud', 'Tapered hood wrapped to match the cabinets'), O('plaster', 'Plaster hood', 'Smooth curved plaster'), O('box', 'Wood box hood', 'A clean box clad to match the cabinets'), O('insert', 'Hidden', 'Tucked inside the wall cabinets')])] },
    { id: 'fridge', n: 'Refrigerator', attrs: [mod('model', 'Refrigerator', [O('french', 'French door', 'Two doors over a freezer drawer'), O('builtin', 'Built-in panelled', 'Hidden behind cabinet panels'), O('column', 'Columns', 'Tall fridge and freezer side by side')]), fin('finish', 'Appliance finish', APPL, { key: 'appl' })] },
    { id: 'lights', n: 'Lighting', attrs: [mod('model', 'Fixture', [O('globe', 'Glass globe', 'Clear glass globe pendants'), O('dome', 'Metal dome', 'Wide metal shade'), O('lantern', 'Lantern', 'Open cage lantern'), O('linear', 'Linear bar', 'One long bar light'), O('cone', 'Woven cone', 'Natural woven shade')]), fin('finish', 'Finish', METALS)] }
  ],
  bath: [
    { id: 'vanity', n: 'Vanity', attrs: [mod('model', 'Vanity', [O('floating', 'Floating', 'Wall-hung with drawers'), O('furniture', 'Furniture style', 'On legs, like a dresser'), O('classic', 'Classic cabinet', 'Doors and a toe kick'), O('console', 'Open console', 'Metal legs with an open shelf')]), fin('finish', 'Colour', CABS), mod('door', 'Door style', DOORS), mod('pull', 'Hardware', PULLS), fin('metal', 'Hardware finish', METALS)] },
    { id: 'top', n: 'Vanity top & sink', attrs: [fin('material', 'Material', TOPS), mod('sink', 'Sink', [O('under', 'Undermount', 'Oval bowl under the top'), O('vessel', 'Vessel bowl', 'Bowl sitting on the top'), O('trough', 'Integrated trough', 'One long basin cut into the top')])] },
    { id: 'mirror', n: 'Mirror', attrs: [mod('model', 'Shape', [O('round', 'Round', 'Round mirror'), O('arch', 'Arched', 'Arched top'), O('rect', 'Rectangle', 'Framed rectangle'), O('pill', 'Pill', 'Tall rounded'), O('wide', 'Full width', 'One mirror across the vanity')]), fin('frame', 'Frame', METALS.concat(['w_oak', 'w_walnut']))] },
    { id: 'walltile', n: 'Wall tile', attrs: [fin('tile', 'Tile', TILES), opt('shape', 'Tile size', SHAPE_OPTS(['subway', 'long', 'square', 'finger', 'hex', 'large'])), opt('layout', 'Layout', LAY_OPTS), opt('grout', 'Grout', GROUT_OPTS), opt('extent', 'Where', [O('wet', 'Shower & tub walls', 'Tile only where it gets wet'), O('back', 'Whole back wall', 'Tile behind the vanity too'), O('wains', 'Plus half-height', 'Half-height tile around the room')])] },
    { id: 'floor', n: 'Floor', attrs: [fin('tile', 'Tile', ['t_marble', 't_slate', 't_terra', 't_concrete', 't_sand', 't_white', 't_char', 't_travertine']), opt('shape', 'Tile size', SHAPE_OPTS(['hex', 'check', 'large', 'big', 'paver'])), opt('layout', 'Layout', [O('brick', 'Offset', ''), O('stack', 'Stacked', ''), O('herring', 'Herringbone', '')]), opt('grout', 'Grout', GROUT_OPTS)] },
    WALL(),
    { id: 'tub', n: 'Bathtub', attrs: [mod('model', 'Tub', [O('oval', 'Freestanding oval', 'Smooth oval soaking tub'), O('slipper', 'Clawfoot slipper', 'Raised back on metal feet'), O('rect', 'Freestanding modern', 'Straight-sided rectangle'), O('alcove', 'Built-in', 'Tub in a tiled surround')]), fin('finish', 'Finish', ['tb_white', 'tb_black', 'tb_stone', 'tb_copper'])] },
    { id: 'shower', n: 'Shower', attrs: [opt('glass', 'Glass', [O('clear', 'Clear', 'Clear tempered glass'), O('frosted', 'Frosted', 'Soft privacy glass'), O('reeded', 'Reeded', 'Fluted, ribbed glass')]), opt('frame', 'Enclosure', [O('frameless', 'Frameless', 'Just glass, clips and a handle'), O('grid', 'Black grid', 'Steel-look grid frame'), O('framed', 'Slim frame', 'Thin metal frame in your fixture finish')]), mod('head', 'Shower head', [O('rain', 'Rain head', 'Large ceiling rain head plus hand shower'), O('wall', 'Wall arm', 'Classic head on a wall arm'), O('slide', 'Slide bar', 'Hand shower on an adjustable bar')])] },
    { id: 'faucet', n: 'Faucets & fixtures', attrs: [mod('model', 'Faucet', [O('single', 'Single lever', 'One handle, curved spout'), O('wide', 'Widespread', 'Two cross handles and a spout'), O('wall', 'Wall mounted', 'Spout and handles from the wall'), O('tall', 'Tall modern', 'Tall straight spout')]), fin('finish', 'Finish', ['m_chrome', 'm_nickel', 'm_black', 'm_brass', 'm_bronze'])] },
    { id: 'toilet', n: 'Toilet', attrs: [mod('model', 'Toilet', [O('onepiece', 'One-piece', 'Smooth skirted sides, easy to clean'), O('classic', 'Two-piece', 'Traditional tank and bowl'), O('wallhung', 'Wall-hung', 'Floats off the floor, tank in the wall')])] },
    { id: 'lights', n: 'Lighting', attrs: [mod('model', 'Fixture', [O('globe', 'Globe sconces', 'Opal glass globes beside the mirror'), O('tube', 'Tube sconces', 'Slim vertical light tubes'), O('bar', 'Vanity bar', 'One bar light above the mirror'), O('pendant', 'Pendants', 'Small pendants hung beside the mirror')]), fin('finish', 'Finish', METALS)] }
  ],
  outdoor: [
    { id: 'patio', n: 'Patio floor', attrs: [fin('material', 'Material', ['o_stamp_gray', 'o_stamp_tan', 'o_stamp_terra', 'o_flag_blue', 'o_flag_buff', 't_travertine~big~stack~sand', 't_brickpav~paver~herring~sand', 't_graypav~paver~herring~gray', 'o_concrete', 'o_deck_cedar', 'o_deck_gray'])] },
    { id: 'timber', n: 'Posts & beams', attrs: [fin('finish', 'Wood', ['w_cedar', 'w_fir', 'w_dark', 'w_gray', 'tm_white', 'tm_black']), opt('joint', 'Joinery', [O('plates', 'Black steel plates', 'Bolted black plates at every joint'), O('pegs', 'Wood pegs', 'Traditional pegged joints')]), opt('post', 'Post base', [O('stone', 'Stone base', 'Posts on stone piers'), O('plain', 'Straight to the slab', 'Simple post bases')])] },
    { id: 'ceiling', n: 'Ceiling', attrs: [fin('finish', 'Boards', ['tg_cedar', 'tg_fir', 'tg_whiteoak', 'tg_white', 'tg_dark'])] },
    { id: 'fireplace', n: 'Fireplace', attrs: [mod('model', 'Fireplace', [O('tall', 'Tall stone', 'Full-height stone with a chimney'), O('classic', 'Hearth & wood boxes', 'Arched firebox, raised hearth, wood storage'), O('linear', 'Modern linear', 'Long gas flame in a clean surround'), O('pit', 'Fire pit', 'Round stone fire pit with seating')]), fin('stone', 'Stone', ['st_ledge_gray', 'st_ledge_buff', 'st_field', 'st_brick', 'st_whitebrick', 'st_lime', 'st_stucco', 'st_stucco_char']), opt('tv', 'TV', [O('none', 'No TV', ''), O('m', 'Medium TV', 'About 55 inches'), O('l', 'Large TV', 'About 75 inches')])] },
    { id: 'grill', n: 'Grill & cooking', attrs: [mod('model', 'Main cooker', [O('gas', 'Built-in gas grill', 'Stainless hood, four burners'), O('kamado', 'Kamado', 'Ceramic egg-style charcoal cooker'), O('charcoal', 'Charcoal grill', 'Built-in charcoal with a crank tray'), O('smoker', 'Smoker', 'Offset barrel smoker'), O('flattop', 'Flat-top griddle', 'Steel griddle for smash burgers'), O('pizza', 'Pizza oven', 'Wood-fired dome oven')]), opt('side', 'Side burner', [O('yes', 'Double side burner', 'Two-burner cooktop beside the grill'), O('no', 'None', '')])] },
    { id: 'okitchen', n: 'Outdoor kitchen', attrs: [fin('base', 'Base', ['st_ledge_gray', 'st_ledge_buff', 'st_field', 'st_brick', 'st_whitebrick', 'st_stucco', 'st_stucco_char', 'w_cedar', 'c_char']), fin('counter', 'Countertop', ['s_concrete', 's_granite', 's_brown', 's_black', 's_soap', 's_lime', 's_quartz']),
      mod('fridge', 'Refrigeration', [O('door', 'Fridge', 'Under-counter steel door'), O('glass', 'Glass-door fridge', 'See-through drinks fridge'), O('drawers', 'Fridge drawers', 'Two cold drawers'), O('tap', 'Beer tap', 'Keg cooler with a tap tower')])] },
    { id: 'pool', n: 'Pool', attrs: [mod('model', 'Pool', [O('rect', 'Rectangle', 'Clean rectangle with a sun shelf'), O('spa', 'With raised spa', 'Rectangle with a spill-over spa'), O('plunge', 'Plunge pool', 'Small and deep')]), fin('finish', 'Water colour', ['pl_blue', 'pl_teal', 'pl_lagoon', 'pl_sand']), fin('coping', 'Coping', ['t_travertine~big~stack~sand', 'o_flag_blue', 'o_concrete', 's_lime'])] },
    { id: 'furniture', n: 'Furniture', attrs: [mod('model', 'Set', [O('lounge', 'Lounge set', 'Sofa, two chairs and a low table'), O('dining', 'Dining set', 'Table for six'), O('both', 'Lounge + dining', 'Both, if there is room')]), fin('fabric', 'Cushions', ['fb_linen', 'fb_gray', 'fb_char', 'fb_blue', 'fb_sage', 'fb_terra']), fin('frame', 'Frames', ['w_teak', 'x_wicker', 'm_black', 'tm_white'])] },
    { id: 'house', n: 'House & doors', attrs: [fin('siding', 'Siding colour', ['sd_white', 'sd_cream', 'sd_gray', 'sd_blue', 'sd_green', 'sd_char', 'sd_tan']), opt('type', 'Siding', [O('lap', 'Lap siding', 'Horizontal boards'), O('batten', 'Board & batten', 'Vertical boards'), O('brick', 'Brick', 'Red brick')]), mod('door', 'Patio door', [O('french', 'French doors', 'A pair of glass doors'), O('slider', 'Wide slider', 'Big sliding glass wall'), O('single', 'Single door', 'One glass door with a window')]), fin('doorc', 'Door colour', ['c_black', 'c_white', 'w_walnut', 'c_forest', 'c_midnight', 'c_clay'])] },
    { id: 'lights', n: 'Lighting', attrs: [opt('model', 'Lights', [O('string', 'String lights', 'Warm bulbs strung overhead'), O('sconce', 'Lanterns', 'Lanterns on the posts and wall'), O('fan', 'Fan & can lights', 'Ceiling fan with recessed lights')])] },
    { id: 'mancave', n: 'Bar & games', attrs: [opt('game', 'Game', [O('pool', 'Pool table', ''), O('darts', 'Dart board', ''), O('poker', 'Poker table', '')]), fin('bar', 'Bar front', ['w_cedar', 'w_dark', 'st_ledge_gray', 'st_brick', 'c_char'])] }
  ]
};
const SPACES = { kitchen: { n: 'Kitchen', d: 'Cabinets, counters, tile, appliances' }, bath: { n: 'Bathroom', d: 'Vanity, tile, tub, shower, fixtures' }, outdoor: { n: 'Outdoor living', d: 'Patio, fireplace, kitchen, pool' } };
const LAYOUT_OPTS = {
  kitchen: [{ id: 'shape', n: 'Shape', opts: [O('straight', 'One wall', ''), O('L', 'L-shape', ''), O('U', 'U-shape', ''), O('galley', 'Galley', '')] }, { id: 'island', n: 'Island', opts: [O('on', 'Island', ''), O('off', 'No island', '')] }],
  bath: [{ id: 'shape', n: 'Bathing', opts: [O('both', 'Tub + shower', ''), O('shower', 'Walk-in shower', ''), O('tub', 'Tub', '')] }, { id: 'sinks', n: 'Sinks', opts: [O('one', 'One sink', ''), O('two', 'Two sinks', '')] }],
  outdoor: [{ id: 'shape', n: 'Cover', opts: [O('pavilion', 'Covered porch', ''), O('timber', 'Timber frame', ''), O('pergola', 'Pergola', ''), O('screen', 'Screen porch', ''), O('open', 'Open patio', '')] }, { id: 'pool', n: 'Pool', opts: [O('on', 'Pool', ''), O('off', 'No pool', '')] }, { id: 'cave', n: 'Bar & games', opts: [O('off', 'No bar', ''), O('on', 'Bar & games', '')] }]
};
const SIZES = { S: 'Cozy', M: 'Comfortable', L: 'Spacious' };
const DIMS = { kitchen: { S: [3.7, 3.3], M: [4.5, 3.9], L: [5.6, 4.5] }, bath: { S: [2.9, 2.5], M: [3.5, 2.9], L: [4.3, 3.3] }, outdoor: { S: [5.6, 4.2], M: [7, 5], L: [8.6, 5.8] } };

/* defaults, then the eight styles as changes on top */
const BASE = {
  kitchen: { layout: { shape: 'L', island: 'on', size: 'M' }, cabinets: { finish: 'c_white', door: 'shaker', pull: 'bar', metal: 'm_black', uppers: 'cabinets' }, island: { finish: 'c_white', extra: 'plain', seats: 'stools' }, counter: { material: 's_quartz', edge: 'eased' }, backsplash: { tile: 't_white', shape: 'subway', layout: 'brick', grout: 'white', height: 'std' }, floor: { material: 'f_oak', pattern: 'straight' }, wall: { color: 'p_white', accent: 'none', trim: 'white', ceiling: 'flat' }, sink: { model: 'under' }, faucet: { model: 'goose', finish: 'm_black' }, range: { model: 'classic' }, appl: 'a_steel', hood: { model: 'chimney' }, fridge: { model: 'french' }, lights: { model: 'globe', finish: 'm_black' } },
  bath: { layout: { shape: 'both', sinks: 'one', size: 'M' }, vanity: { model: 'floating', finish: 'w_whiteoak', door: 'slab', pull: 'bar', metal: 'm_black' }, top: { material: 's_quartz', sink: 'under' }, mirror: { model: 'round', frame: 'm_black' }, walltile: { tile: 't_white', shape: 'subway', layout: 'brick', grout: 'white', extent: 'back' }, floor: { tile: 't_marble', shape: 'hex', layout: 'brick', grout: 'gray' }, wall: { color: 'p_white', accent: 'none', trim: 'white' }, tub: { model: 'oval', finish: 'tb_white' }, shower: { glass: 'clear', frame: 'frameless', head: 'rain' }, faucet: { model: 'single', finish: 'm_black' }, toilet: { model: 'onepiece' }, lights: { model: 'globe', finish: 'm_black' } },
  outdoor: { layout: { shape: 'pavilion', pool: 'on', cave: 'off', size: 'M' }, patio: { material: 'o_stamp_gray' }, timber: { finish: 'w_cedar', joint: 'plates', post: 'stone' }, ceiling: { finish: 'tg_cedar' }, fireplace: { model: 'tall', stone: 'st_ledge_gray', tv: 'm' }, grill: { model: 'gas', side: 'yes' }, okitchen: { base: 'st_ledge_gray', counter: 's_concrete', fridge: 'door' }, pool: { model: 'rect', finish: 'pl_blue', coping: 't_travertine~big~stack~sand' }, furniture: { model: 'lounge', fabric: 'fb_linen', frame: 'w_teak' }, house: { siding: 'sd_white', type: 'lap', door: 'french', doorc: 'c_black' }, lights: { model: 'fan' }, mancave: { game: 'pool', bar: 'w_cedar' } }
};
const STYLES = [
  { id: 'farmhouse', n: 'Modern Farmhouse', d: 'White shaker, subway tile, warm oak, black accents',
    kitchen: { sink: { model: 'apron' }, hood: { model: 'shroud' }, lights: { model: 'dome', finish: 'm_black' }, island: { finish: 'w_oak' }, wall: { ceiling: 'beams' } },
    bath: { vanity: { model: 'classic', finish: 'c_white', door: 'shaker', pull: 'cup' }, tub: { model: 'slipper' }, mirror: { model: 'rect', frame: 'w_oak' }, floor: { tile: 't_slate', shape: 'hex' }, lights: { model: 'bar' }, wall: { color: 'p_linen' }, faucet: { model: 'wide' } },
    outdoor: { fireplace: { model: 'classic', stone: 'st_whitebrick' }, okitchen: { base: 'st_whitebrick', counter: 's_soap' }, house: { type: 'batten' }, timber: { finish: 'w_cedar' } } },
  { id: 'rustic', n: 'Rustic Lodge', d: 'Knotty wood, stacked stone, hand-scraped floors, bronze',
    kitchen: { layout: { shape: 'U' }, cabinets: { finish: 'w_hickory', door: 'raised', pull: 'cup', metal: 'm_bronze' }, island: { finish: 'w_espresso' }, counter: { material: 's_brown', edge: 'thick' }, backsplash: { tile: 't_sand', shape: 'square', layout: 'stack', grout: 'sand' }, floor: { material: 'f_hickory' }, wall: { color: 'p_oat', ceiling: 'beams', trim: 'wood' }, faucet: { model: 'bridge', finish: 'm_bronze' }, hood: { model: 'shroud' }, lights: { model: 'lantern', finish: 'm_bronze' }, appl: 'a_blacksteel', sink: { model: 'apronsteel' } },
    bath: { vanity: { model: 'furniture', finish: 'w_hickory', door: 'raised', pull: 'knob', metal: 'm_bronze' }, top: { material: 's_brown', sink: 'vessel' }, mirror: { model: 'rect', frame: 'w_walnut' }, walltile: { tile: 't_sand', shape: 'large', layout: 'brick', grout: 'sand' }, floor: { tile: 't_slate', shape: 'large' }, wall: { color: 'p_oat', trim: 'wood' }, tub: { model: 'slipper', finish: 'tb_copper' }, faucet: { model: 'wide', finish: 'm_bronze' }, lights: { model: 'pendant', finish: 'm_bronze' }, toilet: { model: 'classic' } },
    outdoor: { layout: { shape: 'timber' }, patio: { material: 'o_flag_buff' }, timber: { finish: 'w_fir', joint: 'pegs' }, ceiling: { finish: 'tg_fir' }, fireplace: { model: 'tall', stone: 'st_field' }, okitchen: { base: 'st_field', counter: 's_brown' }, grill: { model: 'smoker' }, furniture: { fabric: 'fb_terra', frame: 'x_wicker' }, house: { siding: 'sd_tan' }, lights: { model: 'sconce' } } },
  { id: 'earthy', n: 'Earthy Organic', d: 'Sage and clay tones, handmade tile, plaster, brass',
    kitchen: { cabinets: { finish: 'c_sage', door: 'shaker', pull: 'knob', metal: 'm_brass', uppers: 'shelves' }, island: { finish: 'w_whiteoak' }, counter: { material: 's_lime' }, backsplash: { tile: 't_cream', shape: 'square', layout: 'stack', grout: 'sand', height: 'full' }, floor: { material: 't_terra', pattern: 'herring' }, wall: { color: 'p_linen' }, faucet: { model: 'bridge', finish: 'm_brass' }, hood: { model: 'plaster' }, lights: { model: 'cone', finish: 'm_brass' } },
    bath: { vanity: { model: 'console', finish: 'w_oak', metal: 'm_brass' }, top: { material: 's_lime', sink: 'vessel' }, mirror: { model: 'arch', frame: 'm_brass' }, walltile: { tile: 't_sage', shape: 'square', layout: 'stack', grout: 'sand' }, floor: { tile: 't_terra', shape: 'paver', layout: 'herring', grout: 'sand' }, wall: { color: 'p_linen' }, faucet: { model: 'wall', finish: 'm_brass' }, lights: { model: 'globe', finish: 'm_brass' }, tub: { finish: 'tb_stone' }, shower: { glass: 'reeded' } },
    outdoor: { layout: { shape: 'pergola' }, patio: { material: 't_travertine~big~stack~sand' }, fireplace: { model: 'linear', stone: 'st_stucco' }, okitchen: { base: 'st_stucco', counter: 's_lime' }, grill: { model: 'pizza' }, furniture: { fabric: 'fb_sage' }, house: { siding: 'sd_cream' }, pool: { finish: 'pl_sand' }, lights: { model: 'string' } } },
  { id: 'marble', n: 'White Marble Classic', d: 'Marble, polished nickel, bright and timeless',
    kitchen: { cabinets: { door: 'raised', pull: 'knob', metal: 'm_nickel', uppers: 'glass' }, island: { finish: 'c_greige' }, counter: { material: 's_calacatta', edge: 'thick' }, backsplash: { tile: 'slab' }, floor: { material: 'f_whiteoak', pattern: 'herring' }, wall: { color: 'p_white' }, faucet: { model: 'bridge', finish: 'm_nickel' }, range: { model: 'pro' }, lights: { model: 'lantern', finish: 'm_nickel' }, fridge: { model: 'builtin' } },
    bath: { vanity: { model: 'furniture', finish: 'c_white', door: 'raised', pull: 'knob', metal: 'm_nickel' }, top: { material: 's_carrara' }, mirror: { model: 'pill', frame: 'm_nickel' }, walltile: { tile: 't_marble', shape: 'large', layout: 'stack', grout: 'white' }, floor: { tile: 't_marble', shape: 'check', layout: 'herring', grout: 'white' }, faucet: { model: 'wide', finish: 'm_nickel' }, lights: { model: 'tube', finish: 'm_nickel' }, shower: { frame: 'framed' } },
    outdoor: { patio: { material: 't_travertine~big~stack~sand' }, timber: { finish: 'tm_white', post: 'plain' }, ceiling: { finish: 'tg_white' }, fireplace: { model: 'classic', stone: 'st_lime' }, okitchen: { base: 'st_lime', counter: 's_quartz' }, furniture: { fabric: 'fb_blue', frame: 'tm_white' } } },
  { id: 'coastal', n: 'Coastal Light', d: 'Pale blues, sea-glass tile, bleached oak, nickel',
    kitchen: { layout: { shape: 'straight' }, cabinets: { finish: 'c_dusty', pull: 'cup', metal: 'm_nickel' }, island: { finish: 'c_white' }, counter: { material: 's_veined' }, backsplash: { tile: 't_seaglass', shape: 'long', layout: 'vstack' }, floor: { material: 'f_bleached' }, wall: { color: 'p_white', ceiling: 'tg' }, faucet: { model: 'goose', finish: 'm_nickel' }, lights: { model: 'cone', finish: 'm_nickel' }, appl: 'a_white', hood: { model: 'insert' } },
    bath: { vanity: { model: 'classic', finish: 'c_dusty', door: 'bead', pull: 'knob', metal: 'm_nickel' }, top: { material: 's_veined' }, mirror: { model: 'rect', frame: 'w_oak' }, walltile: { tile: 't_seaglass', shape: 'long', layout: 'vstack' }, floor: { tile: 't_sand', shape: 'large', grout: 'sand' }, wall: { color: 'p_mist' }, faucet: { finish: 'm_nickel' }, lights: { model: 'globe', finish: 'm_nickel' } },
    outdoor: { layout: { shape: 'screen' }, patio: { material: 'o_deck_gray' }, timber: { finish: 'tm_white', post: 'plain' }, ceiling: { finish: 'tg_white' }, fireplace: { model: 'linear', stone: 'st_stucco' }, okitchen: { base: 'st_stucco', counter: 's_quartz' }, furniture: { fabric: 'fb_blue', frame: 'tm_white' }, house: { siding: 'sd_blue' }, pool: { finish: 'pl_teal' } } },
  { id: 'modern', n: 'Modern Minimal', d: 'Flat fronts, concrete tones, black steel, no clutter',
    kitchen: { layout: { shape: 'galley', island: 'off' }, cabinets: { finish: 'c_char', door: 'slab', pull: 'none', uppers: 'cabinets' }, island: { finish: 'w_walnut' }, counter: { material: 's_concrete', edge: 'waterfall' }, backsplash: { tile: 't_blackg', shape: 'finger', layout: 'vstack', grout: 'charcoal' }, floor: { material: 't_concrete' }, wall: { color: 'p_white', trim: 'black' }, faucet: { model: 'square', finish: 'm_black' }, range: { model: 'cooktop' }, hood: { model: 'insert' }, fridge: { model: 'column' }, lights: { model: 'linear', finish: 'm_black' }, appl: 'a_blacksteel' },
    bath: { vanity: { model: 'floating', finish: 'w_walnut', door: 'slab', pull: 'none' }, top: { material: 's_concrete', sink: 'trough' }, mirror: { model: 'wide', frame: 'm_black' }, walltile: { tile: 't_concrete', shape: 'large', layout: 'stack', grout: 'gray' }, floor: { tile: 't_char', shape: 'big', layout: 'stack', grout: 'charcoal' }, wall: { trim: 'black' }, tub: { model: 'rect' }, shower: { frame: 'grid' }, faucet: { model: 'tall' }, toilet: { model: 'wallhung' }, lights: { model: 'tube' } },
    outdoor: { layout: { shape: 'pergola' }, patio: { material: 'o_concrete' }, timber: { finish: 'tm_black', post: 'plain' }, fireplace: { model: 'linear', stone: 'st_stucco_char', tv: 'l' }, okitchen: { base: 'st_stucco_char', counter: 's_concrete', fridge: 'glass' }, grill: { model: 'flattop' }, furniture: { fabric: 'fb_gray', frame: 'm_black' }, house: { siding: 'sd_char', type: 'batten' }, pool: { model: 'plunge', finish: 'pl_lagoon' } } },
  { id: 'moody', n: 'Midnight & Brass', d: 'Deep green and black, soapstone, walnut, warm brass',
    kitchen: { cabinets: { finish: 'c_forest', pull: 'bar', metal: 'm_brass', uppers: 'mix' }, island: { finish: 'c_black' }, counter: { material: 's_soap' }, backsplash: { tile: 't_forest', shape: 'square', layout: 'stack', grout: 'charcoal' }, floor: { material: 'f_walnut', pattern: 'herring' }, wall: { color: 'p_greige' }, faucet: { model: 'spring', finish: 'm_brass' }, range: { model: 'pro' }, lights: { model: 'dome', finish: 'm_brass' }, appl: 'a_black', hood: { model: 'chimney' } },
    bath: { vanity: { model: 'floating', finish: 'w_walnut', door: 'slab', pull: 'edge', metal: 'm_brass' }, top: { material: 's_nero', sink: 'vessel' }, mirror: { model: 'round', frame: 'm_brass' }, walltile: { tile: 't_blackg', shape: 'finger', layout: 'vstack', grout: 'charcoal', extent: 'back' }, floor: { tile: 't_slate', shape: 'big', layout: 'stack', grout: 'charcoal' }, wall: { color: 'p_char', trim: 'black' }, tub: { model: 'oval', finish: 'tb_black' }, shower: { glass: 'clear', frame: 'frameless', head: 'rain' }, faucet: { model: 'wall', finish: 'm_brass' }, lights: { model: 'globe', finish: 'm_brass' }, toilet: { model: 'wallhung' } },
    outdoor: { layout: { shape: 'timber', cave: 'on' }, patio: { material: 'o_flag_blue' }, timber: { finish: 'w_dark' }, ceiling: { finish: 'tg_dark' }, fireplace: { model: 'tall', stone: 'st_brick', tv: 'l' }, okitchen: { base: 'st_brick', counter: 's_black', fridge: 'tap' }, grill: { model: 'kamado' }, furniture: { fabric: 'fb_char' }, house: { siding: 'sd_green' }, lights: { model: 'string' } } },
  { id: 'scandi', n: 'Warm Oak', d: 'Natural oak, soft whites, simple shapes, easy living',
    kitchen: { cabinets: { finish: 'w_oak', door: 'slab', pull: 'edge', metal: 'm_black', uppers: 'mix' }, island: { finish: 'w_oak' }, counter: { material: 's_calacatta', edge: 'waterfall' }, backsplash: { tile: 'slab' }, floor: { material: 'f_whiteoak' }, hood: { model: 'box' }, lights: { model: 'cone', finish: 'm_black' }, faucet: { model: 'square', finish: 'm_black' }, range: { model: 'cooktop' }, fridge: { model: 'builtin' } },
    bath: { vanity: { model: 'floating', finish: 'w_whiteoak', door: 'slab', pull: 'edge' }, top: { material: 's_quartz', sink: 'trough' }, mirror: { model: 'pill', frame: 'w_oak' }, walltile: { tile: 't_pearl', shape: 'finger', layout: 'vstack' }, floor: { tile: 't_sand', shape: 'big', layout: 'stack', grout: 'sand' }, faucet: { model: 'tall', finish: 'm_brass' }, lights: { model: 'tube', finish: 'm_brass' }, toilet: { model: 'wallhung' } },
    outdoor: { patio: { material: 'o_deck_cedar' }, timber: { finish: 'w_cedar', post: 'plain' }, ceiling: { finish: 'tg_whiteoak' }, fireplace: { model: 'pit', stone: 'st_ledge_buff' }, okitchen: { base: 'w_cedar', counter: 's_lime', fridge: 'drawers' }, furniture: { fabric: 'fb_linen', model: 'both' } } }
];
const Cat = {
  styleSel(space, styleId) { const st = STYLES.find((s) => s.id === styleId) || STYLES[0], out = JSON.parse(JSON.stringify(BASE[space])), o = st[space] || {}; for (const k in o) { if (typeof o[k] === 'object') Object.assign(out[k], o[k]); else out[k] = o[k]; } return out; },
  part(space, id) { return PARTS[space].find((p) => p.id === id); },
  get(sel, part, attr) { const a = Cat.part(sel._space, part).attrs.find((x) => x.id === attr); return a && a.key ? sel[a.key] : sel[part][attr]; },
  val(sel, space, part, a) { return a.key ? sel[a.key] : sel[part][a.id]; },
  set(sel, part, a, v) { if (a.key) sel[a.key] = v; else sel[part][a.id] = v; },
  optName(a, v) { if (a.type === 'fin') { const f = FIN[v.split('~')[0]]; return f ? f.n : v; } const o = a.opts.find((x) => x.id === v); return o ? o.n : v; },
  optDesc(a, v) { if (a.type === 'fin') { const f = FIN[v.split('~')[0]]; return f ? f.d : ''; } const o = a.opts.find((x) => x.id === v); return o ? o.d : ''; },
  // material key for a slot ("@name") from the selection
  slot(space, s, name) {
    const tile = (p) => p.tile === 'slab' ? s.counter.material + '~wall' : p.tile + '~' + p.shape + '~' + p.layout + '~' + p.grout;
    if (space === 'kitchen') switch (name) {
      case 'cabinets': return s.cabinets.finish; case 'island': return s.island.finish; case 'counter': return s.counter.material; case 'backsplash': return tile(s.backsplash);
      case 'floor': return FIN[s.floor.material].t === 'tile' ? s.floor.material + '~' + (s.floor.pattern === 'herring' ? 'paver~herring' : 'big~stack') + '~gray' : s.floor.material + '~' + s.floor.pattern;
      case 'wall': return s.wall.color; case 'accent': return s.wall.accent === 'none' ? s.wall.color : s.wall.accent; case 'hardware': return s.cabinets.metal; case 'faucet': return s.faucet.finish; case 'appl': return s.appl; case 'lights': return s.lights.finish;
    }
    if (space === 'bath') switch (name) {
      case 'vanity': return s.vanity.finish; case 'top': return s.top.material; case 'walltile': return s.walltile.tile + '~' + s.walltile.shape + '~' + s.walltile.layout + '~' + s.walltile.grout; case 'floor': return s.floor.tile + '~' + s.floor.shape + '~' + s.floor.layout + '~' + s.floor.grout;
      case 'wall': return s.wall.color; case 'accent': return s.wall.accent === 'none' ? s.wall.color : s.wall.accent; case 'hardware': return s.vanity.metal; case 'faucet': return s.faucet.finish; case 'tub': return s.tub.finish; case 'mirror': return s.mirror.frame; case 'lights': return s.lights.finish;
    }
    if (space === 'outdoor') switch (name) {
      case 'patio': return s.patio.material; case 'timber': return s.timber.finish; case 'ceiling': return s.ceiling.finish; case 'stone': return s.fireplace.stone; case 'obase': return s.okitchen.base; case 'ocounter': return s.okitchen.counter; case 'pool': return s.pool.finish; case 'coping': return s.pool.coping;
      case 'fabric': return s.furniture.fabric; case 'frame': return s.furniture.frame; case 'siding': return s.house.type === 'brick' ? 'st_brick' : s.house.siding + '~' + s.house.type; case 'doorc': return s.house.doorc; case 'bar': return s.mancave.bar;
    }
    if (name === 'trim') return { white: 'x_white', black: 'x_dark', wood: 'w_oak' }[s.wall ? s.wall.trim : 'white'];
    return 'x_white';
  }
};

// ---- kit.js
/* Geometry kit: bevelled boxes with real-size UVs, and a builder that merges everything
   that shares a piece + material into one mesh (few draw calls, easy cross-fades). */
const Kit = (function () {
  const M4 = THREE.Matrix4, V3 = THREE.Vector3, EU = THREE.Euler, Q = THREE.Quaternion;
  function cbox(w, h, d, r, o) {
    const half = [w / 2, h / 2, d / 2]; r = Math.max(0, Math.min(r || 0, half[0] * 0.49, half[1] * 0.49, half[2] * 0.49));
    const pos = [], nor = [], uv = [], idx = [], rot = o && o.rot, uo = (o && o.uo) || 0, vo = (o && o.vo) || 0;
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (let s = -1; s <= 1; s += 2) for (let sb = -1; sb <= 1; sb += 2) for (let sc = -1; sc <= 1; sc += 2) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * half[a]; p[b] = sb * (half[b] - r); p[c] = sc * (half[c] - r); n[a] = s; pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
      let u = a === 0 ? p[2] : p[0], v = a === 1 ? p[2] : p[1]; if (rot) { const t = u; u = v; v = t; } uv.push(u + uo, v + vo); } }
    const vid = (a, s, sg) => ((a * 2 + (s > 0 ? 1 : 0)) * 4 + (sg[(a + 1) % 3] > 0 ? 2 : 0) + (sg[(a + 2) % 3] > 0 ? 1 : 0));
    function tri(i, j, k) {
      const ax = pos[j * 3] - pos[i * 3], ay = pos[j * 3 + 1] - pos[i * 3 + 1], az = pos[j * 3 + 2] - pos[i * 3 + 2], bx = pos[k * 3] - pos[i * 3], by = pos[k * 3 + 1] - pos[i * 3 + 1], bz = pos[k * 3 + 2] - pos[i * 3 + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, sx = nor[i * 3] + nor[j * 3] + nor[k * 3], sy = nor[i * 3 + 1] + nor[j * 3 + 1] + nor[k * 3 + 1], sz = nor[i * 3 + 2] + nor[j * 3 + 2] + nor[k * 3 + 2];
      if (nx * sx + ny * sy + nz * sz >= 0) idx.push(i, j, k); else idx.push(i, k, j);
    }
    for (let f = 0; f < 6; f++) { const b = f * 4; tri(b, b + 1, b + 3); tri(b, b + 3, b + 2); }
    if (r > 0) {
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { const c = 3 - a - b; for (let sa = -1; sa <= 1; sa += 2) for (let sb = -1; sb <= 1; sb += 2) {
        const sg = [0, 0, 0]; sg[a] = sa; sg[b] = sb; sg[c] = -1; const a0 = vid(a, sa, sg), b0 = vid(b, sb, sg); sg[c] = 1; const a1 = vid(a, sa, sg), b1 = vid(b, sb, sg); tri(a0, a1, b1); tri(a0, b1, b0); } }
      for (let sx = -1; sx <= 1; sx += 2) for (let sy = -1; sy <= 1; sy += 2) for (let sz = -1; sz <= 1; sz += 2) { const sg = [sx, sy, sz]; tri(vid(0, sx, sg), vid(1, sy, sg), vid(2, sz, sg)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  function suv(g, su, sv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }
  const cyl = (rt, rb, h, seg, open) => suv(new THREE.CylinderGeometry(rt, rb, h, seg || 20, 1, !!open), 6.283 * Math.max(rt, rb), h);
  const sph = (r, ws, hs) => suv(new THREE.SphereGeometry(r, ws || 18, hs || 12), 6.283 * r, 3.14 * r);
  function lathe(pts, seg) { let len = 0, rm = 0; const v = pts.map((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); rm = Math.max(rm, p[0]); return new THREE.Vector2(p[0], p[1]); }); return suv(new THREE.LatheGeometry(v, seg || 28), 6.283 * rm, len); }
  function tube(pts, r, seg, rs, closed) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2])), !!closed, 'catmullrom', 0.5); return new THREE.TubeGeometry(c, seg || 24, r, rs || 10, !!closed); }
  const torus = (R, r, arc, seg) => new THREE.TorusGeometry(R, r, 10, seg || 24, arc || 6.2832);
  function plane(w, h) { return suv(new THREE.PlaneGeometry(w, h), w, h); }
  function extrude(pts, depth, holes) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); if (holes) holes.forEach((h) => s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 }); g.translate(0, 0, -depth / 2); return g; }
  function merge(list) {
    let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let vo = 0, io = 0;
    for (const g of list) { const n = g.attributes.position.count; P.set(g.attributes.position.array, vo * 3); if (g.attributes.normal) N.set(g.attributes.normal.array, vo * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, vo * 2);
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) I[io + i] = a[i] + vo; io += a.length; } else { for (let i = 0; i < n; i++) I[io + i] = vo + i; io += n; } vo += n; g.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
  }
  let aoT = null;
  function aoTex() {
    if (aoT) return aoT; const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
    aoT = { blob: mk((x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      lin: mk((x) => { const g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      glow: mk((x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,225,180,1)'); g.addColorStop(0.25, 'rgba(255,200,140,.5)'); g.addColorStop(1, 'rgba(255,180,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
      wash: mk((x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,214,160,1)'); g.addColorStop(0.5, 'rgba(255,205,150,.35)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) };
    return aoT;
  }
  const special = {};
  function sp(name) {
    if (special[name]) return special[name]; const S = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial, B = THREE.MeshBasicMaterial; let m; const hi = Tex.hi;
    switch (name) {
      case '#bulb': m = new S({ color: 0xfff1dc, emissive: 0xffd6a0, emissiveIntensity: 1, roughness: 0.4 }); break;
      case '#opal': m = new S({ color: 0xfbf7ee, emissive: 0xffe2bd, emissiveIntensity: 0.5, roughness: 0.25 }); break;
      case '#glass': m = new P({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.14, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }); if (hi) { m.transmission = 1; m.opacity = 1; m.transparent = false; m.thickness = 0.01; m.ior = 1.5; } break;
      case '#frost': m = new P({ color: 0xf4f8f8, roughness: 0.55, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }); m.normalMap = Mat.shared('frost').normalMap; m.normalScale.set(0.3, 0.3); if (hi) { m.transmission = 0.92; m.opacity = 1; m.transparent = false; m.thickness = 0.05; m.roughness = 0.62; } break;
      case '#reeded': m = new P({ color: 0xf2f8f7, roughness: 0.12, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8 }); m.normalMap = Mat.shared('reeded').normalMap; m.normalScale.set(1.2, 1.2); if (hi) { m.transmission = 0.96; m.opacity = 1; m.transparent = false; m.thickness = 0.06; m.roughness = 0.18; } break;
      case '#glassedge': m = new S({ color: 0x8fc7b5, roughness: 0.15, transparent: true, opacity: 0.75 }); break;
      case '#winglass': m = new S({ color: 0xdfeef2, roughness: 0.02, transparent: true, opacity: 0.1, envMapIntensity: 1.2, depthWrite: false }); break;
      case '#bottle': m = new S({ color: 0x2f4a36, roughness: 0.08, transparent: true, opacity: 0.8 }); break;
      case '#clearbowl': m = new S({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.22, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }); break;
      case '#mirror': m = new S({ color: 0xdfe6e8, roughness: 0.02, metalness: 1, envMapIntensity: 1.3 }); break;
      case '#tv': m = new S({ color: 0x050506, roughness: 0.06, metalness: 0.2, envMapIntensity: 1.2 }); break;
      case '#sky': m = new B({ color: 0xffffff, toneMapped: false, fog: false }); break;
      case '#ao': m = new B({ color: 0x000000, map: aoTex().blob, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }); break;
      case '#aolin': m = new B({ color: 0x000000, map: aoTex().lin, transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, side: THREE.DoubleSide }); break;
      case '#wash': m = new B({ color: 0xffffff, map: aoTex().wash, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }); break;
      default: m = new S({ color: 0xff00ff });
    }
    m.userData.special = name; special[name] = m; return m;
  }
  class Builder {
    constructor() { this.b = new Map(); this.st = [new M4()]; this.objs = []; this.blocks = []; this.views = []; this.lights = []; this.mirrors = []; this.glows = []; this.fx = []; }
    get m() { return this.st[this.st.length - 1]; }
    push(x, y, z, ry) { const m = new M4().makeRotationY(ry || 0); m.setPosition(x || 0, y || 0, z || 0); this.st.push(this.m.clone().multiply(m)); return this; }
    pop() { this.st.pop(); return this; }
    add(part, mat, g, x, y, z, rx, ry, rz, sx, sy, sz) {
      const m = new M4().compose(new V3(x || 0, y || 0, z || 0), new Q().setFromEuler(new EU(rx || 0, ry || 0, rz || 0)), new V3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
      g.applyMatrix4(this.m.clone().multiply(m)); const k = part + '|' + mat; let a = this.b.get(k); if (!a) this.b.set(k, a = []); a.push(g); return this;
    }
    box(part, mat, w, h, d, x, y, z, r, o) { return this.add(part, mat, cbox(w, h, d, r == null ? 0.003 : r, o), x, y, z, o && o.rx || 0, o && o.ry || 0, o && o.rz || 0); }
    bx(part, mat, x0, x1, y0, y1, z0, z1, r, o) { return this.box(part, mat, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r, o); }
    cyl(part, mat, r, h, x, y, z, o) { o = o || {}; return this.add(part, mat, cyl(o.rt == null ? r : o.rt, r, h, o.seg, o.open), x, y, z, o.rx, o.ry, o.rz, o.sx, 1, o.sz); }
    sph(part, mat, r, x, y, z, sx, sy, sz) { return this.add(part, mat, sph(r), x, y, z, 0, 0, 0, sx, sy, sz); }
    lathe(part, mat, pts, x, y, z, o) { o = o || {}; return this.add(part, mat, lathe(pts, o.seg), x, y, z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz); }
    tube(part, mat, pts, r, x, y, z, o) { o = o || {}; return this.add(part, mat, tube(pts, r, o.seg, o.rs, o.closed), x, y, z, 0, o.ry || 0, 0); }
    ao(x, y, z, w, d) { return this.add('_', '#ao', new THREE.PlaneGeometry(w, d), x, y + 0.004, z, -Math.PI / 2); }
    aolin(x, y, z, w, h, ry, flip) { return this.add('_', '#aolin', new THREE.PlaneGeometry(w, h), x, y, z, 0, ry || 0, flip ? Math.PI : 0); }
    wash(x, y, z, w, h, ry) { return this.add('_', '#wash', new THREE.PlaneGeometry(w, h), x, y, z, 0, ry || 0, 0); }
    block(x0, x1, z0, z1) { const a = new V3(x0, 0, z0).applyMatrix4(this.m), b = new V3(x1, 0, z1).applyMatrix4(this.m); this.blocks.push([Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)]); return this; }
    wp(x, y, z) { return new V3(x, y, z).applyMatrix4(this.m); }
    view(id, n, pos, tgt) { this.views.push({ id, n, pos: this.wp(pos[0], pos[1], pos[2]), tgt: this.wp(tgt[0], tgt[1], tgt[2]) }); return this; }
    light(x, y, z, o) { this.lights.push(Object.assign({ pos: this.wp(x, y, z), color: 0xffc78a, power: 1, dist: 5 }, o)); return this; }
    glow(x, y, z, s, k) { this.glows.push({ pos: this.wp(x, y, z), s, k: k || 1 }); return this; }
    mirror(shape, w, h, x, y, z, ry) { const q = new Q().setFromRotationMatrix(this.m).multiply(new Q().setFromEuler(new EU(0, ry || 0, 0))); this.mirrors.push({ shape, w, h, pos: this.wp(x, y, z), quat: q }); return this; }
    obj(o, part) { o.applyMatrix4(this.m); if (part) o.userData.part = part; this.objs.push(o); return this; }
    finish(group, resolve) {
      const meshes = [];
      for (const [k, list] of this.b) {
        const i = k.indexOf('|'), part = k.slice(0, i), mat = k.slice(i + 1), m = resolve(mat), mesh = new THREE.Mesh(merge(list), m);
        mesh.userData.part = part === '_' ? null : part; mesh.userData.mat = mat;
        const tr = m.transparent || mat === '#glass' || mat === '#frost' || mat === '#reeded';
        mesh.castShadow = !tr && mat !== '#sky' && mat !== '#bulb' && mat !== '#opal'; mesh.receiveShadow = !tr && mat !== '#sky';
        if (mat === '#ao' || mat === '#aolin') mesh.renderOrder = 2; if (mat === '#wash') mesh.renderOrder = 3; if (mat === '#glass' || mat === '#frost' || mat === '#reeded' || mat === '#winglass') mesh.renderOrder = 5;
        group.add(mesh); meshes.push(mesh);
      }
      for (const o of this.objs) group.add(o);
      return meshes;
    }
  }
  return { Builder, cbox, cyl, sph, lathe, tube, torus, plane, extrude, suv, merge, sp, aoTex };
})();

// ---- models.js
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

// ---- props.js
/* Staging pieces: small CC0 scanned models (see assets/CREDITS.md). Each falls back to a simple built shape if its file is missing. */
const Props = (function () {
  const IDS = ['wooden_bowl_02', 'food_apple_01', 'lemon', 'wooden_cutting_board', 'ceramic_vase_03', 'potted_plant_04', 'potted_plant_02', 'croissant'], lib = {};
  function load() {
    const L = new GCV.GLTFLoader(); return Promise.all(IDS.map((id) => new Promise((res) => { L.load('assets/models/' + id + '/' + id + '.gltf', (g) => { const root = g.scene; root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } }); lib[id] = { root, box }; res(); }, undefined, () => res()); })));
  }
  const has = (id) => !!lib[id];
  function inst(id) { return lib[id].root.clone(true); }
  Kit.Builder.prototype.prop = function (id, x, y, z, o) { o = o || {}; const b = lib[id].box, s = o.s || 1, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - b.min.y * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(s, s, s)); (this.props = this.props || []).push({ id, m: this.m.clone().multiply(m) }); return this; };
  const wrap = (name, fn) => { const old = Mo[name]; Mo[name] = function () { if (fn.apply(null, arguments) === false) old.apply(null, arguments); }; };
  wrap('bowl', (B, x, y, z, fruit) => { if (!fruit || !has('wooden_bowl_02')) return false; const bb = lib.wooden_bowl_02.box, s = 0.3 / Math.max(0.05, bb.max.x - bb.min.x); B.prop('wooden_bowl_02', x, y, z, { s }); const f = fruit === 'x_lemon' ? 'lemon' : 'food_apple_01'; if (fruit && has(f)) { const r = rng(4); for (let i = 0; i < 4; i++) B.prop(f, x + (r() - 0.5) * 0.12, y + 0.02 + (i > 2 ? 0.045 : 0), z + (r() - 0.5) * 0.12, { ry: r() * 6, rx: (r() - 0.5) * 1.2 }); } });
  
  wrap('vase', (B, x, y, z, s) => { if ((s || 1) < 0.9 || !has('ceramic_vase_03')) return false; const bb = lib.ceramic_vase_03.box; B.prop('ceramic_vase_03', x, y, z, { s: 0.3 / Math.max(0.05, bb.max.y - bb.min.y) }); });
  wrap('plant', (B, x, y, z, s, kind, seed) => { const id = kind === 2 ? 'potted_plant_02' : 'potted_plant_04'; if (kind === 3 || !has(id)) return false; B.prop(id, x, y, z, { ry: (seed || 0) * 1.3, s: kind === 2 ? 0.8 : 1 }); });
  wrap('boards', (B, x, y, z) => { if (!has('wooden_cutting_board')) return false; B.prop('wooden_cutting_board', x + 0.05, y, z + 0.22, { ry: 0.25 }); if (has('croissant')) B.prop('croissant', x + 0.03, y + 0.022, z + 0.22, { ry: 1.1 }); });
  return { load, has, inst, lib };
})();

// ---- kitchen.js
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

// ---- bath.js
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

// ---- outdoor.js
const Outdoor = { build() {} };

// ---- engine.js
/* The live view: renderer, light, camera (orbit + walk), picking, cross-fades, quality levels. */
const Engine = (function () {
  const V3 = THREE.Vector3, BUILD = { kitchen: (B, S) => Kitchen.build(B, S), bath: (B, S) => Bath.build(B, S), outdoor: (B, S) => Outdoor.build(B, S) };
  let renderer, scene, camera, composer, gtao, bloom, canvas, Q = 'mid', post = false, ok = false;
  let group = null, B = null, meshes = [], space = null, sel = null, fades = [], overlays = [], mirrors = [], glows = [], plights = [], rects = [];
  let sun, down, hemi, env = {}, eve = 0, dirty = true, W = 2, H = 2, tween = null, last = 0, frames = 0, slow = 0, pr = 1, alive = true, veilEl = null, visible = true;
  const cam = { pos: new V3(0, 1.6, 6), tgt: new V3(0, 1.1, 0), mode: 'orbit' }, keys = {}, ray = new THREE.Raycaster(), listeners = {};
  const emit = (n, a) => (listeners[n] || []).forEach((f) => f(a));
  function detect() {
    let p = null; try { p = new URLSearchParams(location.search).get('q'); } catch (e) { /* */ }
    const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'), r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const sw = /swiftshader|llvmpipe|software/i.test(r), mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820), mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    if (p) return p; if (sw) return 'low'; if (mobile) return (mem >= 6 || cores >= 6) ? 'mid' : 'low'; return (cores >= 8 && mem >= 8) ? 'high' : 'mid';
  }
  function loadHDR(name) { return new Promise((res) => { new GCV.HDRLoader().load('assets/hdr/' + name + '.hdr', (t) => { t.mapping = THREE.EquirectangularReflectionMapping; res(t); }, undefined, () => res(null)); }); }
  function sunAzimuth(t) {
    try { const d = t.image.data, w = t.image.width, h = t.image.height, f = d instanceof Float32Array ? (i) => d[i] : (i) => THREE.DataUtils.fromHalfFloat(d[i]); let best = -1, bx = 0; for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, l = f(i) + f(i + 1) + f(i + 2); if (l > best) { best = l; bx = x; } } return (bx / w) * Math.PI * 2; } catch (e) { return 0; }
  }
  async function init(cv) {
    canvas = cv; Q = detect(); if (!Q) return false;
    post = Q === 'high'; Tex.hi = Q === 'high'; Tex.aniso = Q === 'low' ? 2 : 8;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !post, powerPreference: 'high-performance', preserveDrawingBuffer: false, alpha: false }); } catch (e) { return false; }
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    scene = new THREE.Scene(); scene.background = new THREE.Color(0xdfe5ea); camera = new THREE.PerspectiveCamera(42, 1, 0.08, 120);
    hemi = new THREE.HemisphereLight(0xffffff, 0xb89a78, 0.25); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0dc, 3); sun.castShadow = true; const sm = Q === 'high' ? 4096 : Q === 'mid' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5; sun.shadow.blurSamples = 16; scene.add(sun, sun.target);
    down = new THREE.DirectionalLight(0xffd9ae, 0); down.castShadow = true; down.shadow.mapSize.set(sm / 2, sm / 2); down.shadow.bias = -0.0005; down.shadow.normalBias = 0.03; down.shadow.radius = 14; down.shadow.blurSamples = 20; scene.add(down, down.target);
    if (Q !== 'low') GCV.RectAreaLightUniformsLib.init();
    if (post) { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new GCV.EffectComposer(renderer, rt); composer.addPass(new GCV.RenderPass(scene, camera));
      gtao = new GCV.GTAOPass(scene, camera, 4, 4); gtao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 1, scale: 1.5, samples: 24, screenSpaceRadius: false }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); gtao.blendIntensity = 1;
      const ro = gtao._renderOverride.bind(gtao); gtao._renderOverride = function () { const hid = []; scene.traverse((o) => { if ((o.isMesh || o.isSprite) && o.visible && (o.userData.noAO || o.isSprite || (o.material && (o.material.transparent || o.material.userData.special === '#glass' || o.material.userData.special === '#frost' || o.material.userData.special === '#reeded')))) { o.visible = false; hid.push(o); } }); ro.apply(null, arguments); hid.forEach((o) => { o.visible = true; }); };
      if (/ao=1/.test(location.search)) gtao.output = 5; composer.addPass(gtao); bloom = new GCV.UnrealBloomPass(new THREE.Vector2(4, 4), 0.12, 0.5, 0.92); composer.addPass(bloom); composer.addPass(new GCV.OutputPass()); }
    const pm = new THREE.PMREMGenerator(renderer), [a, b, c, d] = await Promise.all([loadHDR('lythwood_room'), loadHDR('residential_garden'), loadHDR('kloofendal_48d_partly_cloudy_puresky'), loadHDR('qwantani_dusk_2_puresky'), Props.load()]);
    const P = (t) => t ? pm.fromEquirectangular(t).texture : null;
    env = { room: P(a), garden: b, sky: c, skyE: P(c), dusk: d, duskE: P(d), skyAz: c ? sunAzimuth(c) : 0, gardenAz: b ? sunAzimuth(b) : 0 }; if (a) a.dispose(); pm.dispose();
    Mat.onload = () => { dirty = true; if (renderer) renderer.shadowMap.needsUpdate = true; };
    bind(); ok = true; resize(); requestAnimationFrame(loop); return true;
  }
  function resize() {
    if (!renderer) return; const r = canvas.parentElement.getBoundingClientRect(); W = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height));
    const dpr = window.devicePixelRatio || 1; pr = Q === 'high' ? Math.min(dpr, 2) : Q === 'mid' ? Math.min(dpr, 1.6) : Math.min(dpr, 1.1); if (slow > 1) pr = Math.max(0.75, pr * 0.75);
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false); if (composer) { composer.setPixelRatio(pr); composer.setSize(W, H); }
    camera.aspect = W / H; camera.fov = cam.mode === 'walk' ? 68 : (W < H ? 58 : 37); camera.updateProjectionMatrix(); dirty = true;
  }
  function resolve(name) { if (name[0] === '@') return Mat.get(Cat.slot(space, sel, name.slice(1))); if (name[0] === '#') return Kit.sp(name); return Mat.get(name); }
  function clear() {
    if (!group) return; fades.forEach((f) => f.kill()); fades = []; overlays.forEach((o) => o.kill()); overlays = [];
    meshes.forEach((o) => { if (o.geometry) o.geometry.dispose(); });
    mirrors.forEach((m) => { if (m.getRenderTarget) m.getRenderTarget().dispose(); }); scene.remove(group); plights.forEach((l) => scene.remove(l)); rects.forEach((l) => scene.remove(l)); group = null; meshes = []; mirrors = []; glows = []; plights = []; rects = [];
  }
  function mirrorGeo(m) {
    if (m.shape === 'round') return new THREE.CircleGeometry(m.w / 2, 64); const s = new THREE.Shape(), w = m.w / 2, h = m.h / 2;
    if (m.shape === 'arch') { s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h - w); s.absarc(0, h - w, w, 0, Math.PI, false); s.lineTo(-w, -h); }
    else if (m.shape === 'pill') { s.moveTo(-w, -h + w); s.absarc(0, -h + w, w, Math.PI, 0, false); s.lineTo(w, h - w); s.absarc(0, h - w, w, 0, Math.PI, false); s.lineTo(-w, -h + w); }
    else { const r = 0.012; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); }
    return new THREE.ShapeGeometry(s, 32);
  }
  function build(sp, s) {
    clear(); space = sp; sel = s; B = new Kit.Builder(); BUILD[sp](B, s); group = new THREE.Group(); meshes = B.finish(group, resolve);
    for (const p of (B.props || [])) { const o = Props.inst(p.id); o.applyMatrix4(p.m); group.add(o); }
    for (const m of B.mirrors) { const g = mirrorGeo(m); let o; if (Q === 'low') o = new THREE.Mesh(g, Kit.sp('#mirror')); else { const res = Q === 'high' ? 1024 : 512; o = new GCV.Reflector(g, { textureWidth: res, textureHeight: res, clipBias: 0.003, color: 0xc9cdcd, multisample: 4 }); o.userData.noAO = true; } o.position.copy(m.pos); o.quaternion.copy(m.quat); o.userData.part = 'mirror'; group.add(o); meshes.push(o); mirrors.push(o); }
    for (const g of B.glows) { const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: Kit.aoTex().glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); sp2.position.copy(g.pos); sp2.scale.setScalar(g.s); sp2.userData.k = g.k; group.add(sp2); glows.push(sp2); }
    const ls = B.lights.slice().sort((a, b) => b.power - a.power).slice(0, Q === 'low' ? 3 : 7); for (const l of ls) { const p = new THREE.PointLight(l.color, 0, l.dist, 2); p.position.copy(l.pos); p.userData.power = l.power; scene.add(p); plights.push(p); }
    if (Q !== 'low') for (const w of (B.wins || [])) { const r = new THREE.RectAreaLight(0xeaf2ff, 5, w.w, w.h); r.position.copy(w.pos); r.lookAt(w.dir); scene.add(r); rects.push(r); }
    for (const m of meshes) if (m.userData.mat === '#ao' || m.userData.mat === '#aolin') m.visible = true;
    if (B.size) for (const m of meshes) if (m.geometry && !m.isReflector) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); if (m.geometry.boundingBox.min.y > B.size[2] - 0.012) m.castShadow = false; }
    scene.add(group); group.updateMatrixWorld(true); rig(); dirty = true;
  }
  function rig() {
    if (!B) return; const t = eve, out = space === 'outdoor', sz = B.size || [6, 6, 3], k = (a, b) => a + (b - a) * t;
    const from = B.sun ? B.sun.from : new V3(-6, 9, 5), to = B.sun ? B.sun.to : new V3(0, 0, 0);
    sun.position.copy(from); sun.target.position.copy(to); const r = Math.max(sz[0], sz[1]) * (out ? 1.25 : 0.85), sc = sun.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.5; sc.far = from.distanceTo(to) + r * 2.2; sc.updateProjectionMatrix();
    sun.intensity = (out ? 3.6 : 4.2) * Math.pow(1 - t, 1.6); sun.color.set(t > 0.3 ? 0xffc890 : 0xfff0dc); sun.castShadow = t < 0.7;
    if (out) { down.position.set(to.x * 0.2 + 0.4, sz[2] + 6, to.z * 0.2 + 0.6); down.target.position.set(0, 0, 0); } else { down.position.set(0.03, sz[2] - 0.02, 0.05); down.target.position.set(0, 0, 0); } const dc = down.shadow.camera; dc.left = -r; dc.right = r; dc.top = r; dc.bottom = -r; dc.near = out ? 0.5 : 0.01; dc.far = sz[2] + 9; dc.updateProjectionMatrix(); down.intensity = out ? 0.5 * t : k(0.22, 0.3); down.color.set(t > 0.4 ? 0xffd9ae : 0xfff6ea); down.castShadow = Q !== 'low' ? !out || t > 0.5 : t > 0.5;
    hemi.intensity = k(out ? 0.35 : 0.32, 0.05); hemi.color.set(t > 0.5 ? 0x6f7fa0 : 0xffffff);
    const dayBg = out ? env.sky : env.garden, night = t > 0.5; scene.background = (night ? env.dusk : dayBg) || new THREE.Color(night ? 0x1c2430 : 0xdfe5ea); scene.backgroundIntensity = night ? k(1.3, 0.35) : out ? k(1.1, 0.5) : k(2.4, 0.6); scene.backgroundBlurriness = out ? 0 : 0.035;
    scene.environment = out ? (night ? env.duskE : env.skyE) : env.room; scene.environmentIntensity = out ? (night ? 0.55 : 0.8) : k(0.5, 0.2);
    const az = Math.atan2(from.x - to.x, from.z - to.z), rot = out ? az - env.skyAz + Math.PI / 2 : az - env.gardenAz + Math.PI / 2; scene.backgroundRotation.set(0, night ? 1 : rot, 0); scene.environmentRotation.set(0, out ? (night ? 1 : rot) : 0.6, 0);
    rects.forEach((l) => { l.intensity = k(out ? 0 : 3.2, 0.5); l.color.set(night ? 0x6f86b8 : 0xeaf2ff); });
    plights.forEach((l) => { l.intensity = l.userData.power * 1.6 * t; });
    Kit.sp('#bulb').emissiveIntensity = k(0.35, 2.4); Kit.sp('#opal').emissiveIntensity = k(0.12, 1.3); Kit.sp('#wash').opacity = t * 0.22; glows.forEach((g) => { g.material.opacity = t * 0.16 * g.userData.k; });
    renderer.toneMappingExposure = k(out ? 0.95 : 0.8, 0.86); if (bloom) bloom.strength = k(0.08, 0.16);
    (B.fxEve || []).forEach((f) => f(t)); renderer.shadowMap.needsUpdate = true; dirty = true;
  }
  function homePose() {
    const v = B.views.find((x) => x.id === 'room'), sz = B.size, portrait = W < H; const pos = v.pos.clone(), tgt = v.tgt.clone();
    if (space !== 'outdoor') { const hf = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), need = (sz[0] * (portrait ? 0.34 : 0.56)) / Math.tan(hf / 2); pos.set(portrait ? 0 : sz[0] * 0.27, portrait ? 1.5 : 1.37, sz[1] / 2 + Math.min(7.5, Math.max(1.6, need - sz[1] * 0.42))); tgt.set(portrait ? 0 : -sz[0] * 0.1, portrait ? 0.95 : 1.12, -sz[1] / 2 + 0.6); }
    else if (portrait) pos.sub(tgt).multiplyScalar(1.25).add(tgt);
    return { pos, tgt };
  }
  function setPose(p, t) { cam.pos.copy(p); cam.tgt.copy(t); dirty = true; }
  function glide(p, t, ms, done) { if (REDUCED || !ms) { setPose(p, t); if (done) done(); return; } tween = { p0: cam.pos.clone(), t0: cam.tgt.clone(), p1: p.clone(), t1: t.clone(), s: performance.now(), ms, done }; dirty = true; }
  function goView(id) { const v = id === 'room' ? homePose() : B.views.find((x) => x.id === id); if (!v) return; if (cam.mode === 'walk') { const p = free(v.pos.clone()); p.y = 1.6; glide(p, v.tgt, 1100); } else glide(v.pos, v.tgt, 1100); }
  function partBox(part) { const b = new THREE.Box3(); let any = false; for (const m of meshes) if (m.userData.part === part) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); any = true; } return any ? b : null; }
  function focus(part) {
    const b = partBox(part); if (!b || cam.mode === 'walk') return; const c = b.getCenter(new V3()), s = b.getSize(new V3()), big = Math.max(s.x, s.y, s.z), h = homePose();
    if (big > Math.max(B.size[0], B.size[1]) * 0.8) { glide(h.pos, h.tgt, 800); return; }
    const dir = h.pos.clone().sub(h.tgt).normalize(), dist = Math.min(h.pos.distanceTo(h.tgt), Math.max(2.4, big * 2.1 + 1.4)), side = new V3(c.x * 0.35, 0.25, 0); c.y = Math.max(0.7, Math.min(c.y, 1.7));
    const p = c.clone().add(dir.multiplyScalar(dist)).add(side); p.y = Math.max(1.2, p.y); glide(p, c, 900);
  }
  function free(p) {
    const bd = B.bounds || [-50, 50, -50, 50]; p.x = clamp(p.x, bd[0], bd[1]); p.z = clamp(p.z, bd[2], bd[3]); const m = 0.28;
    for (const k of B.blocks) if (p.x > k[0] - m && p.x < k[1] + m && p.z > k[2] - m && p.z < k[3] + m) { const dl = p.x - (k[0] - m), dr = (k[1] + m) - p.x, db = p.z - (k[2] - m), df = (k[3] + m) - p.z, mn = Math.min(dl, dr, db, df); if (mn === dl) p.x = k[0] - m; else if (mn === dr) p.x = k[1] + m; else if (mn === db) p.z = k[2] - m; else p.z = k[3] + m; }
    p.x = clamp(p.x, bd[0], bd[1]); p.z = clamp(p.z, bd[2], bd[3]); return p;
  }
  function setMode(m) {
    if (m === cam.mode) return; cam.mode = m; resize();
    if (m === 'walk') { const st = free(new V3(0, 1.6, (B.bounds ? B.bounds[3] : 2) - 0.2)); st.y = 1.6; glide(st, new V3(0, 1.25, B.bounds ? B.bounds[2] : -2), 1000); }
    else { const h = homePose(); glide(h.pos, h.tgt, 1000); } emit('mode', m);
  }
  function walkTo(pt) { const p = cam.pos.clone(), d = new V3(pt.x - p.x, 0, pt.z - p.z), n = Math.ceil(d.length() / 0.1); let q = p.clone(); for (let i = 1; i <= n; i++) { const c = p.clone().addScaledVector(d, i / n), f = free(c.clone()); if (f.distanceTo(c) > 0.02) { q = f; break; } q = c; } q.y = 1.6; const fwd = cam.tgt.clone().sub(cam.pos); glide(q, q.clone().add(fwd), Math.min(1600, 350 + p.distanceTo(q) * 380)); }
  function bind() {
    let moved = 0, pinch = 0; const pts = new Map();
    const xy = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* */ } pts.set(e.pointerId, xy(e)); moved = 0; tween = null; if (pts.size === 2) { const a = [...pts.values()]; pinch = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } emit('touch'); });
    canvas.addEventListener('pointermove', (e) => {
      const p = xy(e); if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') emit('hover', pick(p[0], p[1])); return; } const o = pts.get(e.pointerId), dx = p[0] - o[0], dy = p[1] - o[1]; pts.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch) dolly(pinch / d); pinch = d; return; }
      if (moved < 4) return;
      if (cam.mode === 'walk') { const s = new THREE.Spherical().setFromVector3(cam.tgt.clone().sub(cam.pos)); s.theta += dx * 0.0045; s.phi = clamp(s.phi + dy * 0.0035, 0.5, 2.5); cam.tgt.copy(cam.pos).add(new V3().setFromSpherical(s)); }
      else { const s = new THREE.Spherical().setFromVector3(cam.pos.clone().sub(cam.tgt)); s.theta -= dx * 0.005; s.phi = clamp(s.phi - dy * 0.004, 0.25, space === 'outdoor' ? 1.52 : 1.62); cam.pos.copy(cam.tgt).add(new V3().setFromSpherical(s)); }
      dirty = true;
    });
    canvas.addEventListener('pointerup', (e) => { const had = pts.has(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (!had || moved > 8 || pts.size) return; const p = xy(e), hit = pick(p[0], p[1], true); if (cam.mode === 'walk' && hit && hit.part === 'floor' && hit.point) { walkTo(hit.point); return; } emit('pick', hit ? hit.part : null); });
    canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); });
    canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !canvas.closest('.is-designing')) return; e.preventDefault(); dolly(e.deltaY > 0 ? 1.08 : 0.926); }, { passive: false });
    canvas.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; if (/^(arrow|[wasd]$)/i.test(e.key)) { e.preventDefault(); dirty = true; } });
    canvas.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; }); canvas.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    window.addEventListener('resize', resize); if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); alive = false; emit('lost'); });
  }
  function dolly(f) { tween = null; if (cam.mode === 'walk') { const fwd = cam.tgt.clone().sub(cam.pos).setY(0).normalize(), p = free(cam.pos.clone().addScaledVector(fwd, (1 - f) * 4)); p.y = 1.6; const d = p.clone().sub(cam.pos); cam.pos.add(d); cam.tgt.add(d); } else { const off = cam.pos.clone().sub(cam.tgt), l = clamp(off.length() * f, 0.9, space === 'outdoor' ? 26 : 13); cam.pos.copy(cam.tgt).add(off.setLength(l)); } dirty = true; }
  function keyMove(dt) {
    const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), turn = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0); if (!f && !r && !turn) return false; tween = null;
    if (cam.mode === 'walk') { const fwd = cam.tgt.clone().sub(cam.pos), flat = fwd.clone().setY(0).normalize(), right = new V3(-flat.z, 0, flat.x), p = free(cam.pos.clone().addScaledVector(flat, f * dt * 1.7).addScaledVector(right, r * dt * 1.4)); p.y = 1.6; if (turn) fwd.applyAxisAngle(new V3(0, 1, 0), -turn * dt * 1.5); cam.pos.copy(p); cam.tgt.copy(p).add(fwd); }
    else { const s = new THREE.Spherical().setFromVector3(cam.pos.clone().sub(cam.tgt)); s.theta += (turn + r) * dt * 0.9; s.radius = clamp(s.radius * (1 - f * dt * 0.8), 0.9, 26); cam.pos.copy(cam.tgt).add(new V3().setFromSpherical(s)); }
    return true;
  }
  function pick(x, y, full) {
    if (!group) return null; ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), camera); const hits = ray.intersectObjects(meshes, false);
    for (const h of hits) { if (!h.object.visible) continue; const p = h.object.userData.part; if (p) return full ? { part: p, point: h.point } : p; const mt = h.object.userData.mat || ''; if (mt === '#ao' || mt === '#aolin' || mt === '#wash' || mt === '#winglass') continue; return null; } return null;
  }
  function fadeFrom(mesh, old, ms) {
    const m = old.clone(); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; const c = new THREE.Mesh(mesh.geometry, m); c.renderOrder = 4; c.userData.noAO = true; group.add(c);
    const f = { s: performance.now(), step(now) { const t = clamp((now - f.s) / ms, 0, 1); m.opacity = 1 - easeOut(t); return t >= 1; }, kill() { if (c.parent) c.parent.remove(c); m.dispose(); } }; fades.push(f);
  }
  let applySeq = 0;
  async function apply(s, quick) {
    sel = s; const seq = ++applySeq, todo = []; for (const m of meshes) { const n = m.userData.mat; if (!n || n[0] !== '@') continue; const nm = resolve(n); if (nm !== m.material) todo.push([m, nm]); }
    if (!todo.length) return; await Promise.race([Mat.ready(), new Promise((r) => setTimeout(r, 2500))]); if (seq !== applySeq) return;
    for (const [m, nm] of todo) { if (m.material === nm || !m.parent) continue; if (!REDUCED && !quick) fadeFrom(m, m.material, 420); m.material = nm; } renderer.shadowMap.needsUpdate = true; dirty = true;
  }
  function veil() { if (!veilEl || !renderer || REDUCED) return; try { draw(); veilEl.src = canvas.toDataURL('image/jpeg', 0.82); veilEl.style.transition = 'none'; veilEl.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { veilEl.style.transition = 'opacity .45s ease'; veilEl.style.opacity = '0'; })); } catch (e) { /* */ } }
  function show(sp, s, o) { o = o || {}; const keep = o.keep && sp === space && group; if (group && !o.noveil) veil(); build(sp, s); if (!keep) { cam.mode = 'orbit'; resize(); const h = homePose(); setPose(h.pos, h.tgt); emit('mode', 'orbit'); } else if (cam.mode === 'walk') { const p = free(cam.pos.clone()); p.y = 1.6; const d = p.clone().sub(cam.pos); cam.pos.add(d); cam.tgt.add(d); } dirty = true; emit('built', { note: B.note, views: B.views }); }
  function flash(part, strong) {
    overlays.forEach((o) => o.kill()); overlays = []; if (!part || !group) { dirty = true; return; }
    const mat = new THREE.MeshBasicMaterial({ color: 0xee5f1c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), list = [];
    for (const m of meshes) if (m.userData.part === part && !m.isReflector && m.userData.mat !== '#glass') { const c = new THREE.Mesh(m.geometry, mat); c.renderOrder = 6; c.userData.noAO = true; group.add(c); list.push(c); }
    const o = { s: performance.now(), strong, step(now) { const t = (now - o.s) / 900; mat.opacity = strong ? 0.26 * Math.sin(Math.min(1, t) * Math.PI) : 0.07; return strong && t >= 1; }, kill() { list.forEach((c) => c.parent && c.parent.remove(c)); mat.dispose(); } }; overlays.push(o); dirty = true;
  }
  function anchor(part) { const b = partBox(part); if (!b) return null; const c = b.getCenter(new V3()); c.project(camera); return { x: (c.x * 0.5 + 0.5) * W, y: (-c.y * 0.5 + 0.5) * H, behind: c.z > 1 }; }
  function aim() { // keep verticals straight: a level camera with the lens shifted, like an architecture photo
    camera.position.copy(cam.pos); const dx = cam.tgt.x - cam.pos.x, dz = cam.tgt.z - cam.pos.z, pitch = Math.atan2(cam.tgt.y - cam.pos.y, Math.hypot(dx, dz));
    if (cam.mode === 'orbit' && Math.abs(pitch) < 0.3 && space !== 'outdoor') { camera.lookAt(cam.tgt.x, cam.pos.y, cam.tgt.z); const sh = -Math.tan(pitch) / Math.tan(camera.fov * Math.PI / 360) * H / 2; camera.setViewOffset(W, H, 0, sh, W, H); }
    else { if (camera.view) camera.clearViewOffset(); camera.lookAt(cam.tgt); } camera.updateMatrixWorld();
  }
  function draw() { aim(); if (composer) composer.render(); else renderer.render(scene, camera); }
  function loop(now) {
    requestAnimationFrame(loop); if (!alive || !ok || tracing) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (tween) { const t = clamp((now - tween.s) / tween.ms, 0, 1), e = easeIO(t); cam.pos.lerpVectors(tween.p0, tween.p1, e); cam.tgt.lerpVectors(tween.t0, tween.t1, e); dirty = true; if (t >= 1) { const d = tween.done; tween = null; if (d) d(); emit('settled'); } }
    if (keyMove(dt)) dirty = true;
    if (fades.length) { fades = fades.filter((f) => { const d = f.step(now); if (d) f.kill(); return !d; }); dirty = true; }
    if (overlays.length) { overlays = overlays.filter((o) => { const d = o.step(now); if (d) o.kill(); return !d; }); if (overlays.some((o) => o.strong)) dirty = true; }
    if (B && B.fx && B.fx.length && !document.hidden && visible) { for (const f of B.fx) f(now / 1000); dirty = true; }
    if (!dirty || !group || !visible) return; dirty = false; const t0 = performance.now(); draw(); const ms = performance.now() - t0;
    frames++; if (ms > 55) slow += 0.02; if (frames % 120 === 0 && slow > 1 && pr > 0.8) resize();
  }
  /* ---------- photo quality: progressive path tracing of the same scene ---------- */
  let pt = null, tracing = false, traceStop = false;
  const soft = new Map();
  function softSky(t, max) { // the same capture with the sun disc capped, so the traced picture has no fireflies (the sun itself is a light)
    if (!t) return t; if (soft.has(t)) return soft.get(t); const d = t.image.data, half = !(d instanceof Float32Array), o = new Float32Array(d.length);
    for (let i = 0; i < d.length; i += 4) { let r = half ? THREE.DataUtils.fromHalfFloat(d[i]) : d[i], g = half ? THREE.DataUtils.fromHalfFloat(d[i + 1]) : d[i + 1], b = half ? THREE.DataUtils.fromHalfFloat(d[i + 2]) : d[i + 2]; const m = Math.max(r, g, b); if (m > max) { const k = max / m; r *= k; g *= k; b *= k; } o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 1; }
    const n = new THREE.DataTexture(o, t.image.width, t.image.height, THREE.RGBAFormat, THREE.FloatType); n.mapping = THREE.EquirectangularReflectionMapping; n.minFilter = n.magFilter = THREE.LinearFilter; n.wrapS = THREE.RepeatWrapping; n.needsUpdate = true; soft.set(t, n); return n;
  }
  async function trace(samples, onStep) {
    if (tracing || !group) return null; tracing = true; traceStop = false; const undo = [];
    const hide = (o) => { if (o.visible) { o.visible = false; undo.push(() => { o.visible = true; }); } };
    for (const m of meshes) { const mt = m.userData.mat || ''; if (mt === '#ao' || mt === '#aolin' || mt === '#wash' || mt === '#winglass') hide(m); }
    glows.forEach(hide); fades.forEach((f) => f.kill()); fades = []; overlays.forEach((o) => o.kill()); overlays = [];
    for (const m of mirrors) if (m.isReflector) { hide(m); const c = new THREE.Mesh(m.geometry, Kit.sp('#mirror')); c.position.copy(m.position); c.quaternion.copy(m.quaternion); group.add(c); undo.push(() => group.remove(c)); }
    const out = space === 'outdoor', night = eve > 0.5, keep = { env: scene.environment, ei: scene.environmentIntensity, bg: scene.background, bi: scene.backgroundIntensity, bb: scene.backgroundBlurriness, ex: renderer.toneMappingExposure, dn: down.intensity, hm: hemi.intensity, sn: sun.intensity, er: scene.environmentRotation.y, rl: rects.map((r) => r.intensity), pl: plights.map((p) => p.intensity) };
    const sky = softSky(night ? env.dusk : out ? env.sky : env.garden, out ? 30 : 6); scene.environment = sky; scene.background = sky; scene.environmentRotation.y = scene.backgroundRotation.y; scene.backgroundBlurriness = 0;
    scene.environmentIntensity = out ? (night ? 0.6 : 1) : (night ? 0.3 : 0.5); scene.backgroundIntensity = out ? 1 : (night ? 0.5 : 1.6); down.intensity = 0; hemi.intensity = 0; sun.intensity = out ? keep.sn : keep.sn * 1.3;
    rects.forEach((r) => { r.intensity = night ? 0.25 : 3.2; }); plights.forEach((p) => { p.intensity = p.userData.power * 22 * eve; }); renderer.toneMappingExposure = night ? 1.3 : 0.85; const QS = location.search; if (/noEm/.test(QS)) scene.traverse((o) => { if (o.material && o.material.emissive) { o.material.emissiveIntensity = 0; } }); if (/onlyW/.test(QS)) scene.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 1 }); }); if (/noR/.test(QS)) rects.forEach((r) => { r.intensity = night ? 0.25 : 3.2; }); if (/noS/.test(QS)) sun.intensity = 0; if (/noE/.test(QS)) scene.environmentIntensity = 0;
    try {
      if (!pt) { pt = new GCV.WebGLPathTracer(renderer); pt.bounces = 6; pt.filterGlossyFactor = 1; pt.renderScale = 1; pt.tiles.set(2, 2); pt.dynamicLowRes = false; pt.fadeDuration = 0; pt.renderDelay = 0; pt.minSamples = 1; pt.rasterizeScene = false; if (pt.textureSize) pt.textureSize.set(1024, 1024); try { const rt = /rand=(\d)/.exec(location.search); pt._pathTracer.material.setDefine('RANDOM_TYPE', rt ? +rt[1] : 0); } catch (e) { /* keeps its own sampler */ } }
      aim(); scene.updateMatrixWorld(true); { const bq = /b=(\d+)/.exec(location.search); if (bq) pt.bounces = +bq[1]; } pt.setScene(scene, camera);
      const total = samples || 64; let lastUi = 0;
      while (pt.samples < total && !traceStop) { pt.renderSample(); const now = performance.now(); if (now - lastUi > 400) { lastUi = now; if (onStep) onStep(pt.samples, total); await new Promise((r) => setTimeout(r, 0)); } }
    } catch (e) { console.error('trace failed: ' + (e && e.message)); traceStop = true; }
    let url = null; try { if (!traceStop) url = canvas.toDataURL('image/png'); } catch (e) { /* */ }
    undo.forEach((f) => f()); scene.environment = keep.env; scene.environmentIntensity = keep.ei; scene.background = keep.bg; scene.backgroundIntensity = keep.bi; scene.backgroundBlurriness = keep.bb; renderer.toneMappingExposure = keep.ex; down.intensity = keep.dn; hemi.intensity = keep.hm; sun.intensity = keep.sn; scene.environmentRotation.y = keep.er; rects.forEach((r, i) => { r.intensity = keep.rl[i]; }); plights.forEach((p, i) => { p.intensity = keep.pl[i]; });
    tracing = false; if (traceStop) { renderer.setRenderTarget(null); dirty = true; } return url;
  }
  /* ---------- hand the room to the offline renderer (tools/render.mjs): geometry, materials, camera and lights ---------- */
  function exportScene() {
    aim(); const root = new THREE.Group(), skip = { '#ao': 1, '#aolin': 1, '#wash': 1, '#winglass': 1 }; group.updateMatrixWorld(true);
    group.traverse((o) => { if (!o.isMesh || o.isSprite || !o.visible) return; const mt = o.userData.mat || ''; if (skip[mt]) return; let c;
      if (o.isReflector) { c = new THREE.Mesh(o.geometry, Kit.sp('#mirror')); c.name = 'mirror|#mirror'; } else { c = new THREE.Mesh(o.geometry, o.material); c.name = (o.userData.part || 'prop') + '|' + (mt || 'model'); }
      c.matrix.copy(o.matrixWorld); c.matrix.decompose(c.position, c.quaternion, c.scale); root.add(c); });
    const dir = new V3(); camera.getWorldDirection(dir); const v = camera.view, meta = { space, eve, size: B.size, cam: { pos: cam.pos.toArray(), dir: dir.toArray(), fov: camera.fov, aspect: camera.aspect, shiftY: v && v.enabled ? v.offsetY / H : 0, focus: cam.pos.distanceTo(cam.tgt) * 0.7 },
      sun: B.sun ? { from: B.sun.from.toArray(), to: B.sun.to.toArray() } : null, wins: (B.wins || []).map((w) => ({ pos: w.pos.toArray(), dir: w.dir.toArray(), w: w.w, h: w.h })), lights: B.lights.map((l) => ({ pos: l.pos.toArray(), power: l.power, color: l.color })), bgRot: scene.backgroundRotation.y };
    return new Promise((res, rej) => new GCV.GLTFExporter().parse(root, (buf) => res({ meta, blob: new Blob([buf], { type: 'model/gltf-binary' }) }), rej, { binary: true, maxTextureSize: 2048 }));
  }
  function snapshot(w, h, type) { const ow = W, oh = H; W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); if (composer) { composer.setPixelRatio(1); composer.setSize(w, h); } camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); const url = canvas.toDataURL(type || 'image/jpeg', 0.9); W = ow; H = oh; resize(); draw(); return url; }
  return { exportScene, trace, stopTrace() { traceStop = true; }, get tracing() { return tracing; }, init, show, apply, rig, flash, focus, goView, setMode, snapshot, pick, anchor, resize, dolly, draw, cam,
    setEve(t) { eve = clamp(t, 0, 1); rig(); }, get eve() { return eve; }, get quality() { return Q; }, get mode() { return cam.mode; }, get views() { return B ? B.views : []; }, get space() { return space; }, get note() { return B ? B.note : ''; },
    on(n, f) { (listeners[n] = listeners[n] || []).push(f); }, invalidate() { dirty = true; }, setVeil(el) { veilEl = el; }, setVisible(v) { visible = v; if (v) dirty = true; },
    home() { const h = homePose(); glide(h.pos, h.tgt, 900); }, stats() { const i = renderer.info; return { tris: i.render.triangles, calls: i.render.calls, tex: i.memory.textures, geo: i.memory.geometries, q: Q, pr }; }, ready: () => Mat.ready(), _s: () => ({ scene, sun, down, hemi, rects, renderer }), _dbg(x, y) { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), camera); return ray.intersectObjects(scene.children, true).slice(0, 4).map((h) => [h.object.type, h.object.userData.part, h.object.userData.mat, +h.distance.toFixed(2), h.point.toArray().map((v) => +v.toFixed(2))]); } };
})();

// ---- photo.js
/* "Use a photo of my home": everything happens on this device. Tap an area, give it one of our colours, compare, save. */
const Photo = (function () {
  const $ = (id) => document.getElementById(id), LABELS = [['wall', 'Walls'], ['cab', 'Cabinets'], ['floor', 'Floor'], ['top', 'Counters'], ['tile', 'Tile']];
  const PAL = { wall: PAINTS, cab: CABS, floor: ['f_oak', 'f_whiteoak', 'f_bleached', 'f_walnut', 'f_hickory', 'f_gray', 'f_espresso', 't_slate', 't_terra', 't_sand'], top: TOPS, tile: TILES };
  let cv, cx, src = null, W = 0, H = 0, areas = [], cur = 'wall', tol = 26, split = 1, stageBA = null, mode = 'tap';
  function load(image) { const max = 1100, k = Math.min(1, max / Math.max(image.width, image.height)); W = Math.round(image.width * k); H = Math.round(image.height * k); cv = document.createElement('canvas'); cv.width = W; cv.height = H; cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(image, 0, 0, W, H); src = cx.getImageData(0, 0, W, H); areas = []; split = 1; // redrawn on this device, which also drops any location data in the file
    const st = $('pStage'); st.textContent = ''; st.appendChild(cv); st.appendChild(el('span', { class: 'tag', text: 'Picture idea, not exact' })); stageBA = el('span', { class: 'ba', hidden: true }); st.appendChild(stageBA);
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * W), Math.round((e.clientY - r.top) / r.height * H)]; }; let drag = false;
    cv.addEventListener('pointerdown', (e) => { const p = pos(e); if (mode === 'compare') { drag = true; split = p[0] / W; paint(); return; } tapAt(p[0], p[1]); });
    cv.addEventListener('pointermove', (e) => { if (drag) { split = clamp(pos(e)[0] / W, 0, 1); paint(); } }); window.addEventListener('pointerup', () => { drag = false; }); tools(); paint(); }
  function tapAt(x, y) { if (x < 0 || y < 0 || x >= W || y >= H) return; const m = PhotoCore.grow(src.data, W, H, x, y, tol); let a = areas.find((z) => z.label === cur); if (!a) { a = { label: cur, mask: new Uint8Array(W * H), color: UI.rgbOf(PAL[cur][0]), id: PAL[cur][0], steps: [] }; areas.push(a); }
    const added = []; for (let i = 0; i < m.length; i++) if (m[i] && !a.mask[i]) { a.mask[i] = 1; added.push(i); } a.steps.push(added); a.soft = null; paint(); tools(); }
  function paint() { if (!src) return; const out = new ImageData(new Uint8ClampedArray(src.data), W, H); for (const a of areas) { if (!a.soft) a.soft = PhotoCore.feather(a.mask, W, H, 2); PhotoCore.recolor(src.data, out.data, W, H, a.soft, a.color); }
    if (split < 1) { const sx = Math.round(split * W); for (let y = 0; y < H; y++) { const o = y * W * 4; out.data.set(src.data.subarray(o + sx * 4, o + W * 4), o + sx * 4); } } cx.putImageData(out, 0, 0); if (stageBA) { stageBA.hidden = mode !== 'compare'; stageBA.style.left = (split * 100) + '%'; } }
  function setColor(label, id) { const c = UI.rgbOf(id); let a = areas.find((z) => z.label === label); if (!c) return; if (a) { a.color = c; a.id = id; } paint(); tools(); }
  function applyStyle(styleId) { const st = UI.state, sp = st.space === 'bath' ? 'bath' : 'kitchen', sel = Cat.styleSel(sp, styleId), map = sp === 'kitchen' ? { wall: sel.wall.color, cab: sel.cabinets.finish, floor: sel.floor.material, top: sel.counter.material, tile: sel.backsplash.tile === 'slab' ? sel.counter.material : sel.backsplash.tile } : { wall: sel.wall.color, cab: sel.vanity.finish, floor: sel.floor.tile, top: sel.top.material, tile: sel.walltile.tile };
    for (const a of areas) { const c = UI.rgbOf(map[a.label]); if (c) { a.color = c; a.id = map[a.label]; } } paint(); tools(); }
  function tools() { const t = $('pTools'); t.textContent = ''; if (!src) { t.appendChild(el('h3', { text: 'How it works' })); t.appendChild(el('p', { style: 'margin-top:8px', text: 'Add a photo of your kitchen or bathroom. Tap the walls, cabinets or floor, then pick a colour. It is a quick picture idea, not an exact preview.' })); t.appendChild(el('p', { class: 'fine', style: 'margin-top:10px', text: 'Your photo is not uploaded. It stays on this device unless you choose to send it to us.' })); return; }
    t.appendChild(el('div', { class: 'grp', text: '1 · What are you tapping?' })); const r1 = el('div', { class: 'row' }); LABELS.forEach(([id, n]) => r1.appendChild(el('button', { class: 'tog', 'data-label': id, text: n, 'aria-pressed': String(cur === id && mode === 'tap'), onclick: () => { cur = id; mode = 'tap'; split = 1; paint(); tools(); } }))); t.appendChild(r1);
    t.appendChild(el('label', { class: 'fine' }, ['How much it grabs ', el('input', { type: 'range', min: '8', max: '60', value: String(tol), 'aria-label': 'How much it grabs', oninput: (e) => { tol = +e.target.value; } })]));
    const a = areas.find((z) => z.label === cur); t.appendChild(el('div', { class: 'grp', text: '2 · Pick a colour' })); const r2 = el('div', { class: 'row' }); PAL[cur].forEach((id) => { if (!UI.rgbOf(id)) return; const b = el('button', { class: 'sw', title: FIN[id].n, 'aria-label': FIN[id].n, 'data-color': id, 'aria-pressed': String(!!a && a.id === id), onclick: () => setColor(cur, id) }); b.style.background = Mat.swatch(id); r2.appendChild(b); }); t.appendChild(r2);
    if (!a) t.appendChild(el('p', { class: 'fine', text: 'Tap that part of your photo first.' }));
    t.appendChild(el('div', { class: 'grp', text: 'Or use one of our styles' })); const r3 = el('div', { class: 'row' }); UI.listFor(UI.state.space === 'bath' ? 'bath' : 'kitchen').slice(0, 8).forEach((s) => r3.appendChild(el('button', { class: 'tog', text: s.n, 'data-pstyle': s.id, onclick: () => applyStyle(s.id) }))); t.appendChild(r3);
    const r4 = el('div', { class: 'row' }, [el('button', { class: 'tog', id: 'pCompare', text: 'Before / after', 'aria-pressed': String(mode === 'compare'), onclick: () => { mode = mode === 'compare' ? 'tap' : 'compare'; split = mode === 'compare' ? 0.5 : 1; paint(); tools(); } }), el('button', { class: 'tog', text: 'Undo last tap', onclick: () => { const z = areas.find((q) => q.label === cur); if (z && z.steps.length) { for (const i of z.steps.pop()) z.mask[i] = 0; z.soft = null; paint(); } } }), el('button', { class: 'tog', text: 'Start over', onclick: () => { areas = []; paint(); tools(); } }), el('button', { class: 'tog', text: 'Another photo', onclick: () => { src = null; reset(); } })]); t.appendChild(r4);
    t.appendChild(el('p', {}, [el('button', { class: 'btn sm primary', id: 'pSave', text: 'Save picture', onclick: () => UI.gate('save your picture', () => { const o = split; split = 1; paint(); UI.stamped(cv.toDataURL('image/jpeg', 0.92), (c) => UI.download(c, 'grayco-photo-idea.jpg')); split = o; paint(); }) })])); t.appendChild(el('p', { class: 'fine', style: 'margin-top:8px', text: 'Picture idea, not exact. Colours on a photo are a guide only.' })); }
  function reset() { const st = $('pStage'); st.textContent = ''; const file = el('input', { id: 'pFile', type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true }); st.appendChild(el('div', { class: 'empty', id: 'pEmpty' }, [el('p', { text: 'No photo yet.' }), el('p', { style: 'margin-top:12px' }, [el('label', { class: 'btn light' }, ['Add a photo', file]), ' ', el('button', { class: 'btn light', id: 'pSample', text: 'Try our sample room', onclick: sample })]), el('p', { class: 'fine', id: 'pErr', style: 'color:#ffb4a8;margin-top:10px' })]));
    file.addEventListener('change', () => { const f = file.files[0]; if (!f) return; if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { $('pErr').textContent = 'Please choose a JPG, PNG or WebP picture.'; return; } if (f.size > 25 * 1048576) { $('pErr').textContent = 'That picture is too large. Please choose one under 25 MB.'; return; } const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); load(im); }; im.onerror = () => { $('pErr').textContent = 'That picture could not be opened.'; }; im.src = u; }); tools(); }
  function sample() { const im = new Image(); im.onload = () => load(im); im.src = Engine.snapshot(1000, 625); }
  return { init: reset, load, tapAt, setColor, applyStyle, get areas() { return areas; }, get canvas() { return cv; }, get size() { return [W, H]; } };
})();

// ---- ui.js
/* Page behaviour: style gallery, tap-to-edit tray with three picks, full lists, helper box, selections, send form. */
const TAGS = { farmhouse: ['Light', 'Classic'], rustic: ['Warm wood', 'Classic'], earthy: ['Colorful', 'Warm wood'], marble: ['Light', 'Classic'], coastal: ['Light', 'Colorful'], modern: ['Dark', 'Modern'], moody: ['Dark', 'Colorful'], scandi: ['Warm wood', 'Modern', 'Light'] };
const FIRST = { kitchen: 'scandi', bath: 'moody' }, GUIDE = { kitchen: ['cabinets', 'counter', 'backsplash', 'floor', 'faucet', 'lights'], bath: ['vanity', 'top', 'walltile', 'floor', 'faucet', 'lights'], outdoor: [] };
const UNIT = { cabinets: 'linear ft', island: 'linear ft', vanity: 'linear ft', counter: 'sq ft', top: 'sq ft', backsplash: 'sq ft', walltile: 'sq ft', floor: 'sq ft', wall: 'sq ft', patio: 'sq ft', ceiling: 'sq ft' };
/* Styles are data: the built-in list, with a list approved in the CRM merged over it (unknown choices are skipped). */
function mergeStyles(base, data) {
  const out = base.map((s) => Object.assign({ tags: TAGS[s.id] || [], photos: {}, hidden: {}, order: {} }, s));
  for (const d of (data || [])) { if (!d || !d.id || !PARTS[d.space]) continue; let s = out.find((x) => x.id === d.id); if (!s) { s = { id: String(d.id), n: String(d.name || d.id), d: String(d.words || ''), tags: [], photos: {}, hidden: {}, order: {} }; out.push(s); }
    if (d.name) s.n = String(d.name); if (d.words) s.d = String(d.words); if (Array.isArray(d.tags)) s.tags = d.tags.map(String); if (d.shown === false) s.hidden[d.space] = true; if (d.order != null) s.order[d.space] = +d.order;
    if (Array.isArray(d.photos)) s.photos[d.space] = d.photos.filter((p) => p && typeof p.url === 'string' && /^(assets\/|data:image\/)/.test(p.url));
    const picks = d.picks || {}, tgt = s[d.space] = Object.assign({}, s[d.space]);
    for (const part in picks) { const P = Cat.part(d.space, part); if (!P || typeof picks[part] !== 'object') continue; for (const at in picks[part]) { const a = P.attrs.find((x) => x.id === at), v = picks[part][at]; if (!a || !a.opts.some((o) => (o.id || o) === v)) continue; tgt[part] = Object.assign({}, tgt[part]); tgt[part][at] = v; } } }
  return out;
}
const UI = (function () {
  const $ = (id) => document.getElementById(id), root = $('gcds'), q = new URLSearchParams(location.search);
  let ST = { space: 'kitchen', style: 'scandi', sel: null, contact: null }, hist = [], redo = [], styles = [], curPart = null, trayEl = null, guideI = -1, ready = false, showAll = false, tagF = null, previewBase = null;
  const LIMIT = q.get('preview') === 'limit', PHOTOS = (typeof GC_STYLE_PREVIEW !== 'undefined' && GC_STYLE_PREVIEW) || q.get('preview') === 'photos';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const tierOf = (id, a) => { if (a && a.id === 'door' && id === 'slab') return 1; const b = String(id).split('~')[0]; if (GC_TIERS.ids[b]) return GC_TIERS.ids[b]; const r = GC_TIERS.rules.find((x) => b.indexOf(x[0]) === 0); return r ? r[1] : 2; };
  const marks = (t) => '$'.repeat(t);
  function rgbOf(id) { const f = FIN[String(id).split('~')[0]]; if (!f) return null; let c = f.c || f.avg || (f.p && (f.p.base || f.p.c1)) || (f.scan && f.scan[2]) || (f.t === 'veneer' || f.t === 'planks' ? '#b08a5c' : null); if (!c) return null;
    if (typeof c === 'string') { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; } const m = Math.max(c[0], c[1], c[2]) <= 1.001 ? 255 : 1; return [c[0] * m, c[1] * m, c[2] * m]; }
  function tone(id) { const c = rgbOf(id); if (!c) return { n: 1 }; const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), sat = mx ? (mx - mn) / mx : 0; return { n: sat < 0.14, warm: c[0] >= c[2], L: (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255 }; }
  function goes(id, part) { // plain rule: quiet neutrals go with anything; warm with warm, cool with cool; and keep some light/dark contrast with the cabinets
    const main = ST.sel.cabinets ? ST.sel.cabinets.finish : ST.sel.vanity ? ST.sel.vanity.finish : null; if (!main || !rgbOf(id)) return false; const a = tone(id), b = tone(main); if (part === 'cabinets' || part === 'vanity') return false;
    const contrast = Math.abs((a.L || 0.5) - (b.L || 0.5)) > 0.18; return (a.n || b.n || a.warm === b.warm) && (contrast || part === 'island'); }
  function swKey(part, a, id) { const p = ST.sel[part] || {}; if (a.id === 'tile' && id !== 'slab' && p.shape) return id + '~' + p.shape + '~' + p.layout + '~' + p.grout; if (id === 'slab') return ST.sel.counter.material; if (id === 'none') return ST.sel.wall.color; return id; }
  function thumb(part, a, id) { // picture of a choice; cabinet colours are shown on the door style now chosen
    const i = el('i');
    if (a.type !== 'fin') { const o = a.opts.find((x) => x.id === id); i.textContent = o ? o.n : id; return { i, word: true }; }
    const bg = Mat.swatch(swKey(part, a, id));
    if ((part === 'cabinets' || part === 'island' || part === 'vanity') && a.id === 'finish') { const k = ST.sel[part === 'island' ? 'cabinets' : part] || {}, d = el('span', { class: 'minidoor' + (k.door === 'slab' ? ' slab' : '') }); d.style.background = bg; const m = rgbOf(k.metal || 'm_black'); if (m) d.style.setProperty('--pull', 'rgb(' + m.map(Math.round).join(',') + ')'); i.style.background = '#e9e7e0'; i.appendChild(d); }
    else i.style.background = bg; return { i, word: false };
  }
  const nameOf = (a, id) => Cat.optName(a, id), descOf = (a, id) => Cat.optDesc(a, id);
  function label(part, a, id) { if ((part === 'cabinets' || part === 'vanity') && a.id === 'finish') { const k = ST.sel[part], da = Cat.part(ST.space, part).attrs.find((x) => x.id === 'door'); return (da ? nameOf(da, k.door) + ', ' : '') + nameOf(a, id); } return nameOf(a, id); }
  /* ----- state ----- */
  function save() { Store.save({ space: ST.space, style: ST.style, sel: ST.sel, contact: ST.contact }); }
  function needsRebuild(a) { return !(a.type === 'fin' || ['shape', 'layout', 'grout', 'pattern'].indexOf(a.id) >= 0); }
  function commit(before) { hist.push(before); if (hist.length > 60) hist.shift(); redo = []; save(); refresh(); }
  function setVal(part, a, id, o) { o = o || {}; const before = clone(ST.sel); if (Cat.val(ST.sel, ST.space, part, a) === id && !o.force) return; Cat.set(ST.sel, part, a, id); if (needsRebuild(a)) Engine.show(ST.space, ST.sel, { keep: true }); else Engine.apply(ST.sel, o.quick); if (!o.preview) commit(o.before || before); }
  function restore(sel) { ST.sel = sel; ST.sel._space = ST.space; Engine.show(ST.space, ST.sel, { keep: true }); save(); refresh(); if (curPart) openTray(curPart, true); }
  function undo() { if (!hist.length) return; redo.push(clone(ST.sel)); restore(hist.pop()); }
  function redoDo() { if (!redo.length) return; hist.push(clone(ST.sel)); restore(redo.pop()); }
  function refresh() { $('bUndo').disabled = !hist.length; $('bRedo').disabled = !redo.length; const s = styles.find((x) => x.id === ST.style); $('styleName').textContent = s ? s.n : 'Style'; renderSel(); renderLevel(); const g = GUIDE[ST.space], nx = g[(guideI + 1) % Math.max(1, g.length)], np = nx && Cat.part(ST.space, nx); $('nextName').textContent = np ? np.n : ''; }
  /* ----- first screen ----- */
  function listFor(space) { return styles.filter((s) => (s[space] || s.id === 'farmhouse') && !s.hidden[space]).sort((a, b) => (a.id === FIRST[space] ? -1 : b.id === FIRST[space] ? 1 : (a.order[space] || 50) - (b.order[space] || 50))); }
  function board(space, s) { const sel = Cat.styleSel(space, s.id), keys = space === 'kitchen' ? [sel.cabinets.finish, sel.counter.material, Cat.slot(space, sel, 'backsplash'), Cat.slot(space, sel, 'floor'), sel.wall.color, sel.island.finish] : [sel.vanity.finish, sel.top.material, Cat.slot(space, sel, 'walltile'), Cat.slot(space, sel, 'floor'), sel.wall.color, sel.tub.finish]; const b = el('span', { class: 'board' }); keys.forEach((k) => { const i = el('i'); i.style.background = Mat.swatch(k); b.appendChild(i); }); return b; }
  function renderGallery() {
    const seg = $('spaceSeg'); seg.textContent = ''; [['kitchen', 'Kitchen'], ['bath', 'Bathroom'], ['outdoor', 'Outdoor: coming next']].forEach(([id, n]) => seg.appendChild(el('button', { text: n, 'aria-pressed': String(ST.pickSpace === id), disabled: id === 'outdoor', onclick: () => { ST.pickSpace = id; showAll = false; renderGallery(); } })));
    const chips = $('styleChips'); chips.textContent = ''; ['Light', 'Dark', 'Warm wood', 'Colorful', 'Classic', 'Modern'].forEach((t) => chips.appendChild(el('button', { class: 'chip', text: t, 'aria-pressed': String(tagF === t), onclick: () => { tagF = tagF === t ? null : t; renderGallery(); } })));
    const grid = $('styleGrid'), sp = ST.pickSpace; grid.textContent = ''; let list = listFor(sp); if (tagF) list = list.filter((s) => s.tags.indexOf(tagF) >= 0); const more = list.length > 8 && !showAll; if (more) list = list.slice(0, 8); $('seeAll').hidden = !more; $('seeAll').textContent = 'See all ' + listFor(sp).length + ' styles';
    for (const s of list) { const sel = Cat.styleSel(sp, s.id), k = sel[sp === 'kitchen' ? 'cabinets' : 'vanity'], da = Cat.part(sp, sp === 'kitchen' ? 'cabinets' : 'vanity').attrs, fa = da.find((x) => x.id === 'finish'), dd = da.find((x) => x.id === 'door');
      const c = el('button', { class: 'scard', 'data-style': s.id, onclick: () => openStyle(sp, s.id, true) }), file = sp + '_' + s.id + '.jpg';
      if (GC_THUMBS.indexOf(file) >= 0) c.appendChild(el('img', { src: 'assets/styles/' + file, alt: s.n + ' ' + SPACES[sp].n.toLowerCase(), loading: 'lazy', decoding: 'async' })); else c.appendChild(board(sp, s));
      const d = el('span', { class: 'door' + (k.door === 'slab' ? ' slab' : ''), title: nameOf(dd, k.door) + ', ' + nameOf(fa, k.finish) }); d.style.background = Mat.swatch(k.finish); const m = rgbOf(k.metal); if (m) d.style.setProperty('--pull', 'rgb(' + m.map(Math.round).join(',') + ')'); c.appendChild(d);
      c.appendChild(el('span', { class: 'cap' }, [el('b', { text: s.n }), el('span', { text: nameOf(dd, k.door) + ', ' + nameOf(fa, k.finish) + ' · ' + s.d })]));
      const wrap = el('div', {}, [c]); const ph = (s.photos[sp] || []); if (ph.length || PHOTOS) wrap.appendChild(el('div', { class: 'ourwork' }, [ph.length ? el('img', { src: ph[0].url, alt: ph[0].caption || 'GrayCo job photo', style: 'width:74px;height:52px;object-fit:cover', loading: 'lazy' }) : el('span', { class: 'ph', text: 'Your photo here' }), el('span', { text: ph.length ? 'Our work in this style' : 'Our work (preview box)' })])); grid.appendChild(wrap); }
  }
  function openStyle(space, id, scroll) { ST.space = space; ST.style = id; ST.sel = Cat.styleSel(space, id); ST.sel._space = space; hist = []; redo = []; guideI = -1; closeTray(); Engine.show(space, ST.sel); save(); refresh(); renderCat(); if (scroll) $('studio').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }); }
  /* ----- tray at the object: three picks ----- */
  function picksFor(part, a) { const cur = Cat.val(ST.sel, ST.space, part, a), ids = a.opts.map((o) => o.id || o).filter((x) => x !== 'none'), out = [];
    for (const t of [1, 2, 3]) { const c = ids.filter((x) => tierOf(x, a) === t && out.indexOf(x) < 0).sort((x, y) => ((y === cur) * 3 + goes(y, part) * 1) - ((x === cur) * 3 + goes(x, part) * 1)); if (c.length) out.push(c[0]); }
    for (const x of ids) { if (out.length >= 3) break; if (out.indexOf(x) < 0) out.push(x); } return out.slice(0, 3).sort((x, y) => tierOf(x, a) - tierOf(y, a)); }
  function closeTray() { if (trayEl) { trayEl.remove(); trayEl = null; } curPart = null; Engine.flash(null); }
  function placeTray() { if (!trayEl || !curPart || window.innerWidth <= 700) return; const a = Engine.anchor(curPart), st = $('studio').getBoundingClientRect(), w = trayEl.offsetWidth, h = trayEl.offsetHeight; if (!a) return; let x = a.x - w / 2, y = a.y - h - 26; if (y < 60) y = Math.min(st.height - h - 70, a.y + 30); x = clamp(x, 10, st.width - w - 10); trayEl.style.left = x + 'px'; trayEl.style.top = Math.max(60, y) + 'px'; }
  function optButton(part, a, id, cls, lvl) { const cur = Cat.val(ST.sel, ST.space, part, a), t = thumb(part, a, id), b = el('button', { class: cls + (t.word ? ' word' : ''), 'aria-pressed': String(cur === id), 'data-opt': id, title: descOf(a, id) });
    if (lvl) t.i.appendChild(el('span', { class: 'lvl', text: lvl })); if (cls === 'pick') t.i.appendChild(el('span', { class: 'tier', text: marks(tierOf(id, a)) })); b.appendChild(t.i); b.appendChild(el('b', { text: label(part, a, id) }));
    if (cls === 'pick') { b.appendChild(el('span', { text: descOf(a, id) })); if (goes(id, part)) b.appendChild(el('span', { class: 'gw', text: 'Goes well with this' })); } else b.appendChild(el('em', { text: marks(tierOf(id, a)) + (goes(id, part) ? ' · goes well' : '') }));
    const fin = !needsRebuild(a);
    b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse' || !fin) return; previewBase = previewBase || { part, a, id: Cat.val(ST.sel, ST.space, part, a) }; Cat.set(ST.sel, part, a, id); Engine.apply(ST.sel); });
    b.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse' || !previewBase) return; const p = previewBase; previewBase = null; Cat.set(ST.sel, p.part, p.a, p.id); Engine.apply(ST.sel); });
    b.addEventListener('click', () => { let before = null; if (previewBase) { const p = previewBase; previewBase = null; const now = Cat.val(ST.sel, ST.space, part, a); Cat.set(ST.sel, p.part, p.a, p.id); before = clone(ST.sel); Cat.set(ST.sel, part, a, now); if (p.id === id) return; commit(before); Engine.apply(ST.sel); } else setVal(part, a, id); if (trayEl && cls === 'pick') openTray(part, true); else if ($('panel').classList.contains('open')) openPanel(part, true); });
    return b; }
  function openTray(part, keep) { const P = Cat.part(ST.space, part); if (!P) return; if (trayEl) trayEl.remove(); curPart = part; const a = P.attrs[0], names = ['Good', 'Better', 'Best'];
    const picks = picksFor(part, a), grid = el('div', { class: 'picks' }); picks.forEach((id) => grid.appendChild(optButton(part, a, id, 'pick', names[tierOf(id, a) - 1])));
    trayEl = el('div', { class: 'tray', role: 'dialog', 'aria-label': P.n }, [el('header', {}, [el('h3', { text: P.n }), el('button', { class: 'x', 'aria-label': 'Close', text: '×', onclick: closeTray })]), el('div', { class: 'sub', text: a.n + ' · three picks for this style' }), grid,
      el('footer', {}, [el('small', { text: '$ marks are samples, not prices.' }), el('button', { class: 'btn sm', text: 'See more', onclick: () => openPanel(part) })])]);
    $('studio').appendChild(trayEl); placeTray(); if (!keep) { Engine.flash(part, true); Engine.focus(part); setTimeout(placeTray, 950); } $('hint').style.opacity = '0'; }
  /* ----- side panel ----- */
  function openPanel(what, keep) { const body = $('panelBody'), sc = keep ? body.scrollTop : 0; body.textContent = ''; $('panel').classList.add('open'); $('panel').dataset.what = what;
    if (what === 'sel') { $('panelTitle').textContent = 'My selections'; body.appendChild(selList(true)); body.appendChild(el('p', { class: 'fine', style: 'margin-top:12px', text: 'Sizes are measured at the visit. $ marks are samples, not prices.' })); body.appendChild(el('p', { style: 'margin-top:12px' }, [el('button', { class: 'btn sm', text: 'Print', onclick: () => gate('print your list', () => window.print()) }), ' ', el('button', { class: 'btn sm primary', text: 'Send to GrayCo', onclick: () => { closePanel(); $('send').scrollIntoView({ behavior: 'smooth' }); } })])); return; }
    if (what === 'views') { $('panelTitle').textContent = 'Views'; Engine.views.forEach((v) => body.appendChild(el('button', { class: 'selrow', onclick: () => { Engine.goView(v.id); closePanel(); } }, [el('span', {}, [el('b', { text: v.n })])]))); body.appendChild(el('div', { class: 'grp', text: 'Room' })); roomOpts(body); return; }
    if (what === 'styles') { $('panelTitle').textContent = 'Change style'; listFor(ST.space).forEach((s) => body.appendChild(el('button', { class: 'selrow', onclick: () => { closePanel(); openStyle(ST.space, s.id); } }, [el('span', {}, [el('b', { text: s.n }), el('span', { text: s.d })])]))); body.appendChild(el('p', { style: 'margin-top:12px' }, [el('button', { class: 'btn sm', text: 'Back to all styles', onclick: () => { closePanel(); $('pick').scrollIntoView({ behavior: 'smooth' }); } })])); return; }
    const P = Cat.part(ST.space, what); if (!P) return; $('panelTitle').textContent = P.n; const s = el('input', { type: 'search', placeholder: 'Search ' + P.n.toLowerCase(), 'aria-label': 'Search' }); body.appendChild(s); const holder = el('div'); body.appendChild(holder);
    const draw = () => { holder.textContent = ''; const t = s.value.trim().toLowerCase(); for (const a of P.attrs) { const ids = a.opts.map((o) => o.id || o).filter((id) => !t || (nameOf(a, id) + ' ' + descOf(a, id)).toLowerCase().indexOf(t) >= 0); if (!ids.length) continue; holder.appendChild(el('div', { class: 'grp', text: a.n })); const g = el('div', { class: 'opts' }); ids.forEach((id) => g.appendChild(optButton(what, a, id, 'opt'))); holder.appendChild(g); } };
    s.addEventListener('input', draw); draw(); body.scrollTop = sc; }
  function roomOpts(body) { const L = LAYOUT_OPTS[ST.space] || []; for (const a of L) { body.appendChild(el('div', { class: 'grp', text: a.n })); const g = el('div', { class: 'opts' }); a.opts.forEach((o) => g.appendChild(el('button', { class: 'opt word', 'aria-pressed': String(ST.sel.layout[a.id] === o.id), onclick: () => { const before = clone(ST.sel); ST.sel.layout[a.id] = o.id; Engine.show(ST.space, ST.sel, { keep: true }); commit(before); openPanel('views'); } }, [el('i', { text: o.n })]))); body.appendChild(g); } }
  function closePanel() { $('panel').classList.remove('open'); }
  /* ----- my selections: every choice with its permanent id and unit ----- */
  function selItems() { const out = []; for (const P of PARTS[ST.space]) for (const a of P.attrs) { const v = Cat.val(ST.sel, ST.space, P.id, a); if (v == null || v === 'none') continue; out.push({ part: P.id, pn: P.n, a, v, id: ST.space + '.' + P.id + '.' + a.id + '.' + v, unit: a.type === 'fin' ? (UNIT[P.id] || 'each') : 'each', tier: tierOf(v, a) }); } return out; }
  function selList(full) { const box = el('div'); let last = null; for (const it of selItems()) { if (!full && it.a !== Cat.part(ST.space, it.part).attrs[0]) continue; if (full && it.part !== last) { box.appendChild(el('div', { class: 'grp', text: it.pn })); last = it.part; } const t = thumb(it.part, it.a, it.v); if (t.word) { t.i.textContent = ''; t.i.style.background = 'var(--paper-2)'; }
      box.appendChild(el('button', { class: 'selrow', 'data-sel': it.id, onclick: () => { closePanel(); $('studio').scrollIntoView({ behavior: 'smooth' }); openTray(it.part); } }, [t.i, el('span', {}, [el('b', { text: (full ? it.a.n + ': ' : it.pn + ': ') + label(it.part, it.a, it.v) }), el('span', { text: marks(it.tier) + ' sample · per ' + it.unit + ' · measured at the visit' }), el('code', { text: it.id })])])); } return box; }
  function renderSel() { const m = $('mySel'); m.textContent = ''; m.appendChild(el('h3', { text: 'My selections', style: 'margin-bottom:8px' })); m.appendChild(selList(false)); }
  function renderLevel() { const b = $('levelBox'); b.textContent = ''; const items = selItems(), avg = items.reduce((s, i) => s + i.tier, 0) / Math.max(1, items.length), lv = avg < 1.45 ? 1 : avg < 1.95 ? 2 : 3; b.appendChild(el('p', { class: 'kicker', text: 'Whole project level (sample)' }));
    if (ST.contact && ST.contact.ok) { b.appendChild(el('div', { class: 'level', id: 'levelVal', html: '<span>' + marks(lv) + '</span><s>' + marks(3 - lv) + '</s>' })); b.appendChild(el('p', { class: 'fine', text: 'A rough level only, from sample marks. GrayCo will go over real numbers on the call.' })); }
    else { b.appendChild(el('div', { class: 'level', html: '<s>$$$</s>' })); b.appendChild(el('p', { style: 'margin-top:8px' }, [el('button', { class: 'btn sm', id: 'bLevel', text: "See my project's $ level", onclick: () => gate("see your project's $ level", renderLevel) })])); } }
  /* ----- name + phone, with a texted code (sample step in this preview) ----- */
  function modal(kids) { const m = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [el('div', { class: 'box' }, kids)]); m.addEventListener('click', (e) => { if (e.target === m) m.remove(); }); root.appendChild(m); const f = m.querySelector('input,button'); if (f) f.focus(); return m; }
  function gate(why, then, pre) {
    if (LIMIT) { modal([el('h3', { text: 'Need more rooms?' }), el('p', { style: 'margin:10px 0', text: 'You can keep looking and playing as long as you like. Saving and sharing more rooms is something we set up with you: call us any time, day or night.' }), el('a', { class: 'btn primary', href: 'tel:+19015850944', text: 'Call (901) 585-0944' })]); return; }
    if (ST.contact && ST.contact.ok) { then(); return; }
    const name = el('input', { type: 'text', autocomplete: 'name', id: 'gName', value: (pre && pre.name) || '' }), phone = el('input', { type: 'tel', autocomplete: 'tel', id: 'gPhone', value: (pre && pre.phone) || '' }), err = el('p', { class: 'fine', style: 'color:#b3261e;min-height:18px' });
    const f = el('form', { class: 'f' }, [el('h3', { text: 'One quick step' }), el('p', { style: 'margin-top:8px', text: 'To ' + why + ', tell us who you are. We text a code to confirm your number.' }), el('label', { for: 'gName', text: 'Name' }), name, el('label', { for: 'gPhone', text: 'Mobile phone' }), phone, err, el('button', { class: 'btn primary', type: 'submit', text: 'Text me a code' })]);
    const m = modal([f]); f.addEventListener('submit', (e) => { e.preventDefault(); const digits = phone.value.replace(/\D/g, ''); if (name.value.trim().length < 2) { err.textContent = 'Please add your name.'; return; } if (digits.length < 10) { err.textContent = 'Please add a mobile number with area code.'; return; }
      const code = el('input', { type: 'text', inputmode: 'numeric', maxlength: '6', class: 'code', id: 'gCode', 'aria-label': 'Code' }), e2 = el('p', { class: 'fine', style: 'color:#b3261e;min-height:18px' }), f2 = el('form', { class: 'f' }, [el('h3', { text: 'Enter your code' }), el('p', { class: 'note', text: 'Sample: nothing was sent. In this preview any 6 digits work.' }), el('label', { for: 'gCode', text: '6-digit code' }), code, e2, el('button', { class: 'btn primary', type: 'submit', text: 'Confirm' })]);
      m.firstChild.textContent = ''; m.firstChild.appendChild(f2); code.focus(); f2.addEventListener('submit', (ev) => { ev.preventDefault(); if (!/^\d{6}$/.test(code.value)) { e2.textContent = 'Type the 6 digits.'; return; } ST.contact = { name: name.value.trim(), phone: digits, ok: true }; save(); m.remove(); renderLevel(); then(); }); }); }
  function sendForm() { const f = $('sendForm'); f.textContent = ''; const c = ST.contact || {}, I = (id, type, lab, ac, val) => [el('label', { for: id, text: lab }), el('input', { id, type, autocomplete: ac, value: val || '' })];
    const start = el('select', { id: 'fStart' }, ['Now', '1–3 months', 'Later', 'Just looking'].map((t) => el('option', { text: t }))), bud = el('select', { id: 'fBudget' }, ['Not sure', '$', '$$', '$$$'].map((t) => el('option', { text: t }))), ck = el('input', { type: 'checkbox', id: 'fTexts' }), err = el('p', { class: 'fine', id: 'fErr', style: 'color:#b3261e;min-height:18px' });
    [].concat(I('fName', 'text', 'Name', 'name', c.name), I('fPhone', 'tel', 'Phone', 'tel', c.phone), I('fEmail', 'email', 'E-mail', 'email'), [el('label', { for: 'fStart', text: 'When do you want to start?' }), start, el('label', { for: 'fBudget', text: 'Budget level (optional)' }), bud, el('label', { class: 'ck', for: 'fTexts' }, [ck, el('span', { text: 'Yes, GrayCo may text me about my project. Message and data rates may apply. Reply STOP to stop.' })]), err, el('button', { class: 'btn primary', type: 'submit', text: 'Send my design' }), el('p', { class: 'fine', style: 'margin-top:10px', text: 'Preview: this form does not send anything yet.' })]).forEach((n) => f.appendChild(n));
    f.onsubmit = (e) => { e.preventDefault(); const name = $('fName').value.trim(), ph = $('fPhone').value.replace(/\D/g, ''), em = $('fEmail').value.trim(); if (name.length < 2) { err.textContent = 'Please add your name.'; return; } if (ph.length < 10 && !/^\S+@\S+\.\S+$/.test(em)) { err.textContent = 'Please add a phone number or an e-mail.'; return; } err.textContent = '';
      const done = () => { f.textContent = ''; f.appendChild(el('div', { id: 'thanks' }, [el('h3', { text: 'Thank you, ' + name.split(' ')[0] + '.' }), el('p', { style: 'margin:10px 0', text: 'Someone from GrayCo will call you to go over your design, and a text with the link to your portal is on its way.' }), el('p', { class: 'note', text: 'Sample: nothing was sent. This is a preview of the page.' }), el('p', { style: 'margin-top:14px' }, [el('button', { class: 'btn sm', type: 'button', text: 'Keep designing', onclick: () => { sendForm(); $('studio').scrollIntoView({ behavior: 'smooth' }); } })])])); };
      if (ph.length >= 10) gate('send your design', done, { name, phone: $('fPhone').value }); else done(); }; }
  /* ----- helper: words to changes, by plain local rules. A server helper can replace reply() later; it may only return catalog ids. ----- */
  const Helper = { rules: [
    { re: /\b(price|cost|how much|quote|estimate|budget|cheap|afford|how long|timeline|when can|schedule|warrant|guarantee|promise|financ)/i, handoff: true },
    { re: /\b(bright|lighter|light and|airy|bigger|open)/i, why: 'Lighter walls and cabinets bounce more daylight around.', k: { cabinets: { finish: 'c_white' }, wall: { color: 'p_white' }, counter: { material: 's_quartz' } }, b: { wall: { color: 'p_white' }, walltile: { tile: 't_white' }, vanity: { finish: 'w_whiteoak' }, top: { material: 's_quartz' } } },
    { re: /\b(dark|moody|dramatic|cozy|bold)/i, why: 'Deeper colours and warm metal make it feel richer.', k: { cabinets: { finish: 'c_char', metal: 'm_brass' }, counter: { material: 's_soap' }, wall: { color: 'p_greige' } }, b: { wall: { color: 'p_char' }, walltile: { tile: 't_blackg' }, faucet: { finish: 'm_brass' }, top: { material: 's_nero' } } },
    { re: /\b(kid|child|dog|cat|pet|mess|durable|tough|easy to clean|low maintenance|busy)/i, why: 'Quartz tops, wipe-clean fronts and a forgiving floor stand up to daily life.', k: { counter: { material: 's_quartz' }, cabinets: { door: 'slab' }, backsplash: { tile: 'slab' }, floor: { material: 'f_hickory' } }, b: { top: { material: 's_quartz' }, floor: { tile: 't_slate' }, shower: { frame: 'framed' }, walltile: { shape: 'large' } } },
    { re: /\b(warm|wood|natural|earthy|organic)/i, why: 'Natural oak and soft stone warm the room up.', k: { cabinets: { finish: 'w_oak' }, floor: { material: 'f_whiteoak' }, wall: { color: 'p_linen' } }, b: { vanity: { finish: 'w_oak' }, wall: { color: 'p_linen' }, floor: { tile: 't_sand' } } },
    { re: /\b(modern|clean|sleek|simple|minimal)/i, why: 'Flat fronts and slim hardware keep the lines clean.', k: { cabinets: { door: 'slab', pull: 'edge' }, faucet: { model: 'square' }, hood: { model: 'box' } }, b: { vanity: { door: 'slab', pull: 'edge', model: 'floating' }, faucet: { model: 'tall' }, mirror: { model: 'pill' } } },
    { re: /\b(classic|traditional|timeless|shaker|farmhouse)/i, why: 'Shaker doors and a classic tile never go out of style.', k: { cabinets: { door: 'shaker', pull: 'cup' }, backsplash: { tile: 't_white', shape: 'subway', layout: 'brick' }, sink: { model: 'apron' } }, b: { vanity: { door: 'shaker', model: 'furniture', pull: 'knob' }, walltile: { tile: 't_white', shape: 'subway', layout: 'brick' }, faucet: { model: 'wide' } } },
    { re: /\b(gold|brass)/i, why: 'Brass on the hardware, faucet and lights.', k: { cabinets: { metal: 'm_brass' }, faucet: { finish: 'm_brass' }, lights: { finish: 'm_brass' } }, b: { vanity: { metal: 'm_brass' }, faucet: { finish: 'm_brass' }, lights: { finish: 'm_brass' }, mirror: { frame: 'm_brass' } } },
    { re: /\b(black hardware|matte black|black fixtures)/i, why: 'Matte black on the hardware, faucet and lights.', k: { cabinets: { metal: 'm_black' }, faucet: { finish: 'm_black' }, lights: { finish: 'm_black' } }, b: { vanity: { metal: 'm_black' }, faucet: { finish: 'm_black' }, lights: { finish: 'm_black' }, mirror: { frame: 'm_black' } } },
    { re: /\b(blue|navy)/i, why: 'A deep blue on the cabinets, kept calm with white stone.', k: { cabinets: { finish: 'c_midnight' }, counter: { material: 's_veined' } }, b: { vanity: { finish: 'c_midnight' }, walltile: { tile: 't_ink' } } },
    { re: /\b(green|sage)/i, why: 'A soft green on the cabinets with warm metal.', k: { cabinets: { finish: 'c_sage', metal: 'm_brass' } }, b: { vanity: { finish: 'c_sage' }, walltile: { tile: 't_sage' } } },
    { re: /\b(marble|stone|luxur|fancy|elegant|high.end)/i, why: 'Veined marble on the tops lifts the whole room.', k: { counter: { material: 's_calacatta' }, backsplash: { tile: 'slab' } }, b: { top: { material: 's_carrara' }, floor: { tile: 't_marble' } } }
  ],
    reply(text, space) { const hit = this.rules.filter((r) => r.re.test(text)); if (!hit.length) return { unsure: true }; if (hit.some((r) => r.handoff)) return { handoff: true }; const ch = {}, why = []; hit.forEach((r) => { const set = space === 'kitchen' ? r.k : r.b; for (const p in set) ch[p] = Object.assign(ch[p] || {}, set[p]); why.push(r.why); }); return { changes: ch, why: why[0] }; } };
  function applyChanges(ch) { const before = clone(ST.sel); let n = 0, rebuild = false; for (const p in ch) { const P = Cat.part(ST.space, p); if (!P) continue; for (const at in ch[p]) { const a = P.attrs.find((x) => x.id === at); if (!a || !a.opts.some((o) => (o.id || o) === ch[p][at]) || Cat.val(ST.sel, ST.space, p, a) === ch[p][at]) continue; Cat.set(ST.sel, p, a, ch[p][at]); n++; if (needsRebuild(a)) rebuild = true; } } if (!n) return 0; if (rebuild) Engine.show(ST.space, ST.sel, { keep: true }); else Engine.apply(ST.sel); commit(before); return n; }
  function say(kids) { const s = $('say'); s.textContent = ''; [].concat(kids).forEach((k) => s.appendChild(typeof k === 'string' ? el('p', { text: k }) : k)); s.hidden = false; }
  function helperGo(text) { closeTray(); const r = Helper.reply(text, ST.space);
    if (r.handoff) { say(['GrayCo will go over price, timing and the details with you on a call. Want to send us this design?', el('div', { class: 'row' }, [el('button', { class: 'btn sm primary', text: 'Send my design', onclick: () => { $('say').hidden = true; $('send').scrollIntoView({ behavior: 'smooth' }); } }), el('a', { class: 'btn sm', href: 'tel:+19015850944', text: 'Call us' })])]); return; }
    if (r.unsure) { const d = el('div', { class: 'dirs' }); listFor(ST.space).filter((s) => s.id !== ST.style).slice(0, 3).forEach((s) => { const b = el('button', { onclick: () => { $('say').hidden = true; openStyle(ST.space, s.id); } }, [board(ST.space, s), el('span', { text: s.n })]); b.firstChild.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);height:44px'; d.appendChild(b); }); say(['Not sure what you mean yet. Here are three different directions to try:', d]); return; }
    const n = applyChanges(r.changes); say([n ? r.why : 'Your room already has that.', el('div', { class: 'row' }, n ? [el('button', { class: 'btn sm', id: 'sayUndo', text: 'Undo', onclick: () => { undo(); $('say').hidden = true; } }), el('button', { class: 'btn sm', text: 'OK', onclick: () => { $('say').hidden = true; } })] : [el('button', { class: 'btn sm', text: 'OK', onclick: () => { $('say').hidden = true; } })])]); }
  /* ----- product list on the page ----- */
  function renderCat() { const selp = $('catPart'), keep = selp.value; selp.textContent = ''; selp.appendChild(el('option', { value: '', text: 'All sections' })); PARTS[ST.space].forEach((P) => selp.appendChild(el('option', { value: P.id, text: P.n }))); selp.value = keep && Cat.part(ST.space, keep) ? keep : ''; drawCat(); }
  function drawCat() { const g = $('catGrid'), t = $('catQ').value.trim().toLowerCase(), pf = $('catPart').value; g.textContent = ''; let n = 0; for (const P of PARTS[ST.space]) { if (pf && P.id !== pf) continue; for (const a of P.attrs) for (const o of a.opts) { const id = o.id || o; if (id === 'none') continue; const txt = (P.n + ' ' + a.n + ' ' + nameOf(a, id) + ' ' + descOf(a, id)).toLowerCase(); if (t && txt.indexOf(t) < 0) continue; if (++n > 90) continue; const b = optButton(P.id, a, id, 'opt'); b.querySelector('em').textContent = P.n + ' · ' + marks(tierOf(id, a)); b.addEventListener('click', () => { $('studio').scrollIntoView({ behavior: 'smooth' }); Engine.flash(P.id, true); }); g.appendChild(b); } } if (!n) g.appendChild(el('p', { text: 'Nothing matches that yet. Tell us what you are looking for when you send your design.' })); else if (n > 90) g.appendChild(el('p', { class: 'fine', text: 'Showing the first 90 of ' + n + '. Search or pick a section to narrow it down.' })); }
  /* ----- pictures with the GrayCo mark ----- */
  function stamped(url, cb) { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const lg = new Image(); lg.onload = () => { const h = Math.round(c.height * 0.07), w = Math.round(h * lg.width / lg.height); x.globalAlpha = 0.92; x.drawImage(lg, c.width - w - 20, c.height - h - 34, w, h); x.globalAlpha = 1; x.font = '600 ' + Math.round(c.height * 0.02) + 'px "IBM Plex Mono", monospace'; x.fillStyle = '#fff'; x.textAlign = 'right'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 6; x.fillText('grayco-cs.com', c.width - 20, c.height - 14); cb(c); }; lg.src = 'assets/lg-white.png'; }; im.src = url; }
  function download(canvas, name) { canvas.toBlob((b) => { const a = el('a', { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); a.remove(); window.__gcLastDownload = { name, size: b.size }; }, 'image/jpeg', 0.92); }
  /* ----- start ----- */
  function init(ok) {
    styles = mergeStyles(STYLES, typeof GC_STYLE_DATA !== 'undefined' ? GC_STYLE_DATA : []); const saved = Store.load();
    if (saved && saved.sel && PARTS[saved.space] && saved.space !== 'outdoor') { ST.space = saved.space; ST.style = saved.style; ST.sel = saved.sel; ST.contact = saved.contact || null; } else { ST.space = 'kitchen'; ST.style = FIRST.kitchen; ST.sel = Cat.styleSel('kitchen', ST.style); }
    if (q.get('space') && PARTS[q.get('space')]) { ST.space = q.get('space'); ST.style = q.get('style') || FIRST[ST.space] || 'scandi'; ST.sel = Cat.styleSel(ST.space, ST.style); }
    ST.sel._space = ST.space; ST.pickSpace = ST.space; renderGallery(); sendForm(); renderCat(); refresh();
    $('seeAll').onclick = () => { showAll = true; renderGallery(); }; $('catQ').addEventListener('input', drawCat); $('catPart').addEventListener('change', drawCat);
    if (!ok) { $('studio').appendChild(el('div', { class: 'nogl' }, [el('div', {}, [el('h3', { text: 'The 3D room needs a newer browser', style: 'color:#fff' }), el('p', { style: 'margin-top:10px', text: 'You can still browse the styles and products, or call us and we will walk you through it.' })])])); return; }
    Engine.setVeil($('veil')); Engine.show(ST.space, ST.sel); ready = true;
    Engine.on('pick', (part) => { $('say').hidden = true; if (!part || part === '_') { closeTray(); return; } if (!Cat.part(ST.space, part)) { closeTray(); return; } guideI = GUIDE[ST.space].indexOf(part); openTray(part); refresh(); });
    Engine.on('hover', (part) => { $('gl').style.cursor = part && part !== '_' && Cat.part(ST.space, part) ? 'pointer' : 'grab'; if (!curPart) Engine.flash(part && Cat.part(ST.space, part) ? part : null); });
    Engine.on('touch', () => { if (Engine.tracing) Engine.stopTrace(); }); Engine.on('settled', placeTray); Engine.on('mode', (m) => { $('bWalk').setAttribute('aria-pressed', String(m === 'walk')); $('bWalk').textContent = m === 'walk' ? 'Look around' : 'Walk'; });
    $('bUndo').onclick = undo; $('bRedo').onclick = redoDo; $('bStyle').onclick = () => openPanel('styles'); $('bList').onclick = () => openPanel('sel'); $('bViews').onclick = () => openPanel('views'); $('panelX').onclick = closePanel;
    $('bWalk').onclick = () => { closeTray(); Engine.setMode(Engine.mode === 'walk' ? 'orbit' : 'walk'); if (Engine.mode === 'walk') { $('hint').textContent = 'Drag to look. Tap the floor to walk there.'; $('hint').style.opacity = '1'; setTimeout(() => { $('hint').style.opacity = '0'; }, 4000); } };
    $('eve').addEventListener('input', (e) => Engine.setEve(e.target.value / 100));
    $('bFull').onclick = () => { const s = $('studio'); if (document.fullscreenElement) document.exitFullscreen(); else if (s.requestFullscreen) s.requestFullscreen().catch(() => {}); };
    $('bNext').onclick = () => { const g = GUIDE[ST.space]; if (!g.length) return; guideI = (guideI + 1) % g.length; openTray(g[guideI]); refresh(); };
    $('bPhoto').onclick = () => gate('save a picture of your design', () => { closeTray(); stamped(Engine.snapshot(1920, 1200), (c) => download(c, 'grayco-design.jpg')); });
    $('helper').addEventListener('submit', (e) => { e.preventDefault(); const v = $('helperIn').value.trim(); if (v) helperGo(v); $('helperIn').value = ''; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeTray(); closePanel(); $('say').hidden = true; } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redoDo(); else undo(); } });
    if (window.IntersectionObserver) new IntersectionObserver((es) => { const r = es[0].intersectionRatio; Engine.setVisible(r > 0.02); root.classList.toggle('is-designing', r > 0.9); if (r > 0.9) Engine.resize(); }, { threshold: [0, 0.02, 0.5, 0.9, 1] }).observe($('studio'));
    window.addEventListener('resize', placeTray);
  }
  return { init, get state() { return ST; }, openStyle, openTray, closeTray, helperGo, Helper, stamped, download, gate, rgbOf, listFor, get styles() { return styles; }, selItems, tierOf };
})();

// ---- main.js
(async function () {
  const q = new URLSearchParams(location.search), bare = q.get('bare') === '1';
  if (bare) document.getElementById('gcds').classList.add('is-designing'); // tools: the room only, no page chrome
  const ok = await Engine.init(document.getElementById('gl'));
  window.__gc = { Engine, Cat, Mat, STYLES, PARTS, FIN, UI, Photo, PhotoCore, ok };
  if (bare) { document.querySelectorAll('.gcds > *:not(main), .gcds main > *:not(.studio), .studio .hud, .studio .hint, .studio .mark').forEach((n) => { n.style.display = 'none'; }); document.getElementById('studio').style.cssText = 'position:fixed;inset:0;height:auto';
    if (!ok) return; const space = q.get('space') || 'kitchen', sel = Cat.styleSel(space, q.get('style') || 'scandi'); sel._space = space; if (q.get('shape')) sel.layout.shape = q.get('shape'); Engine.setEve(parseFloat(q.get('eve') || '0')); Engine.resize(); Engine.show(space, sel); }
  else { UI.init(ok); Photo.init(); if (ok && q.get('eve')) { Engine.setEve(parseFloat(q.get('eve'))); document.getElementById('eve').value = String(parseFloat(q.get('eve')) * 100); } }
  if (ok) { await Engine.ready(); Engine.invalidate(); }
  window.__gc.done = true;
})();

})();