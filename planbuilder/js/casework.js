// + AUTOTAKEOFF round 4: casework from interior elevations, decks / porches, railings and stairs from the plan.
// Everything here is a drawn length or a count of drawn lines, measured at the view's printed scale. Nothing is assumed:
// a view with no scale printed, or no floor line found, says so instead of giving a number.
import { parseScaleText } from './planscale.js';
import { readDetailTitles } from './plandetails.js';

const hyp = Math.hypot, r1 = v => Math.round(v * 10) / 10;
const CASE_VIEW = /KITCHEN|LAUNDRY|VANITY|ISLAND|PANTRY|\bBAR\b|MUD\s*ROOM|BUILT[- ]?IN|CASEWORK|CABINET|MILLWORK|POWDER|UTILITY|COFFEE|BATH/i;
const H = s => Math.abs(s.y2 - s.y1) < 0.35 && Math.abs(s.x2 - s.x1) >= 0.35, V = s => Math.abs(s.x2 - s.x1) < 0.35 && Math.abs(s.y2 - s.y1) >= 0.35;
const inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
// union of [a, b] intervals, pieces closer than gap merged → total length and the pieces
function union(iv, gap = 0) {
  const s = iv.filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0]), out = [];
  s.forEach(x => { const l = out[out.length - 1]; if (l && x[0] <= l[1] + gap) l[1] = Math.max(l[1], x[1]); else out.push([x[0], x[1]]); });
  return { len: out.reduce((a, x) => a + x[1] - x[0], 0), pieces: out };
}
/** the scale printed with a view (under / beside its title) → ft per pt, or null */
export function viewScale(v, texts) {
  const c = texts.filter(t => inBox(v.box, t.x, t.cy ?? t.y)).map(t => ({ t, sc: parseScaleText(t.text)[0] })).filter(x => x.sc);
  c.sort((a, b) => hyp(a.t.x - v.x, (a.t.cy ?? a.t.y) - v.y) - hyp(b.t.x - v.x, (b.t.cy ?? b.t.y) - v.y));
  return c.length && hyp(c[0].t.x - v.x, (c[0].t.cy ?? c[0].t.y) - v.y) < 260 ? c[0].sc : null;
}

/**
 * Casework runs on an interior elevation sheet: each view titled for a kitchen / laundry / vanity / island … →
 * [{ title, num, sheet, page, counterLF, upperLF, scale, why }]. counterLF: where a countertop is drawn (two lines ¾"–5"
 * apart, the top 32"–43" above the floor (bar / island height included) line); upperLF: where an upper cabinet's underside is drawn 4'-2"–5' above the floor
 * with cabinet sides rising from it (a window there — glass divided by a line across — is left out). Front / back / side
 * views of one island count once (the longer face). Sheet points in, feet out.
 */
export function readCasework(sh, geom) {
  const T = sh.texts || [], views = readDetailTitles(sh).filter(v => CASE_VIEW.test(v.title) && !/STAIR|FIREPLACE|SECTION|DETAIL/i.test(v.title));
  const out = views.map(v => caseView(v, T, geom)).filter(Boolean);
  // one island seen from several sides: keep the longest front / back, drop side views
  const base = t => t.replace(/\b(FRONT|BACK|REAR|SIDE|LEFT|RIGHT|END|ELEV(ATION)?)\b/g, '').replace(/[\s-]+$/,'').replace(/\s+/g, ' ').trim();
  const groups = new Map(); out.forEach(o => { const k = base(o.title); if (k !== o.title.trim()) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); } });
  groups.forEach(list => {
    const faces = list.filter(o => !/\b(SIDE|END)\b/.test(o.title)), keep = faces.sort((a, b) => (b.counterLF || 0) - (a.counterLF || 0))[0];
    list.forEach(o => { if (o !== keep) { o.counted = false; o.why = (o.why ? o.why + '; ' : '') + (keep ? 'the same piece as ' + keep.title + ' — counted once' : 'a side view — counted with its front'); } });
  });
  return out;
}
function caseView(v, T, geom) {
  const meta = { title: v.title, num: v.num, sheet: v.sheet, page: v.page, counted: true };
  const sc = viewScale(v, T); if (!sc) return { ...meta, counterLF: null, upperLF: null, why: 'no scale printed with this view' };
  const k = sc.ftPerPt, b0 = v.box;
  // a drawing can start left of its title: follow the floor line out to where it stops (up to 6' past the title's region)
  const all = (geom.segs || []).filter(s => !s.d), wide = [b0[0] - 6 / k, b0[1], b0[2], b0[3]];
  let b = b0;
  { const fl = all.filter(s => H(s) && inBox(wide, s.x1, s.y1) && inBox(wide, s.x2, s.y2)), byY = new Map();
    fl.forEach(s => { const key = Math.round((s.y1 + s.y2)); if (!byY.has(key)) byY.set(key, []); byY.get(key).push([Math.min(s.x1, s.x2), Math.max(s.x1, s.x2)]); });
    let xL = b0[0]; byY.forEach(iv => { const u = union(iv, 0.5 / k); u.pieces.forEach(p => { if (p[1] > b0[0] + 2 / k && p[0] < b0[0] && (p[1] - p[0]) * k >= 4) xL = Math.min(xL, p[0] - 0.25 / k); }); });
    if (xL < b0[0]) b = [xL, b0[1], b0[2], b0[3]]; }
  const segs = all.filter(s => inBox(b, s.x1, s.y1) && inBox(b, s.x2, s.y2));
  const hs = segs.filter(H).map(s => ({ x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), y: (s.y1 + s.y2) / 2 })).filter(s => (s.x1 - s.x0) * k >= 0.25);
  const vs = segs.filter(V).map(s => ({ x: (s.x1 + s.x2) / 2, y0: Math.min(s.y1, s.y2), y1: Math.max(s.y1, s.y2) })).filter(s => (s.y1 - s.y0) * k >= 1.5);
  // the floor: a long line most cabinet / wall sides stand on (dimension lines below it have ticks, not sides)
  // (drawn in pieces between toe kicks: lines at one height joined; sides stand on it or on a toe kick up to 7" above it)
  let floor = null; const rows = new Map();
  hs.forEach(s => { const key = Math.round(s.y * 2) / 2; if (!rows.has(key)) rows.set(key, []); rows.get(key).push([s.x0, s.x1]); });
  const dimTx = T.filter(q => inBox(b, q.x, q.cy ?? q.y) && /^\s*\d+(\s+\d\/\d)?\s*["″]\s*$|^\s*\d+\s*['′]\s*-?\s*\d/.test(q.text || '')).map(q => ({ x: q.x + (q.w || 0) / 2, y: q.cy ?? q.y }));
  const ticks = segs.filter(s => !H(s) && !V(s) && hyp(s.x2 - s.x1, s.y2 - s.y1) * k < 0.5).map(s => ({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 }));
  rows.forEach((iv, y) => { const u = union(iv, 0.5 / k); if (u.len * k < 4) return;
    const x0 = u.pieces[0][0], x1 = u.pieces[u.pieces.length - 1][1];
    const dim = ticks.filter(q => Math.abs(q.y - y) <= 1.5 && q.x >= x0 - 2 && q.x <= x1 + 2).length >= 3 && dimTx.filter(q => Math.abs(q.y - y) <= 9 && q.x >= x0 - 2 && q.x <= x1 + 2).length >= 2;   // tick marks and sizes on it: a dimension line
    const n = vs.filter(q => q.y1 <= y + 1.2 && q.y1 >= y - 7 / 12 / k && q.x >= x0 - 1 && q.x <= x1 + 1).length;
    if (n >= 3 && (!floor || (floor.dim && !dim) || (floor.dim === dim && y > floor.y))) floor = { y, n, x0, x1, dim }; });   // the lowest such line (upper cabinets' undersides have sides ending on them too), not a dimension line
  if (!floor) return { ...meta, scale: sc.label, counterLF: null, upperLF: null, why: 'no floor line found in this view' };
  const up = s => (floor.y - s.y) * k;   // feet above the floor
  // countertop: two lines ¾"–5" apart (the top's edge), the top 32"–43" above the floor (bar / island height included)
  const tops = hs.filter(s => up(s) >= 30 / 12 && up(s) <= 44.5 / 12), iv = [];
  tops.forEach(a => tops.forEach(c => { const d = (c.y - a.y) * k; if (up(a) >= 32 / 12 && up(a) <= 43.5 / 12 && d >= 0.75 / 12 - 0.01 && d <= 5 / 12 + 0.01) { const x0 = Math.max(a.x0, c.x0), x1 = Math.min(a.x1, c.x1); if ((x1 - x0) * k >= 0.75 && vs.some(q => q.x >= x0 - 1 && q.x <= x1 + 1 && q.y0 >= c.y - 1.5 && q.y0 <= c.y + 0.3 / k)) iv.push([x0, x1]); } }));   // base cabinets (or an appliance under the top) stop at it; an oven tower's trim at that height runs past
  let counter = union(iv, 0.2 / k);
  // a freestanding appliance named under the top or on its tower (a range, wall oven, washer / dryer, refrigerator) is not countertop: cut out between its sides
  const appl = T.filter(q => inBox(b, q.x, q.cy ?? q.y) && /\b(RANGE|COOKTOP|STOVE|OVEN|MICROWAVE|WASHER|DRYER|W\/D|REFRIG|FRIDGE|FREEZER)\b/i.test(q.text || '') && !/HOOD/i.test(q.text || ''))
    .map(q => ({ x: q.x + (q.w || 0) / 2, y: q.cy ?? q.y })).filter(q => (floor.y - q.y) * k >= 0 && (floor.y - q.y) * k <= 7);   // named on it, or on the tower it stands in
  if (appl.length && counter.len) {
    const cuts = appl.map(q => { const sv = vs.filter(v => v.y1 >= floor.y - 7 / 12 / k && v.y0 <= q.y); const l = sv.filter(v => v.x < q.x).sort((a, c) => c.x - a.x)[0], r = sv.filter(v => v.x > q.x).sort((a, c) => a.x - c.x)[0]; return l && r && (r.x - l.x) * k <= 4 ? [l.x, r.x] : null; }).filter(Boolean);
    const pieces = []; counter.pieces.forEach(p => { let segs2 = [[p[0], p[1]]]; cuts.forEach(c => { segs2 = segs2.flatMap(s => c[1] <= s[0] || c[0] >= s[1] ? [s] : [[s[0], c[0]], [c[1], s[1]]].filter(x => (x[1] - x[0]) * k >= 0.5)); }); pieces.push(...segs2); });
    counter = union(pieces, 0);
  }
  // upper cabinets: an underside 4'-2"–5' up with ≥ 2 sides rising ≥ 1'-6" from it; glass divided by a line across = a window
  const lows = hs.filter(s => up(s) >= 50 / 12 && up(s) <= 60 / 12 && (s.x1 - s.x0) * k >= 1), uiv = [];
  lows.forEach(s => {
    const sides = vs.filter(q => q.x >= s.x0 - 0.5 && q.x <= s.x1 + 0.5 && Math.abs(q.y1 - s.y) <= 1.2);
    if (sides.length < 2) return;
    const top = Math.min(...sides.map(q => q.y0)), hgt = s.y - top;
    const across = hs.some(h => h.y > top + hgt * 0.2 && h.y < s.y - hgt * 0.2 && (Math.min(h.x1, s.x1) - Math.max(h.x0, s.x0)) >= (s.x1 - s.x0) * 0.8);
    if (!across) uiv.push([s.x0, s.x1]);
  });
  const upper = union(uiv, 0.2 / k);
  return { ...meta, scale: sc.label, counterLF: counter.len ? r1(counter.len * k) : null, upperLF: upper.len ? r1(upper.len * k) : null, floorY: floor.y, runs: { counter: counter.pieces.map(p => [Math.round(p[0]), Math.round(p[1])]), upper: upper.pieces.map(p => [Math.round(p[0]), Math.round(p[1])]) },
    why: counter.len ? '' : 'no countertop drawn in this view' };
}

/**
 * Decks / porches on a floor plan: the plank hatch around a DECK / DECKING / PORCH / PATIO label → its area (each plank
 * line's drawn extent × the plank spacing), and the railing along it: a pair of lines 3"–9" apart just outside the decking,
 * measured where it is drawn. k: feet per point. → [{ label, sf, railLF, rails: [[x0,y0,x1,y1]] (sheet points), box, spacing }]
 */
export function readDecks(texts, geom, k) {
  const out = [], labels = (texts || []).filter(t => /\b(DECKING|DECK|PORCH|PATIO|VERANDA|LANAI)\b/i.test(t.text || '') && !/ELEVATION|SECTION|DETAIL|PLAN\b|SCALE|LEDGER|JOIST|FRAMING|BOARD\s+SPAC/i.test(t.text || ''));
  if (!labels.length || !k) return out;
  const segs = (geom.segs || []).filter(s => !s.d);
  const used = [];
  labels.forEach(t => {
    const lx = t.x + (t.w || 0) / 2, ly = t.cy ?? t.y;
    if (used.some(b => inBox(b, lx, ly))) return;
    for (const horiz of [true, false]) {
      // plank lines crossing the label's line of sight: same direction, ≥ 6' long, spanning across the label
      const L = segs.filter(horiz ? H : V).map(s => horiz ? { a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), p: (s.y1 + s.y2) / 2 } : { a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), p: (s.x1 + s.x2) / 2 })
        .filter(s => (s.b - s.a) * k >= 2);
      const along = horiz ? lx : ly, across = horiz ? ly : lx;
      // lines at each position (pieces broken by furniture joined): position → extent
      const at = new Map(); L.forEach(s => { if (Math.abs(s.p - across) * k > 40) return; const key = Math.round(s.p * 2) / 2; const e = at.get(key); if (e) { e.a = Math.min(e.a, s.a); e.b = Math.max(e.b, s.b); } else at.set(key, { p: key, a: s.a, b: s.b }); });
      const P = [...at.values()].filter(e => (e.b - e.a) * k >= 6 && e.a <= along + 2 / k && e.b >= along - 2 / k).sort((a, b) => a.p - b.p);
      if (P.length < 6) continue;
      // the run of evenly spaced lines the label sits in (3"–9" planks)
      let best = null;
      for (let i = 0; i < P.length - 1; i++) {
        const s0 = P[i + 1].p - P[i].p; if (s0 * k < 0.25 || s0 * k > 0.75) continue;
        let j = i + 1; while (j + 1 < P.length && Math.abs((P[j + 1].p - P[j].p) - s0) <= Math.max(0.6, s0 * 0.12)) j++;
        const lo = P[i].p, hi = P[j].p; if (j - i + 1 >= 6 && across >= lo - s0 * 3 && across <= hi + s0 * 3 && (!best || j - i > best.j - best.i)) best = { i, j, s: s0 };
        i = j - 1;
      }
      if (!best) continue;
      const run = P.slice(best.i, best.j + 1), s0 = best.s;
      const sf = run.reduce((a, e) => a + (e.b - e.a), 0) * s0 * k * k;
      const a0 = Math.min(...run.map(e => e.a)), a1 = Math.max(...run.map(e => e.b)), p0 = run[0].p - s0 / 2, p1 = run[run.length - 1].p + s0 / 2;
      const box = horiz ? [a0, p0, a1, p1] : [p0, a0, p1, a1];
      used.push(box);
      const rail = railAround(box, segs, k);
      out.push({ label: String(t.text).replace(/[()]/g, '').trim(), sf: r1(sf), railLF: rail.lf, rails: rail.runs, box, spacing: r1(s0 * k * 12) });
      break;
    }
  });
  return out;
}
// railing: a pair of parallel lines 3"–9" apart within 1'-3" outside an edge of the box, measured along the edge where drawn → { lf, runs }
function railAround(box, segs, k) {
  const [x0, y0, x1, y1] = box, near = 1.25 / k, tot = [], runs = [];
  const edges = [{ horiz: true, p: y0, out: -1, a: x0, b: x1 }, { horiz: true, p: y1, out: 1, a: x0, b: x1 }, { horiz: false, p: x0, out: -1, a: y0, b: y1 }, { horiz: false, p: x1, out: 1, a: y0, b: y1 }];
  edges.forEach(E => {
    const L = segs.filter(E.horiz ? H : V).map(s => E.horiz ? { a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), p: (s.y1 + s.y2) / 2 } : { a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), p: (s.x1 + s.x2) / 2 })
      .filter(s => (s.p - E.p) * E.out >= -0.2 / k && (s.p - E.p) * E.out <= near && s.b > E.a - near && s.a < E.b + near);
    // the building's side: a heavy wall line along it within 3' outside, over half its length → no railing there
    const heavy = segs.filter(s => (s.w || 0) >= 0.45 && (E.horiz ? H(s) : V(s))).map(s => E.horiz ? { a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), p: (s.y1 + s.y2) / 2 } : { a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), p: (s.x1 + s.x2) / 2 })
      .filter(s => (s.p - E.p) * E.out >= -0.2 / k && (s.p - E.p) * E.out <= 3 / k);
    if (union(heavy.map(s => [Math.max(s.a, E.a), Math.min(s.b, E.b)]), 1 / k).len >= (E.b - E.a) * 0.5) { tot.push(0); return; }
    const iv = [];
    L.forEach(m => L.forEach(n => { const d = (n.p - m.p) * E.out * k; if (d >= 0.25 && d <= 0.75) { const a = Math.max(m.a, n.a, E.a - near), b = Math.min(m.b, n.b, E.b + near); if ((b - a) * k >= 1) iv.push([a, b]); } }));
    const u = union(iv, 1 / k);   // posts break the lines: gaps under a foot are the same rail
    tot.push(u.len * k); u.pieces.forEach(p => runs.push(E.horiz ? [p[0], E.p, p[1], E.p] : [E.p, p[0], E.p, p[1]]));
  });
  const lf = tot.reduce((a, x) => a + x, 0);
  return lf >= 2 ? { lf: r1(lf), runs } : { lf: null, runs: [] };
}

/**
 * Stairs on a floor plan: ≥ 5 evenly spaced parallel lines 9"–13" apart, 2'-6"–6' long with their ends lined up (the
 * nosings) → [{ lines, treads, risers, widthFt, runFt, box }]. Risers counted as the lines drawn; treads one fewer.
 */
export function readStairs(geom, k) {
  if (!k) return [];
  const out = [], segs = (geom.segs || []).filter(s => !s.d);
  for (const horiz of [true, false]) {
    const L = segs.filter(horiz ? H : V).map(s => horiz ? { a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), p: (s.y1 + s.y2) / 2 } : { a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), p: (s.x1 + s.x2) / 2 })
      .filter(s => (s.b - s.a) * k >= 2.5 && (s.b - s.a) * k <= 6);
    // group lines with the same ends (±2")
    const groups = new Map(); L.forEach(s => { const key = Math.round(s.a * k * 6) + ':' + Math.round(s.b * k * 6); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(s); });
    groups.forEach(g => {
      const ps = [...new Set(g.map(s => Math.round(s.p * 4) / 4))].sort((a, b) => a - b);
      for (let i = 0; i < ps.length - 1; i++) {
        const s0 = ps[i + 1] - ps[i]; if (s0 * k < 0.75 || s0 * k > 13 / 12) continue;
        let j = i + 1; while (j + 1 < ps.length && Math.abs(ps[j + 1] - ps[j] - s0) <= Math.max(0.5, s0 * 0.08)) j++;
        const n = j - i + 1;
        if (n >= 5) {
          const a = Math.min(...g.map(s => s.a)), b = Math.max(...g.map(s => s.b)), box = horiz ? [a, ps[i], b, ps[j]] : [ps[i], a, ps[j], b];
          if (!out.some(o => o.box[0] <= box[2] && box[0] <= o.box[2] && o.box[1] <= box[3] && box[1] <= o.box[3])) out.push({ lines: n, risers: n, treads: n - 1, widthFt: r1((b - a) * k), runFt: r1((ps[j] - ps[i]) * k), treadIn: r1(s0 * k * 12), box });
        }
        i = j - 1;
      }
    });
  }
  return out;
}
