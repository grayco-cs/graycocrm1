// symbols.js — + ROUND 5: plan symbols counted from the sheet's own SYMBOL legend (sprinkler heads, fixtures, devices).
//
// A legend row is a small drawn symbol in the SYMBOL column and a description to its right. Its shape is reduced to what can
// be matched safely on the floor plans of the same discipline: a small filled dot (by its size and grey), an open ring (by its
// radius), or a true circle. Only those are counted; a symbol made of other line work is listed for review, never guessed.
// Pure functions on pdfvector geometry ({ segs, circles, fills }) and text runs ({ x, y, text, h }).

const hyp = Math.hypot;

/** the small marks of a drawing: filled dots, true circles, rings drawn as short segments → { fills, circles, rings } (sheet pt) */
export function smallPrims(geom, maxPt = 14, cap = 6000) {
  const fills = [], circles = [], rings = [];
  (geom.fills || []).forEach(f => {
    const P = (f.pts || []).map(p => (Array.isArray(p) ? p : [p.x, p.y])); if (P.length < 3) return;
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (w > 0.8 && h > 0.8 && w <= maxPt && h <= maxPt && fills.length < cap) fills.push({ x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, w, h, g: f.g == null ? 0 : +f.g });
  });
  (geom.circles || []).forEach(c => { if (c.r <= maxPt / 2 && circles.length < cap) circles.push({ x: c.cx, y: c.cy, r: c.r, fill: !!c.fill }); });
  // rings: closed chains of short segments with a steady radius (CAD exports draw small circles as polygons)
  const short = (geom.segs || []).filter(s => hyp(s.x2 - s.x1, s.y2 - s.y1) < 3);
  const key = (x, y) => Math.round(x * 2) + ',' + Math.round(y * 2), adj = new Map();
  short.forEach((s, i) => [key(s.x1, s.y1), key(s.x2, s.y2)].forEach(k => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(i); }));
  const seen = new Uint8Array(short.length);
  for (let i = 0; i < short.length && rings.length < cap; i++) {
    if (seen[i]) continue; const comp = [i]; seen[i] = 1;
    for (let j = 0; j < comp.length && comp.length <= 90; j++) { const t = short[comp[j]]; [key(t.x1, t.y1), key(t.x2, t.y2)].forEach(k => (adj.get(k) || []).forEach(n => { if (!seen[n]) { seen[n] = 1; comp.push(n); } })); }
    if (comp.length < 6 || comp.length > 90) continue;
    const P = comp.flatMap(c => [[short[c].x1, short[c].y1], [short[c].x2, short[c].y2]]);
    const cx = P.reduce((a, q) => a + q[0], 0) / P.length, cy = P.reduce((a, q) => a + q[1], 0) / P.length;
    const rs = P.map(q => hyp(q[0] - cx, q[1] - cy)), r = rs.reduce((a, b) => a + b, 0) / rs.length, sd = Math.sqrt(rs.reduce((a, b) => a + (b - r) ** 2, 0) / rs.length);
    if (r > 0.8 && r <= maxPt / 2 && sd < r * 0.12) rings.push({ x: cx, y: cy, r });
  }
  return { fills, circles, rings };
}

/** the sheet has a SYMBOL legend header */
export const hasSymbolLegend = texts => (texts || []).some(t => /^SYMBOLS?$/i.test(String(t.text || '').trim()));

/** SYMBOL column rows → [{ desc, kind: 'dot'|'ring'|'circle', size, g, y }] (rows whose symbol is other line work: kind 'other') */
export function legendSymbols(prims, texts) {
  const T = (texts || []).filter(t => !t.rot && String(t.text || '').trim()), out = [];
  T.filter(t => /^SYMBOLS?$/i.test(t.text.trim())).forEach(hd => {
    const rows = T.filter(t => t.y > hd.y + 6 && t.y < hd.y + 360 && t.x > hd.x + 60 && /[A-Z]{3}/i.test(t.text)).sort((a, b) => a.y - b.y);
    const used = new Set();
    rows.forEach(r => {
      const y = Math.round(r.y); if ([...used].some(u => Math.abs(u - y) < 6)) return;
      // the description: the longest words on the row
      const desc = T.filter(t => Math.abs(t.y - r.y) < 3 && t.x > hd.x + 60).sort((a, b) => b.text.length - a.text.length)[0];
      if (!desc || desc.text.trim().length < 6 || /^NOTES?:?$/i.test(desc.text.trim())) return;
      used.add(y);
      const inCell = p => p.x > hd.x - 30 && p.x < hd.x + 70 && p.y > r.y - (r.h || 9) * 1.5 && p.y < r.y + (r.h || 9) * 0.6;
      const f = prims.fills.filter(inCell).sort((a, b) => b.w * b.h - a.w * a.h)[0], ring = prims.rings.filter(inCell).sort((a, b) => b.r - a.r)[0], c = prims.circles.filter(inCell).sort((a, b) => b.r - a.r)[0];
      let e;
      if (f && Math.abs(f.w - f.h) < Math.max(f.w, f.h) * 0.3) e = { kind: 'dot', size: (f.w + f.h) / 2, g: f.g };
      else if (c) e = { kind: c.fill ? 'dot' : 'circle', size: c.r * 2, g: 0 };
      else if (ring) e = { kind: 'ring', size: ring.r * 2, g: 0 };
      else e = { kind: 'other', size: 0, g: 0 };
      out.push({ desc: desc.text.trim(), y: r.y, hy: hd.y, ...e });
    });
  });
  // the table is the rows from the first to the last drawn symbol under each header; notes below it are not symbols
  return out.filter(e => { const mine = out.filter(o => o.hy === e.hy && o.kind !== 'other'); return mine.length && e.y >= Math.min(...mine.map(o => o.y)) && e.y <= Math.max(...mine.map(o => o.y)); }).map(({ hy, ...e }) => e);
}

/** a legend entry matched on a drawing's small marks → [{ x, y }]; a dot only where no bigger ring is around it */
export function matchSymbol(prims, e, inArea = () => true) {
  const near = (v, want) => Math.abs(v - want) <= want * (e.g == null ? 0.12 : 0.22) + 0.3;
  if (e.kind === 'dot') {
    const a = prims.fills.filter(f => near((f.w + f.h) / 2, e.size) && Math.abs(f.w - f.h) < Math.max(f.w, f.h) * 0.3 && (e.g == null || Math.abs(f.g - e.g) < 0.2) && inArea(f));
    const b = prims.circles.filter(c => c.fill && near(c.r * 2, e.size) && inArea(c));
    return dedupe(a.concat(b));
  }
  if (e.kind === 'ring' || e.kind === 'circle') {
    const filled = p => prims.fills.some(f => hyp(f.x - p.x, f.y - p.y) < e.size * 0.3);
    const a = prims.rings.filter(r => near(r.r * 2, e.size) && !filled(r) && inArea(r)), b = prims.circles.filter(c => !c.fill && near(c.r * 2, e.size) && !filled(c) && inArea(c));
    return dedupe(a.concat(b));
  }
  return [];
}
function dedupe(list) { const out = []; list.forEach(p => { if (!out.some(o => hyp(o.x - p.x, o.y - p.y) < 1.5)) out.push(p); }); return out; }

/* the view a mark belongs to: the view title below it (big text naming a PLAN), nearest by drop + side offset */
function viewTitles(texts, W) {
  return (texts || []).filter(t => !t.rot && (t.h || 0) >= 9 && /\bPLAN\b/i.test(t.text || '') && String(t.text).length < 70 && (!W || t.x < W * 0.86) && !/SCALE|SEE\b|REFER|REF\.|NOTE/i.test(t.text))
    .map(t => ({ text: String(t.text).trim(), x: (t.cx ?? t.x) + (t.w ? 0 : String(t.text).length * (t.h || 9) * 0.25), y: t.y }));
}
function viewOf(titles, p) {
  let best = null, bd = Infinity;
  titles.forEach(t => { const dy = t.y - p.y; if (dy <= 0) return; const d = dy + Math.abs(t.x - p.x); if (d < bd) { bd = d; best = t; } });
  return best;
}
const SKIP_VIEW = /TYPICAL|ENLARGED|DETAIL|PARTIAL|UNIT\s+PLAN/i;

/** legend entries matched on one sheet's marks, by view → { n, byView: [{ title, n, level, skipped }], size } */
export function countOnSheet(prims, e, sheet, levelOf = () => null) {
  if (e.kind === 'other') return null;
  // the plan prints the legend's symbol at its own size: the most common matching size within ±45% sets it
  const pool = e.kind === 'dot' ? prims.fills.filter(f => Math.abs(f.w - f.h) < Math.max(f.w, f.h) * 0.3).map(f => (f.w + f.h) / 2).concat(prims.circles.filter(c => c.fill).map(c => c.r * 2))
    : prims.rings.map(r => r.r * 2).concat(prims.circles.filter(c => !c.fill).map(c => c.r * 2));
  const hist = new Map(); pool.filter(v => v >= e.size * 0.55 && v <= e.size * 1.45).forEach(v => { const k = Math.round(v * 5) / 5; hist.set(k, (hist.get(k) || 0) + 1); });
  const mode = [...hist.entries()].sort((a, b) => b[1] - a[1])[0]; if (!mode || mode[1] < 3) return { n: 0, byView: [], size: null };
  const size = mode[0], W = sheet.W || 0, inA = p => !W || (p.x > W * 0.03 && p.x < W * 0.86);
  const hits = matchSymbol(prims, { ...e, size, g: e.kind === 'dot' ? null : 0 }, inA);
  const titles = viewTitles(sheet.texts, W), by = new Map();
  hits.forEach(p => { const v = viewOf(titles, p), key = v ? v.text : ''; if (!by.has(key)) by.set(key, { title: key, n: 0, skipped: !!(v && SKIP_VIEW.test(v.text)), level: v ? levelOf(v.text) : null }); by.get(key).n++; });
  const byView = [...by.values()];
  return { n: byView.filter(v => !v.skipped).reduce((a, v) => a + v.n, 0), byView, size };
}
