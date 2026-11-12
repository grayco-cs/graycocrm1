// Surfaces for the 3D view: wood planks, tile, carpet, concrete, brick, stone, lap siding, board & batten,
// shingles, metal panels, clay tile, slate, grass, mulch, rock, pavers, decking, stucco and paint.
// Each is drawn once on a canvas in the product's own color (so every color in the catalog gets a real-looking
// surface without a picture) and repeats across the model at true scale. A picture uploaded in the catalog wins.

const cache = new Map();

export function shade(hex, k) {
  const n = parseInt(String(hex || '#999999').replace('#', ''), 16); if (!isFinite(n)) return hex;
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}
function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) ^ Math.imul(h ^ (h >>> 13), 3266489917)) >>> 0) / 4294967296; }

// What kind of surface a product is, from its category, material and name.
export function surfaceKind(p) {
  if (!p) return 'plain';
  if (p.pool) return 'water';
  if (p.pattern && PATTERN_SPEC[p.pattern]) return p.pattern;
  const n = `${p.name} ${p.material || ''} ${p.finish || ''}`.toLowerCase(), c = p.category;
  if (c === 'roofing') {
    if (/standing seam|metal|r-panel|5v/.test(n)) return 'roofmetal';
    if (/clay|spanish|concrete tile/.test(n)) return 'rooftile';
    if (/slate/.test(n)) return 'slate';
    if (/shake/.test(n)) return 'shake';
    if (/tpo|epdm|modified|bitumen|coating/.test(n)) return 'membrane';
    return 'shingle';
  }
  if (c === 'masonry') return /stone|rock|ledge|field|limestone|castle|rubble/.test(n) ? 'stone' : /block|cmu|split/.test(n) ? 'block' : 'brick';
  if (c === 'siding') {
    if (/board & batten|board and batten|batten/.test(n)) return 'batten';
    if (/shingle|shake/.test(n)) return 'shake';
    if (/stucco|eifs/.test(n)) return 'stucco';
    if (/metal|panel/.test(n)) return 'metalwall';
    return 'lap';
  }
  if (c === 'landscape') return /sod|grass|turf|seed/.test(n) ? 'grass' : /mulch|straw|soil|fabric/.test(n) ? 'mulch' : 'rock';
  if (c === 'hardscape') return /paver|brick/.test(n) ? 'pavers' : /flagstone|travertine/.test(n) ? 'flagstone' : /asphalt/.test(n) ? 'asphalt' : /gravel/.test(n) ? 'rock' : 'concrete';
  if (c === 'outdoor' && p.kind === 'floor') return 'deck';
  if (c === 'flooring' || c === 'commercial' && p.kind === 'floor') {
    if (/carpet|berber|frieze|plush/.test(n)) return 'carpet';
    if (/tile|marble|travertine|slate|ceramic|porcelain|saltillo|mosaic|vct/.test(n)) return /hex/.test(n) ? 'hex' : 'tile';
    if (/concrete|epoxy|rubber/.test(n)) return 'concrete';
    return 'wood';
  }
  if (c === 'countertop') return /granite|marble|quartz|quartzite/.test(n) ? 'stoneSlab' : /butcher/.test(n) ? 'wood' : 'plain';
  if (c === 'paint' && /shiplap|beadboard/.test(n)) return 'lap';
  if (c === 'paint') return 'paint';   // eggshell: a soft, slightly uneven painted wall (not flat CG)
  return 'plain';
}

// Real-world size (feet) of one tile of the texture, and how shiny the surface is.
const SPEC = {
  wood: [4, 0.5], tile: [4, 0.28], hex: [2, 0.25], carpet: [2, 1], concrete: [8, 0.45], brick: [4, 0.95], block: [8, 0.9], stone: [6, 0.95],
  lap: [4, 0.75], batten: [4, 0.75], shake: [4, 0.9], stucco: [6, 0.95], metalwall: [4, 0.4], shingle: [4, 0.95], roofmetal: [4, 0.35],
  rooftile: [4, 0.6], slate: [4, 0.7], membrane: [8, 0.8], grass: [6, 1], mulch: [4, 1], rock: [3, 0.9], pavers: [4, 0.85], flagstone: [6, 0.8],
  asphalt: [8, 0.95], deck: [4, 0.6], stoneSlab: [6, 0.18], paint: [6, 0.9], plain: [8, 0.85],
};
// Patterns named by a product's `pattern` (stamped concrete, pavers, stone, panels): [span ft, roughness]
const PATTERN_SPEC = {
  fcpanel: [8, 0.7], 'stamp-ashlar': [8, 0.75], 'stamp-cobble': [6, 0.8], 'stamp-fan': [8, 0.8], 'stamp-herring': [4, 0.8], 'stamp-random': [8, 0.75], 'stamp-plank': [8, 0.75],
  colored: [8, 0.6], broom: [10, 0.85], aggregate: [4, 0.9], 'paver-runbond': [4, 0.85], 'paver-herring45': [4, 0.85], 'paver-herring90': [4, 0.85], 'paver-basket': [4, 0.85],
  'paver-circle': [12, 0.85], 'paver-ipattern': [4, 0.85], travertine: [8, 0.55], bluestone: [8, 0.7], flag: [8, 0.8], gravel: [3, 1], dg: [4, 1], turf: [4, 0.9],
  ledge: [6, 0.95], field: [6, 0.95], river: [4, 0.9], water: [12, 0.05],
};
Object.assign(SPEC, PATTERN_SPEC);

// How deep each surface's texture reads in the light (bump), 0 = flat.
const BUMP = { wood: 1.2, deck: 2, tile: 1.6, hex: 1.6, carpet: 1.4, brick: 2.4, block: 2.2, stone: 2.6, flagstone: 2, lap: 1.8, batten: 1.8, shake: 2, stucco: 1.6,
  shingle: 1.8, slate: 1.6, rooftile: 2.2, pavers: 2, paint: 0.15, concrete: 0.6, mulch: 1.5, rock: 2, grass: 1 };
export function surfaceBump(kind) { return BUMP[kind] || 0; }
export function surfaceSpec(kind) { const s = SPEC[kind] || SPEC.plain; return { span: s[0], roughness: s[1], metal: kind === 'roofmetal' || kind === 'metalwall' ? 0.55 : 0 }; }

function speckle(x, w, h, base, amount, count, r) {
  for (let i = 0; i < count; i++) { x.fillStyle = shade(base, 1 + (r() - 0.5) * amount); x.globalAlpha = 0.5; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  x.globalAlpha = 1;
}

// Draw a surface. Returns a canvas (512 px square = SPEC span feet).
export function surfaceCanvas(kind, color, seed = '', color2 = '') {
  const key = kind + '|' + color + '|' + seed + '|' + color2;
  if (cache.has(key)) return cache.get(key);
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), r = rng(key), px = S / surfaceSpec(kind).span;   // pixels per foot
  x.fillStyle = color; x.fillRect(0, 0, S, S);
  const lines = (col, a, w) => { x.strokeStyle = col; x.globalAlpha = a; x.lineWidth = w; };
  switch (kind) {
    case 'wood': case 'deck': {
      const bw = (kind === 'deck' ? 0.46 : 0.5) * px, rows = Math.round(S / bw);
      for (let i = 0; i < rows; i++) {
        let xx = -r() * 3 * px;
        while (xx < S) {
          const len = (2 + r() * 4) * px;
          x.globalAlpha = 1; x.fillStyle = shade(color, 0.86 + r() * 0.26); x.fillRect(xx, i * bw, len, bw);
          lines(shade(color, 0.7), 0.35, 1);   // grain
          for (let g = 0; g < 5; g++) { const yy = i * bw + r() * bw; x.beginPath(); x.moveTo(xx, yy); for (let s = 0; s <= 8; s++) x.lineTo(xx + (len * s) / 8, yy + Math.sin(s * 1.3 + r() * 6) * 1.6); x.stroke(); }
          lines(shade(color, 0.45), 0.8, kind === 'deck' ? 3 : 1.4); x.beginPath(); x.moveTo(xx, i * bw); x.lineTo(xx, (i + 1) * bw); x.stroke();
          xx += len;
        }
        lines(shade(color, 0.45), 0.85, kind === 'deck' ? 4 : 1.5); x.beginPath(); x.moveTo(0, i * bw); x.lineTo(S, i * bw); x.stroke();
      }
      break;
    }
    case 'tile': case 'pavers': {
      const tw = (kind === 'pavers' ? 0.75 : 1) * px, th = (kind === 'pavers' ? 0.5 : 1) * px, grout = kind === 'pavers' ? 3 : 2.5;
      x.fillStyle = shade(color, kind === 'pavers' ? 0.6 : 0.8); x.fillRect(0, 0, S, S);   // grout
      for (let row = 0; row * th < S; row++) for (let col = -1; col * tw < S; col++) {
        const off = kind === 'pavers' && row % 2 ? tw / 2 : 0;
        x.globalAlpha = 1; x.fillStyle = shade(color, 0.92 + r() * 0.16); x.fillRect(col * tw + off + grout / 2, row * th + grout / 2, tw - grout, th - grout);
      }
      speckle(x, S, S, color, 0.3, 1500, r);
      break;
    }
    case 'hex': {
      const R = 0.12 * px, hgt = Math.sqrt(3) * R;
      x.fillStyle = shade(color, 0.7); x.fillRect(0, 0, S, S);
      for (let row = -1; row * hgt < S + hgt; row++) for (let col = -1; col * 1.5 * R < S + R; col++) {
        const cx = col * 1.5 * R, cy = row * hgt + (col % 2 ? hgt / 2 : 0);
        x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k; x.lineTo(cx + Math.cos(a) * (R - 1.2), cy + Math.sin(a) * (R - 1.2)); } x.closePath();
        x.fillStyle = shade(color, 0.95 + r() * 0.1); x.fill();
      }
      break;
    }
    case 'carpet': case 'stucco': case 'membrane': case 'asphalt': speckle(x, S, S, color, kind === 'asphalt' ? 0.6 : 0.35, kind === 'carpet' ? 26000 : 14000, r); break;
    case 'concrete': case 'stoneSlab': {
      for (let i = 0; i < (kind === 'stoneSlab' ? 60 : 40); i++) { const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 30 + r() * 120); g.addColorStop(0, shade(color, 0.86 + r() * 0.28)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = 0.5; x.fillStyle = g; x.fillRect(0, 0, S, S); }
      x.globalAlpha = 1; speckle(x, S, S, color, 0.5, 4000, r);
      if (kind === 'stoneSlab') { lines(shade(color, 0.6), 0.25, 1.2); for (let v = 0; v < 6; v++) { x.beginPath(); let px0 = r() * S, py0 = r() * S; x.moveTo(px0, py0); for (let s = 0; s < 10; s++) { px0 += (r() - 0.3) * 60; py0 += (r() - 0.5) * 50; x.lineTo(px0, py0); } x.stroke(); } }
      break;
    }
    case 'brick': case 'block': {
      const bw = (kind === 'block' ? 1.333 : 0.667) * px, bh = (kind === 'block' ? 0.667 : 0.222) * px, m = kind === 'block' ? 3 : 2.5;
      x.fillStyle = shade(color, kind === 'block' ? 0.8 : 1.45); x.fillRect(0, 0, S, S);   // mortar
      for (let row = 0; row * bh < S; row++) for (let col = -1; col * bw < S; col++) {
        const off = row % 2 ? bw / 2 : 0;
        x.fillStyle = shade(color, 0.8 + r() * 0.35); x.fillRect(col * bw + off + m / 2, row * bh + m / 2, bw - m, bh - m);
      }
      speckle(x, S, S, color, 0.6, 5000, r);
      break;
    }
    case 'stone': case 'flagstone': {
      x.fillStyle = shade(color, kind === 'flagstone' ? 0.7 : 0.6); x.fillRect(0, 0, S, S);
      let yy = 0;
      while (yy < S) { const h = (0.25 + r() * 0.45) * px; let xx = -r() * px; while (xx < S) { const w = (0.5 + r() * 1.3) * px; x.fillStyle = shade(color, 0.75 + r() * 0.5); x.beginPath(); x.roundRect ? x.roundRect(xx + 2, yy + 2, w - 4, h - 4, 6) : x.rect(xx + 2, yy + 2, w - 4, h - 4); x.fill(); xx += w; } yy += h; }
      speckle(x, S, S, color, 0.5, 4000, r);
      break;
    }
    case 'lap': case 'batten': case 'metalwall': case 'roofmetal': {
      const vertical = kind !== 'lap', gap = (kind === 'lap' ? 0.583 : kind === 'batten' ? 1.333 : kind === 'metalwall' ? 1 : 1.333) * px;
      for (let k = 0; k * gap < S; k++) {
        const g = vertical ? x.createLinearGradient(k * gap, 0, (k + 1) * gap, 0) : x.createLinearGradient(0, k * gap, 0, (k + 1) * gap);
        g.addColorStop(0, shade(color, kind === 'lap' ? 0.78 : 1.12)); g.addColorStop(0.15, shade(color, 1.02)); g.addColorStop(1, shade(color, 0.96));
        x.fillStyle = g; vertical ? x.fillRect(k * gap, 0, gap, S) : x.fillRect(0, k * gap, S, gap);
        if (vertical) { x.fillStyle = shade(color, kind === 'batten' ? 1.1 : 0.75); x.fillRect(k * gap, 0, kind === 'batten' ? 0.2 * px : 3, S); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(k * gap + (kind === 'batten' ? 0.2 * px : 3), 0, 2, S); }
      }
      if (kind === 'lap' || kind === 'batten') speckle(x, S, S, color, 0.15, 3000, r);
      break;
    }
    case 'shingle': case 'shake': case 'slate': case 'rooftile': {
      const rowH = (kind === 'shingle' ? 0.47 : kind === 'rooftile' ? 0.9 : 0.6) * px;
      for (let row = 0; row * rowH < S; row++) {
        let xx = -(row % 2) * rowH * 0.6;
        while (xx < S) {
          const w = (kind === 'shingle' ? 0.6 + r() * 0.9 : kind === 'rooftile' ? 0.75 : 0.45 + r() * 0.5) * px;
          if (kind === 'rooftile') { const g = x.createLinearGradient(xx, 0, xx + w, 0); g.addColorStop(0, shade(color, 0.7)); g.addColorStop(0.5, shade(color, 1.18)); g.addColorStop(1, shade(color, 0.7)); x.fillStyle = g; }
          else x.fillStyle = shade(color, 0.78 + r() * 0.4);
          x.fillRect(xx + 1, row * rowH, w - 2, rowH - 1);
          x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(xx, row * rowH + rowH - 3, w, 3);   // shadow line under each course
          xx += w;
        }
      }
      speckle(x, S, S, color, kind === 'shingle' ? 0.9 : 0.4, kind === 'shingle' ? 22000 : 6000, r);
      break;
    }
    case 'grass': {
      for (let i = 0; i < 26000; i++) { x.strokeStyle = shade(color, 0.7 + r() * 0.6); x.globalAlpha = 0.6; x.lineWidth = 1; const xx = r() * S, yy = r() * S; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (r() - 0.5) * 3, yy - 3 - r() * 4); x.stroke(); }
      x.globalAlpha = 1; break;
    }
    case 'mulch': case 'rock': {
      for (let i = 0; i < (kind === 'rock' ? 2600 : 9000); i++) {
        x.fillStyle = shade(color, 0.6 + r() * 0.8); x.globalAlpha = 0.9; x.beginPath();
        if (kind === 'rock') x.ellipse(r() * S, r() * S, 2 + r() * 6, 2 + r() * 5, r() * 3, 0, 7); else x.ellipse(r() * S, r() * S, 1 + r() * 5, 0.6 + r() * 1.6, r() * 3, 0, 7);
        x.fill();
      }
      x.globalAlpha = 1; break;
    }
    case 'paint': {   // eggshell: a barely-there stipple, the color stays true
      for (let i = 0; i < 16000; i++) { x.fillStyle = shade(color, 0.985 + r() * 0.03); x.globalAlpha = 0.6; x.fillRect(r() * S, r() * S, 1 + r(), 1 + r()); }
      x.globalAlpha = 1;
      break;
    }
    default:
      if (PATTERN_SPEC[kind]) drawPattern(x, kind, color, color2 || shade(color, 0.45), S, px, r);
      else speckle(x, S, S, color, 0.06, 4000, r);
  }
  x.globalAlpha = 1;
  cache.set(key, c);
  return c;
}

// ---------- patterns (stamped concrete, pavers, stone, panels, water) ----------
function stoneFill(x, pts, color, r, vary = 0.22) {
  x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
  x.fillStyle = shade(color, 1 - vary / 2 + r() * vary); x.fill();
}
function rrect(x, X, Y, W, H, rad, fill) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, Math.max(1, W), Math.max(1, H), rad); else x.rect(X, Y, W, H); x.fillStyle = fill; x.fill(); }
// Sizes are in feet × px. Joints: the background is filled with the joint color first.
function drawPattern(x, kind, color, color2, S, px, r) {
  const joint = c => { x.globalAlpha = 1; x.fillStyle = c; x.fillRect(0, 0, S, S); };
  const unitGrid = (uw, uh, gap, offRow, colorFn) => {
    for (let row = -1; row * uh < S + uh; row++) for (let col = -2; col * uw < S + uw; col++) {
      const off = offRow && row % 2 ? uw / 2 : 0;
      rrect(x, col * uw + off + gap / 2, row * uh + gap / 2, uw - gap, uh - gap, Math.min(4, gap * 1.4), colorFn());
    }
  };
  const tone = (c = color, v = 0.18) => () => shade(c, 1 - v / 2 + r() * v);
  // big and small stones on a module grid (ashlar slate, travertine, bluestone)
  const modules = (m, maxW, maxH, fill, gap) => {
    const n = Math.ceil(S / m), used = new Set();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (used.has(i + ',' + j)) continue;
      const w = Math.min(n - i, 1 + Math.floor(r() * maxW)), h = Math.min(n - j, 1 + Math.floor(r() * maxH));
      let ok = true; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) if (used.has((i + a) + ',' + (j + b))) ok = false;
      const W = ok ? w : 1, H = ok ? h : 1;
      for (let a = 0; a < W; a++) for (let b = 0; b < H; b++) used.add((i + a) + ',' + (j + b));
      fill(i * m + gap / 2, j * m + gap / 2, W * m - gap, H * m - gap);
    }
  };
  switch (kind) {
    case 'fcpanel': {
      joint(shade(color, 0.42));
      const pw = 4 * px, phh = 2 * px, g = 4;
      for (let row = 0; row * phh < S; row++) for (let col = -1; col * pw < S; col++) {
        const X = col * pw + (row % 2 ? pw / 2 : 0), c = shade(color, 0.93 + r() * 0.14), gr = x.createLinearGradient(X, 0, X + pw, 0);
        gr.addColorStop(0, shade(c, 1.04)); gr.addColorStop(1, shade(c, 0.97)); x.fillStyle = gr; x.fillRect(X + g / 2, row * phh + g / 2, pw - g, phh - g);
      }
      speckle(x, S, S, color, 0.12, 3000, r); break;
    }
    case 'stamp-ashlar': joint(color2); modules(1 * px, 3, 2, (X, Y, W, H) => rrect(x, X, Y, W, H, 3, shade(color, 0.86 + r() * 0.26)), 4); speckle(x, S, S, color2, 0.4, 7000, r); break;
    case 'stamp-random': joint(color2); modules(0.8 * px, 2, 2, (X, Y, W, H) => { const j = () => (r() - 0.5) * px * 0.22; stoneFill(x, [[X + j(), Y + j()], [X + W / 2 + j(), Y + j()], [X + W + j(), Y + j()], [X + W + j(), Y + H + j()], [X + j(), Y + H + j()]], color, r, 0.3); }, 5); speckle(x, S, S, color2, 0.4, 7000, r); break;
    case 'stamp-cobble': joint(color2); unitGrid(0.55 * px, 0.45 * px, 5, true, tone(color, 0.3)); speckle(x, S, S, color2, 0.4, 6000, r); break;
    case 'stamp-plank': {
      joint(color2);
      const bw = 0.5 * px;
      for (let i = 0; i * bw < S; i++) { let yy = -r() * 4 * px; while (yy < S) { const len = (3 + r() * 5) * px; rrect(x, i * bw + 2, yy + 2, bw - 4, len - 4, 2, shade(color, 0.85 + r() * 0.3)); x.strokeStyle = shade(color2, 1.2); x.globalAlpha = 0.25; for (let g = 0; g < 3; g++) { const xx = i * bw + 4 + r() * (bw - 8); x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (r() - 0.5) * 3, yy + len); x.stroke(); } x.globalAlpha = 1; yy += len; } }
      speckle(x, S, S, color2, 0.4, 4000, r); break;
    }
    case 'stamp-fan': case 'paver-circle': {
      const circ = kind === 'paver-circle';
      joint(circ ? shade(color, 0.6) : color2);
      const cw = (circ ? 0.5 : 0.4) * px, centers = [];
      if (circ) centers.push([S / 2, S / 2, S * 0.72]);
      else { const cell = 4 * px; for (let row = -1; row * cell / 2 < S + cell; row++) for (let col = -1; col * cell < S + cell; col++) centers.push([col * cell + (row % 2 ? cell / 2 : 0), row * cell / 2, cell / 2]); }
      centers.forEach(([cx, cy, R]) => {
        for (let rad = R; rad > cw * 0.6; rad -= cw) {
          const segs = Math.max(6, Math.round((Math.PI * rad) / (cw * 1.3))) * (circ ? 2 : 1), a0 = circ ? 0 : Math.PI, a1 = Math.PI * 2;
          for (let k = 0; k < segs; k++) {
            const t0 = a0 + (a1 - a0) * k / segs, t1 = a0 + (a1 - a0) * (k + 0.86) / segs;
            x.beginPath(); x.arc(cx, cy, rad - 2, t0, t1); x.arc(cx, cy, Math.max(1, rad - cw + 2), t1, t0, true); x.closePath(); x.fillStyle = shade(color, 0.85 + r() * 0.3); x.fill();
          }
        }
      });
      speckle(x, S, S, color2, 0.3, 4000, r); break;
    }
    case 'stamp-herring': case 'paver-herring45': case 'paver-herring90': {
      joint(kind === 'stamp-herring' ? color2 : shade(color, 0.55));
      const bh = 0.333 * px, bw = 2 * bh, g = 3, diag = kind === 'paver-herring45';
      x.save(); if (diag) { x.translate(S / 2, S / 2); x.rotate(Math.PI / 4); x.translate(-S, -S); }
      const N = diag ? 2 * S : S;
      // classic 90° herringbone: an L of two bricks repeated along the diagonal
      for (let k = -12; k * bh < N + 2 * bw; k++) for (let j = -12; j * bw < N + 2 * bw; j++) {
        const ox = j * bw + k * bh, oy = k * bh - j * bw + j * 2 * bh;
        rrect(x, ox + g / 2, oy + g / 2, bw - g, bh - g, 2, shade(color, 0.85 + r() * 0.3));
        rrect(x, ox + g / 2, oy + bh + g / 2, bh - g, bw - g, 2, shade(color, 0.85 + r() * 0.3));
      }
      x.restore(); speckle(x, S, S, color, 0.3, 3000, r); break;
    }
    case 'paver-runbond': joint(shade(color, 0.55)); unitGrid(0.667 * px, 0.333 * px, 3, true, () => (r() < 0.25 ? shade(color2, 0.9 + r() * 0.2) : shade(color, 0.86 + r() * 0.26))); speckle(x, S, S, color, 0.3, 3000, r); break;
    case 'paver-ipattern': joint(shade(color, 0.55)); unitGrid(0.75 * px, 0.5 * px, 4, true, () => (r() < 0.3 ? shade(color2, 0.9 + r() * 0.2) : shade(color, 0.86 + r() * 0.26))); speckle(x, S, S, color, 0.3, 3000, r); break;
    case 'paver-basket': {
      joint(shade(color, 0.55));
      const c = 0.667 * px, g = 3;
      for (let j = 0; j * c < S; j++) for (let i = 0; i * c < S; i++) for (let k = 0; k < 2; k++) {
        const fill = r() < 0.25 ? shade(color2, 0.9 + r() * 0.2) : shade(color, 0.86 + r() * 0.26);
        if ((i + j) % 2) rrect(x, i * c + k * c / 2 + g / 2, j * c + g / 2, c / 2 - g, c - g, 2, fill); else rrect(x, i * c + g / 2, j * c + k * c / 2 + g / 2, c - g, c / 2 - g, 2, fill);
      }
      speckle(x, S, S, color, 0.3, 3000, r); break;
    }
    case 'travertine': {
      joint(shade(color, 0.82));
      const cols = [color, shade(color, 1.05), shade(color, 0.93), '#d9c7a3'];
      modules(0.667 * px, 3, 2, (X, Y, W, H) => { x.fillStyle = shade(cols[Math.floor(r() * cols.length)], 0.94 + r() * 0.12); x.fillRect(X, Y, W, H); }, 3);
      for (let i = 0; i < 900; i++) { x.fillStyle = shade(color, 0.72); x.globalAlpha = 0.35; x.beginPath(); x.ellipse(r() * S, r() * S, 0.5 + r() * 3, 0.4 + r() * 1.2, 0, 0, 7); x.fill(); }
      x.globalAlpha = 1; speckle(x, S, S, color, 0.25, 4000, r); break;
    }
    case 'bluestone': {
      joint(shade(color, 0.6));
      const cols = [color, shade(color, 1.12), '#7d7487', '#8a7a62', shade(color, 0.85)], m = 2 * px;
      for (let j = 0; j * m < S; j++) for (let i = 0; i * m < S; i++) { x.fillStyle = shade(cols[Math.floor(r() * cols.length)], 0.92 + r() * 0.14); x.fillRect(i * m + 2.5, j * m + 2.5, m - 5, m - 5); }
      speckle(x, S, S, color, 0.3, 5000, r); break;
    }
    case 'ledge': {
      joint(shade(color, 0.45));
      let yy = 0;
      while (yy < S) { const hh = (0.12 + r() * 0.22) * px; let xx = -r() * px; while (xx < S) { const w = (0.8 + r() * 2.2) * px; x.fillStyle = shade(color, 0.7 + r() * 0.55); x.fillRect(xx + 1, yy + 1, w - 2, hh - 2); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(xx, yy + hh - 2, w, 2); xx += w; } yy += hh; }
      speckle(x, S, S, color, 0.4, 5000, r); break;
    }
    case 'flag': case 'field': case 'river': {
      joint(kind === 'flag' ? '#6f6a5f' : shade(color, 0.5));
      const m = (kind === 'river' ? 0.45 : kind === 'field' ? 0.8 : 1.4) * px;
      for (let j = -1; j * m < S + m; j++) for (let i = -1; i * m < S + m; i++) {
        const cx = i * m + (j % 2 ? m / 2 : 0) + (r() - 0.5) * m * 0.3, cy = j * m + (r() - 0.5) * m * 0.3, k = kind === 'flag' ? 7 : 9, pts = [];
        for (let a = 0; a < k; a++) { const t = a / k * Math.PI * 2, rr = m * (kind === 'river' ? 0.46 : 0.5) * (0.78 + r() * 0.3); pts.push([cx + Math.cos(t) * rr * (kind === 'river' ? 1.2 : 1), cy + Math.sin(t) * rr * (kind === 'river' ? 0.85 : 1)]); }
        stoneFill(x, pts, kind === 'field' && r() < 0.3 ? '#8a7f70' : color, r, 0.35);
      }
      speckle(x, S, S, color, 0.4, 5000, r); break;
    }
    case 'colored': case 'broom': case 'aggregate': {
      for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 30 + r() * 120); g.addColorStop(0, shade(color, 0.88 + r() * 0.24)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = 0.5; x.fillStyle = g; x.fillRect(0, 0, S, S); }
      x.globalAlpha = 1;
      if (kind === 'broom') { x.strokeStyle = shade(color, 0.85); x.globalAlpha = 0.25; for (let yy = 0; yy < S; yy += 2.2) { x.beginPath(); x.moveTo(0, yy); x.lineTo(S, yy + (r() - 0.5) * 2); x.stroke(); } x.globalAlpha = 1; x.fillStyle = shade(color, 0.6); x.fillRect(0, 0, S, 2); x.fillRect(0, 0, 2, S); }
      if (kind === 'aggregate') for (let i = 0; i < 9000; i++) { x.fillStyle = shade(['#8a7a68', '#b8a993', '#5f5a52', '#d4c7b1'][i % 4], 0.85 + r() * 0.3); x.beginPath(); x.ellipse(r() * S, r() * S, 1 + r() * 2.6, 1 + r() * 2, r() * 3, 0, 7); x.fill(); }
      speckle(x, S, S, color, 0.4, 4000, r); break;
    }
    case 'gravel': case 'dg': {
      for (let i = 0; i < (kind === 'gravel' ? 7000 : 26000); i++) { x.fillStyle = shade(color, 0.65 + r() * 0.7); x.beginPath(); const s2 = kind === 'gravel' ? 2 + r() * 4 : 0.6 + r() * 1.2; x.ellipse(r() * S, r() * S, s2, s2 * (0.7 + r() * 0.3), r() * 3, 0, 7); x.fill(); }
      break;
    }
    case 'turf': {
      for (let i = 0; i < 30000; i++) { x.strokeStyle = shade(color, 0.8 + r() * 0.45); x.globalAlpha = 0.7; const xx = r() * S, yy = r() * S; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (r() - 0.5) * 2, yy - 4 - r() * 3); x.stroke(); }
      x.globalAlpha = 1; break;
    }
    case 'water': {
      const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, shade(color, 1.08)); g.addColorStop(1, shade(color, 0.86)); x.fillStyle = g; x.fillRect(0, 0, S, S);
      x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 1.6;
      for (let i = 0; i < 70; i++) { x.beginPath(); let xx = r() * S, yy = r() * S; x.moveTo(xx, yy); for (let k = 0; k < 4; k++) { const nx = xx + (r() - 0.5) * 60, ny = yy + (r() - 0.5) * 60; x.quadraticCurveTo((xx + nx) / 2 + 12, (yy + ny) / 2 - 12, nx, ny); xx = nx; yy = ny; } x.stroke(); }
      break;
    }
  }
  x.globalAlpha = 1;
}
