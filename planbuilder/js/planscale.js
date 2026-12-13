// The drawing scale of a PDF sheet, read automatically: scale notes ("1/4" = 1'-0"", "1/8"=1'", "1" = 20'",
// "SCALE: 1:50"), graphic scale bars (0 4 8 16 FEET) and, as a check, the dimension strings (12'-6") measured
// against their dimension lines. Every scale is in feet per sheet point (72 points = 1 inch of paper).
// Pure functions: the tests run them in Node.

const PT_PER_IN = 72;
const q = s => String(s).replace(/[″“”]/g, '"').replace(/[′‘’]/g, "'").replace(/\s+/g, ' ').trim();

// "1/4", "3/16", "1 1/2", "1-1/2", "1", "0.25"
export function parseFraction(s) {
  const t = String(s).trim().replace(/-/g, ' ');
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/); if (m) return +m[1] + +m[2] / +m[3];
  m = t.match(/^(\d+)\/(\d+)$/); if (m) return +m[1] / +m[2];
  m = t.match(/^\d*\.?\d+$/); if (m) return +t;
  return NaN;
}
/** Feet from a dimension string: 12'-6", 12' - 6 1/2", 12'6", 12', 6", 0'-9 3/4". NaN if it isn't one. */
export function parseDim(s) {
  const t = q(s).replace(/^\+|^EL\.?\s*/i, '');
  let m = t.match(/^(-?\d+)\s*'\s*-?\s*(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)?\s*(?:"|'')?$/);
  if (m) { const ft = +m[1], inch = m[2] ? parseFraction(m[2].replace(/(\d+)\s+(\d+\/\d+)/, '$1 $2')) : 0; if (!(inch < 12.0001)) return NaN; return ft < 0 || /^-/.test(m[1]) ? ft - inch / 12 : ft + inch / 12; }
  m = t.match(/^(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)\s*"$/); if (m) return parseFraction(m[1]) / 12;
  return NaN;
}
export const isDimText = s => isFinite(parseDim(s)) && /'/.test(q(s));

/** Every scale note in a text: [{ ftPerPt, label }] */
export function parseScaleText(text) {
  const t = q(text).toUpperCase(), out = [];
  if (/N\.?T\.?S\.?\b|NOT TO SCALE/.test(t)) return out;
  // architectural / engineering: <paper inches>" = <ft>'-<in>"
  const re = /(\d+(?:[\s-]\d+\/\d+)?(?:\/\d+)?|\d*\.\d+)\s*"\s*=\s*(\d+)\s*'\s*(?:-?\s*(\d+(?:\s+\d+\/\d+)?)\s*")?/g;
  let m;
  while ((m = re.exec(t))) {
    const paper = parseFraction(m[1]), ft = +m[2] + (m[3] ? parseFraction(m[3]) / 12 : 0);
    if (paper > 0 && ft > 0) out.push({ ftPerPt: ft / (paper * PT_PER_IN), label: q(m[0]) });
  }
  // metric ratio 1:50, 1:100 (also "SCALE 1 : 200")
  const rr = /\b1\s*:\s*(\d{1,4})\b/g;
  while ((m = rr.exec(t))) { const r = +m[1]; if (r >= 5 && r <= 2000) out.push({ ftPerPt: r / (PT_PER_IN * 12), label: '1:' + r }); }
  return out;
}

/**
 * The scale notes on a sheet with where they are: texts [{x,y,text,...}] → [{ ftPerPt, label, x, y }].
 * A note split over two runs ("SCALE:" + "1/4" = 1'-0"") is read from each run and from neighbouring pairs.
 */
export function scaleNotes(texts) {
  const out = [];
  texts.forEach(t => parseScaleText(t.text).forEach(s => out.push({ ...s, x: t.x, y: t.y })));
  return out;
}

/** A graphic scale bar: numbers 0, a, b, c… in a row, evenly placed by value, next to FEET / FT / SCALE. */
export function scaleBars(texts) {
  const nums = texts.filter(t => /^\d{1,3}'?$/.test(t.text) && !t.rot).map(t => ({ ...t, v: parseInt(t.text, 10), xc: t.cx ?? t.x }));
  const out = [];
  nums.filter(n => n.v === 0).forEach(z => {
    const row = nums.filter(n => Math.abs(n.y - z.y) < Math.max(1.5, z.h * 0.3) && n.xc > z.xc && n.xc - z.xc < 600 && n.v > 0).sort((a, b) => a.xc - b.xc);
    const seq = [z]; row.forEach(n => { if (n.v > seq[seq.length - 1].v) seq.push(n); });
    if (seq.length < 3) return;
    // least squares x = a + b·v
    const n = seq.length, sv = seq.reduce((s, p) => s + p.v, 0), sx = seq.reduce((s, p) => s + p.xc, 0), svv = seq.reduce((s, p) => s + p.v * p.v, 0), svx = seq.reduce((s, p) => s + p.v * p.xc, 0);
    const b = (n * svx - sv * sx) / (n * svv - sv * sv), a = (sx - b * sv) / n;
    const err = Math.max(...seq.map(p => Math.abs(a + b * p.v - p.xc)));
    if (!(b > 0) || err > Math.max(2, b * 0.15)) return;
    const near = texts.some(t => /^(FEET|FT\.?|SCALE|GRAPHIC SCALE|METERS|M)$/i.test(t.text) && Math.abs(t.y - z.y) < 40 && t.x > z.x - 80 && t.x < z.x + (seq[n - 1].xc - z.xc) + 120);
    const metric = texts.some(t => /^(METERS|M)$/i.test(t.text) && Math.abs(t.y - z.y) < 40);
    if (!near) return;
    out.push({ ftPerPt: (metric ? 3.28084 : 1) / b, label: 'scale bar ' + seq.map(p => p.v).join('-') + (metric ? ' m' : ''), x: z.x, y: z.y });
  });
  return out;
}

/**
 * Dimension strings against their dimension lines: for each text like 12'-6", the thin line parallel to it right
 * under (or through) it whose length the text names. segs in sheet points. Returns [{ value (ft), len (pt), ftPerPt, text }].
 */
export function dimensionPairs(texts, segs) {
  const dims = texts.filter(t => isDimText(t.text));
  if (!dims.length) return [];
  // index the near-horizontal and near-vertical thin lines
  const H = [], V = [];
  segs.forEach(s => {
    if (s.d) return;
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy); if (L < 6) return;
    if (Math.abs(dy) < L * 0.01) H.push({ y: (s.y1 + s.y2) / 2, x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), L });
    else if (Math.abs(dx) < L * 0.01) V.push({ x: (s.x1 + s.x2) / 2, y0: Math.min(s.y1, s.y2), y1: Math.max(s.y1, s.y2), L });
  });
  H.sort((a, b) => a.y - b.y); V.sort((a, b) => a.x - b.x);
  const out = [];
  dims.forEach(t => {
    const value = parseDim(t.text); if (!(value > 0)) return;
    const vert = Math.abs(Math.abs(t.rot || 0) - Math.PI / 2) < 0.1, hz = !t.rot;
    if (!vert && !hz) return;
    const c = vert ? (t.cy ?? t.y) : (t.cx ?? t.x), base = vert ? t.x : t.y, h = t.h || 6;
    let best = null, bd = Infinity;
    (vert ? V : H).forEach(l => {
      const off = vert ? l.x - base : l.y - base;   // the line just below the text (or under its baseline)
      if (off < -h * 0.4 || off > h * 1.2) return;
      const a = vert ? l.y0 : l.x0, b = vert ? l.y1 : l.x1;
      if (c < a + 1 || c > b - 1) return;
      const d = Math.abs(off) + Math.abs((a + b) / 2 - c) * 0.05;
      if (d < bd) { bd = d; best = l; }
    });
    if (best) out.push({ value, len: best.L, ftPerPt: value / best.L, text: t.text, x: t.x, y: t.y });
  });
  return out;
}
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

/**
 * The sheet's scale, everything considered. near: {x, y} of the drawing (picks among several notes).
 * Returns { ftPerPt, source: 'note'|'bar'|'dims'|null, label, notes, bars, dims: {n, agree, ftPerPt}, mismatch, why }.
 */
export function sheetScale(texts, segs, near = null) {
  const notes = scaleNotes(texts), bars = scaleBars(texts), pairs = dimensionPairs(texts, segs || []);
  const dist = s => near ? Math.hypot(s.x - near.x, s.y - near.y) : 0;
  let pick = null, source = null;
  if (notes.length) {
    // several drawings on a sheet: the note nearest the drawing; else the most common one
    const byVal = new Map(); notes.forEach(n => { const k = n.ftPerPt.toFixed(6); byVal.set(k, (byVal.get(k) || 0) + 1); });
    pick = notes.slice().sort((a, b) => near ? dist(a) - dist(b) : byVal.get(b.ftPerPt.toFixed(6)) - byVal.get(a.ftPerPt.toFixed(6)))[0]; source = 'note';
  } else if (bars.length) { pick = bars.slice().sort((a, b) => dist(a) - dist(b))[0]; source = 'bar'; }
  const dimK = median(pairs.map(p => p.ftPerPt));
  const agreeWith = k => pairs.filter(p => Math.abs(p.ftPerPt / k - 1) < 0.03).length;
  let res;
  if (pick) {
    const agree = agreeWith(pick.ftPerPt);
    // the dimensions disagree with the note: say so; when most of them agree on another scale, flag a mismatch
    /* + ROUND 5: the long overall dimensions are the surest (a short dim's text sits off its line more): when the five longest
       agree with the note, the note stands */
    const longest = pairs.slice().sort((x, y) => y.value - x.value).slice(0, 5), longOk = longest.length >= 3 && longest.filter(p => Math.abs(p.ftPerPt / pick.ftPerPt - 1) < 0.02).length >= Math.ceil(longest.length * 0.6);
    const dk = pairs.length >= 3 ? dimK : NaN, mismatch = pairs.length >= 3 && !longOk && agree < pairs.length / 2 && Math.abs(dk / pick.ftPerPt - 1) > 0.03
      && agreeWith(dk) >= pairs.length * 0.6;   /* + PBSWEEP: a sheet printed at another size measures ONE other scale — dims scattered around it (fixture spacings on an RCP read against the wrong lines) are not a mismatch */
    res = { ftPerPt: pick.ftPerPt, source, label: pick.label, dims: { n: pairs.length, agree, ftPerPt: dk }, mismatch };
    if (mismatch) res.why = `The note says ${pick.label}, but ${pairs.length - agree} of ${pairs.length} dimensions measure as ${scaleLabel(dk)}. Check the scale (the sheet may have been printed at another size).`;
  } else if (pairs.length >= 2 && agreeWith(dimK) >= Math.max(2, pairs.length * 0.6)) {
    res = { ftPerPt: dimK, source: 'dims', label: 'from ' + agreeWith(dimK) + ' dimensions (' + scaleLabel(dimK) + ')', dims: { n: pairs.length, agree: agreeWith(dimK), ftPerPt: dimK }, mismatch: false };
  } else res = { ftPerPt: null, source: null, label: '', dims: { n: pairs.length, agree: 0, ftPerPt: dimK }, mismatch: false, why: 'No scale note, scale bar or dimensions could be read on this sheet.' };
  res.notes = notes; res.bars = bars; res.pairs = pairs;
  return res;
}
/** 1/4" = 1'-0" style label for feet per point. */
export function scaleLabel(k) {
  if (!(k > 0)) return '?';
  const ftPerIn = k * PT_PER_IN;
  const nice = [[1 / 16, '1/16'], [3 / 32, '3/32'], [1 / 8, '1/8'], [3 / 16, '3/16'], [1 / 4, '1/4'], [3 / 8, '3/8'], [1 / 2, '1/2'], [3 / 4, '3/4'], [1, '1'], [1.5, '1 1/2'], [3, '3']];
  for (const [inch, lab] of nice) if (Math.abs(1 / ftPerIn / inch - 1) < 0.02) return `${lab}" = 1'-0"`;
  if (ftPerIn >= 10 && Math.abs(ftPerIn - Math.round(ftPerIn)) < 0.05) return `1" = ${Math.round(ftPerIn)}'`;
  return `1" = ${ftPerIn.toFixed(1)}'`;
}
