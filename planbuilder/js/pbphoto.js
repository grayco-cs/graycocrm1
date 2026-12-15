// PBEASY — 📷 a phone PHOTO of a printed floor plan → a plan. Pure image functions (canvas-free where possible, so the
// tests run them on plain pixel arrays):
//   paperBox()     the bright paper on a darker table → its box (crop)
//   skewAngle()    the small tilt of the walls (deg), from where the ink lines up best
//   readDims()     room labels with sizes from text found on the picture: "Bedroom" + 10'6" × 12'8"
//   scaleFromRooms() feet per pixel from the labelled rooms' traced sizes (median; each one listed so the person confirms one)
// Which way is up: the words read better one way round; with no text reader we ask (four turn buttons), never guess.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** img: { width, height, data } (RGBA). → { x, y, w, h } of the paper, or the whole picture if no clear paper. */
export function paperBox(img) {
  const { width: W, height: H, data } = img, light = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < light.length; i++, j += 4) { const r = data[j], g = data[j + 1], b = data[j + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); light[i] = mx > 150 && mx - mn < 60 ? 1 : 0; }   // light and grey-ish: paper
  const span = (n, len, cnt, frac) => { let a = -1, b = -1; for (let i = 0; i < n; i++) if (cnt(i) > len * frac) { if (a < 0) a = i; b = i; } return a < 0 ? null : [a, b]; };
  let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1;
  for (let pass = 0; pass < 3; pass++) {   // rows within the columns found, then columns within those rows (the paper may fill only part of the picture)
    const ry = span(H, x1 - x0 + 1, y => { let c = 0; for (let x = x0; x <= x1; x++) c += light[y * W + x]; return c; }, 0.4); if (!ry) break; [y0, y1] = ry;
    const rx = span(W, y1 - y0 + 1, x => { let c = 0; for (let y = y0; y <= y1; y++) c += light[y * W + x]; return c; }, 0.4); if (!rx) break; [x0, x1] = rx;
  }
  const box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  if (box.w < W * 0.2 || box.h < H * 0.1) return { x: 0, y: 0, w: W, h: H };
  return box;
}

/** The tilt (degrees, −10…10) that makes the dark lines most horizontal / vertical. gray: Uint8Array (0 dark … 255 light). */
export function skewAngle(gray, W, H, dark = 110) {
  const pts = [];
  const step = Math.max(1, Math.round(Math.sqrt(W * H / 60000)));
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (gray[y * W + x] < dark) pts.push(x, y);
  if (pts.length < 40) return 0;
  const score = deg => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), bins = new Map(), bins2 = new Map();
    for (let i = 0; i < pts.length; i += 2) { const x = pts[i], y = pts[i + 1]; const ry = Math.round((-x * s + y * c) / step), rx = Math.round((x * c + y * s) / step);   /* bins one sample step wide (no aliasing at 0°) */ bins.set(ry, (bins.get(ry) || 0) + 1); bins2.set(rx, (bins2.get(rx) || 0) + 1); }
    let t = 0; bins.forEach(v => { t += v * v; }); bins2.forEach(v => { t += v * v; }); return t;
  };
  let best = 0, bs = -1;
  for (let d = -10; d <= 10; d += 0.5) { const v = score(d); if (v > bs) { bs = v; best = d; } }
  for (let d = best - 0.4; d <= best + 0.4; d += 0.1) { const v = score(d); if (v > bs) { bs = v; best = d; } }
  return Math.round(best * 10) / 10;
}

// ---------------------------------------------------------------- the words on the plan
const FT = String.raw`(\d{1,3})\s*['’′]\s*(?:-?\s*(\d{1,2}(?:\.\d)?)\s*(?:["”″]|'')?)?`;
export const DIM_PAIR = new RegExp(FT + String.raw`\s*[x×X*]\s*` + FT);
export const ROOM_WORD = /\b(master\s+)?(bed\s*room|bedroom|bath(room)?|hall(way)?|closet|kitchen|living|dining|family|office|den|laundry|utility|garage|foyer|entry|pantry|study|mud\s*room|great\s+room|bonus|wic|w\.i\.c\.)\b/i;
const ftOf = (f, i) => +f + (i ? +i / 12 : 0);
/** One length as a phone photo's text reader gives it: 10'6", 10' 6, 106" (the ' lost), 4'10", 410", 10'0". → feet or NaN. */
export function lenientFt(tok) {
  const t = String(tok || '').replace(/[°"”″]/g, '"').replace(/[’′`‘]/g, "'").replace(/\s+/g, '');
  let m = t.match(/^(\d{1,2})'(\d{1,2})?"?$/); if (m) { const i = m[2] ? +m[2] : 0; return i < 12 ? +m[1] + i / 12 : NaN; }
  m = t.match(/^(\d{3,4})"?$/); if (m) {   // the foot mark lost: the inches are the last one or two digits (under 12), feet 2–25
    const d = m[1], opts = [];
    for (const n of [1, 2]) { if (d.length - n < 1) continue; const ft = +d.slice(0, d.length - n), inch = +d.slice(d.length - n); if (inch < 12 && ft >= 2 && ft <= 25 && !(n === 2 && d[d.length - 2] === '0' && d.length === 3)) opts.push(ft + inch / 12); }
    return opts.length ? opts[0] : NaN;
  }
  m = t.match(/^(\d{1,2})'?$/); if (m) return +m[1];
  return NaN;
}
/** One label text → { a, b } feet, or null. "10'6\" x 12'8\"", "10’2” X 10’0”", "3'1\"x13'9\"", and a photo's "106\" x 128" */
export function parseDimPair(t) {
  const str = String(t || '').replace(/\s+/g, ' ');
  const m = str.match(DIM_PAIR);
  if (m) { const a = ftOf(m[1], m[2]), b = ftOf(m[3], m[4]); if (a > 0.5 && b > 0.5 && a < 200 && b < 200) return { a, b }; }
  const L = str.match(/([\d'’′°"”″`]{2,7})\s*[xX×*]\s*([\d'’′°"”″`]{2,7})/); if (!L) return null;
  const a = lenientFt(L[1]), b = lenientFt(L[2]);
  return a > 1 && b > 1 && a < 60 && b < 60 ? { a, b, lenient: true } : null;
}
/**
 * Words found on the picture ([{ text, x, y, w, h, conf }], picture pixels) → room labels with sizes:
 * [{ name, a, b, x, y, text }] — the name is the room word nearest above / beside the size.
 */
export function readDims(words) {
  const lines = groupLines(words || []), out = [];
  lines.forEach(L => {
    const d = parseDimPair(L.text); if (!d) return;
    const near = lines.filter(o => o !== L && ROOM_WORD.test(o.text)).map(o => ({ o, d: Math.hypot(o.x - L.x, o.y - L.y) })).sort((p, q) => p.d - q.d)[0];
    const own = (L.text.match(ROOM_WORD) || [])[0];
    const name = own || (near && near.d < Math.max(L.h * 6, 80) ? (near.o.text.match(ROOM_WORD) || [near.o.text])[0] : 'Room');
    out.push({ name: titleCase(name), a: d.a, b: d.b, x: L.x, y: L.y, text: L.text.trim() });
  });
  return out;
}
const titleCase = t => String(t).toLowerCase().replace(/\s+/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
/** Words → lines (same height band, left to right). */
export function groupLines(words) {
  const ws = words.filter(w => w && String(w.text || '').trim()).map(w => ({ ...w, cx: w.x + (w.w || 0) / 2, cy: w.y + (w.h || 0) / 2 })).sort((a, b) => (a.line != null && b.line != null ? (a.line - b.line || a.cx - b.cx) : (a.cy - b.cy || a.cx - b.cx)));
  const lines = [];
  ws.forEach(w => {
    const L = w.line != null ? lines.find(l => l.line === w.line && w.x - l.x1 < Math.max(40, (w.h || 10) * 4)) : lines.find(l => Math.abs(l.cy - w.cy) < Math.max(6, (w.h || 10) * 0.6) && w.x - l.x1 < Math.max(30, (w.h || 10) * 3) && w.x >= l.x0 - 4);
    if (L) { L.words.push(w); L.x1 = Math.max(L.x1, w.x + (w.w || 0)); L.text += ' ' + w.text; L.cy = (L.cy + w.cy) / 2; }
    else lines.push({ words: [w], x0: w.x, x1: w.x + (w.w || 0), cy: w.cy, text: String(w.text), h: w.h || 10, line: w.line });
  });
  lines.forEach(L => { L.x = (L.x0 + L.x1) / 2; L.y = L.cy; });
  return lines;
}

/**
 * Feet per pixel from labelled rooms. rooms: traced rooms in PIXELS [{ points }]; labels: readDims() output (pixels).
 * For each label inside a traced room: the room's sides vs the label's two sizes (long with long). → { k, each: [{ name, text, k, room }] } or null.
 */
export function scaleFromRooms(rooms, labels) {
  const each = [];
  (labels || []).forEach(l => {
    const r = (rooms || []).find(rm => inside({ x: l.x, y: l.y }, rm.points)); if (!r) return;
    const xs = r.points.map(p => p.x), ys = r.points.map(p => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (Math.abs(area(r.points)) < w * h * 0.9) return;   // only a plain rectangle tells the room's two sizes
    if (w < 8 || h < 8) return;
    const [ps, pl] = w < h ? [w, h] : [h, w], [fs, fl] = l.a < l.b ? [l.a, l.b] : [l.b, l.a];
    const k1 = fs / ps, k2 = fl / pl; if (Math.abs(k1 - k2) / Math.max(k1, k2) > 0.35) return;   // the label does not fit this room's shape
    each.push({ name: l.name, text: l.text, k: (k1 + k2) / 2, room: r, w, h });
  });
  if (!each.length) return null;
  const ks = each.map(e => e.k).sort((a, b) => a - b), k = ks[Math.floor(ks.length / 2)];
  return { k, each };
}
export function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }
export function inside(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }

/** Feet per pixel from one room the person tapped and its size they typed. */
export function scaleFromTyped(room, a, b) {
  const xs = room.points.map(p => p.x), ys = room.points.map(p => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  if (!(a > 0) || !(b > 0) || w < 4 || h < 4) return null;
  const [ps, pl] = w < h ? [w, h] : [h, w], [fs, fl] = a < b ? [a, b] : [b, a];
  return (fs / ps + fl / pl) / 2;
}

/** How sure the text reader is that the picture is upright: mean confidence of the words that look like sizes or room names. */
export function uprightScore(words) {
  const good = (words || []).filter(w => /\d['’′]|[a-z]{3,}/i.test(String(w.text || '')));
  if (!good.length) return 0;
  return good.reduce((a, w) => a + clamp(+w.conf || 0, 0, 100), 0) / good.length + Math.min(20, readDims(words).length * 5);
}

/** The room box around a label, by looking left / right / up / down to the nearest traced wall (pixels): works when the room's
 *  outline has gaps (doors, windows) the room finder can't close. segs: detectWallsInImage().segs. → { w, h } inside the walls, or null. */
export function roomBoxAt(p, segs) {
  let L = null, R = null, U = null, D = null;
  (segs || []).forEach(s => {
    const horiz = Math.abs(s.a.y - s.b.y) < Math.abs(s.a.x - s.b.x), t = (s.t || 4) / 2;
    if (horiz) { const x0 = Math.min(s.a.x, s.b.x) - 3, x1 = Math.max(s.a.x, s.b.x) + 3, y = (s.a.y + s.b.y) / 2; if (p.x < x0 || p.x > x1) return; if (y < p.y && (!U || y + t > U)) U = y + t; if (y > p.y && (!D || y - t < D)) D = y - t; }
    else { const y0 = Math.min(s.a.y, s.b.y) - 3, y1 = Math.max(s.a.y, s.b.y) + 3, x = (s.a.x + s.b.x) / 2; if (p.y < y0 || p.y > y1) return; if (x < p.x && (!L || x + t > L)) L = x + t; if (x > p.x && (!R || x - t < R)) R = x - t; }
  });
  return L != null && R != null && U != null && D != null ? { w: R - L, h: D - U, x0: L, y0: U } : null;
}
/** Feet per pixel from labels + the boxes around them (see roomBoxAt) → { k, each } or null. The label's sizes are matched to
 *  the box both ways round; the way that agrees (within 20 %) is kept; the median of the labels that agree with each other wins. */
export function scaleFromBoxes(labels, segs) {
  const each = [];
  (labels || []).forEach(l => {
    const b = roomBoxAt({ x: l.x, y: l.y }, segs); if (!b || b.w < 8 || b.h < 8) return;
    const opts = [[l.a / b.w, l.b / b.h], [l.b / b.w, l.a / b.h]].map(([k1, k2]) => ({ k: (k1 + k2) / 2, off: Math.abs(k1 - k2) / Math.max(k1, k2) })).sort((p, q) => p.off - q.off);
    if (opts[0].off > 0.2) return;
    each.push({ name: l.name, text: l.text, k: opts[0].k, w: b.w, h: b.h, box: b });
  });
  if (!each.length) return null;
  const ks = each.map(e => e.k).sort((a, b) => a - b), k = ks[Math.floor(ks.length / 2)];
  const agree = each.filter(e => Math.abs(e.k - k) / k < 0.12);
  return { k: agree.reduce((a, e) => a + e.k, 0) / agree.length, each: agree.length ? agree : each };
}
/** Room names with no size beside them ("Hall", "Closet") → [{ name, x, y }] (pixels); names already used by a size label are left out. */
export function roomNames(words, dims = []) {
  return groupLines(words || []).filter(L => ROOM_WORD.test(L.text) && !parseDimPair(L.text))
    .filter(L => !dims.some(d => Math.hypot(d.x - L.x, d.y - L.y) < Math.max(40, L.h * 4)))
    .map(L => ({ name: titleCase((L.text.match(ROOM_WORD) || [L.text])[0]), x: L.x, y: L.y }));
}

/** Pencil on paper: even out the light (shadows, a phone's vignette) and stretch the contrast, so faint pencil lines read as
 *  ink. gray: Uint8Array → new Uint8Array. The background is the brightest value around each spot (blocks of `cell` px). */
export function flatten(gray, W, H, cell = 24) {
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell), bg = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const v = []; for (let y = gy * cell; y < Math.min(H, (gy + 1) * cell); y += 2) for (let x = gx * cell; x < Math.min(W, (gx + 1) * cell); x += 2) v.push(gray[y * W + x]);
    v.sort((a, b) => a - b); bg[gy * gw + gx] = v[Math.floor(v.length * 0.9)] || 255;   // 90th percentile: the paper, not the lines
  }
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.min(gw - 1, Math.max(0, x / cell - 0.5)), fy = Math.min(gh - 1, Math.max(0, y / cell - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    const b = (bg[y0 * gw + x0] * (1 - tx) + bg[y0 * gw + x1] * tx) * (1 - ty) + (bg[y1 * gw + x0] * (1 - tx) + bg[y1 * gw + x1] * tx) * ty;
    const r = gray[y * W + x] / Math.max(40, b);   // 1 = paper
    out[y * W + x] = clamp(Math.round(255 - (1 - r) * 255 * 2.2), 0, 255);   // darker than the paper → stretched
  }
  return out;
}
/** Grid paper: the square size in pixels (the strongest repeat of faint lines, 8–120 px), or 0 when there is no grid. */
export function gridPitch(gray, W, H) {
  const prof = new Float32Array(W);
  for (let x = 0; x < W; x++) { let s = 0; for (let y = 0; y < H; y += 2) { const g = gray[y * W + x]; if (g > 120 && g < 245) s += 245 - g; } prof[x] = s; }   // faint lines only (not the dark walls)
  const m = prof.reduce((a, b) => a + b, 0) / W; for (let x = 0; x < W; x++) prof[x] -= m;
  const ac = lag => { let s = 0; for (let x = 0; x + lag < W; x++) s += prof[x] * prof[x + lag]; return s / (W - lag); };
  const a0 = ac(0) || 1; let best = 0, bv = 0;
  for (let lag = 8; lag <= Math.min(120, W / 4); lag++) { const v = ac(lag) / a0; if (v > bv && ac(lag - 1) / a0 <= v && ac(lag + 1) / a0 <= v) { bv = v; best = lag; } }
  return bv > 0.3 ? best : 0;
}
