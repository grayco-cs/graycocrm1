// Sheets that hold more than one plan view (patch AUTOTAKEOFF — found on a real set: "FLOOR PLANS" = GROUND FLOOR PLAN and
// 2ND FLOOR PLAN side by side; "PLANS" = the two reflected ceiling plans). Read whole, the two floors were merged into one
// level. Here a sheet is split into its views when it has two or more big view titles naming DIFFERENT floors (or a plan and
// a ceiling plan), side by side: each view gets the part of the sheet between the midpoints of the titles, its own title,
// kind and floor, and is read on its own. One title, or titles that do not name a floor → the sheet is read as before.
import { kindOf, levelFromText } from './plansheets.js';
const s = v => (v == null ? '' : String(v)).trim();

/** → [{ title, kind, level, x0, x1, y0, y1 }] (≥ 2) or null. Views side by side are cut on x, views stacked on y. geom
 *  (optional): each cut moves to the widest empty band of drawing between two titles (titles are often under a view's corner,
 *  not centered). A view whose title names no floor (an attic / partial plan) is cut away and not read as a floor. */
export function planViews(sh, geom) {
  const T = (sh && sh.texts) || []; if (!T.length) return null;
  const hs = T.map(t => t.h || 0).filter(Boolean).sort((a, b) => a - b), med = hs[hs.length >> 1] || 8;
  const big = T.filter(t => !t.rot && (t.h || 0) >= Math.max(med * 1.6, 14) && /[A-Z]{3,}/.test(s(t.text)));
  const used = new Set(), titles = [];
  big.sort((a, b) => a.y - b.y).forEach(t => {
    if (used.has(t)) return; used.add(t);
    const cx = t.x + (t.w || 0) / 2, parts = [t];
    big.forEach(u => { if (used.has(u)) return; const ux = u.x + (u.w || 0) / 2; if (Math.abs(ux - cx) < Math.max(80, (t.w || 0) * 0.6) && u.y > t.y && u.y - t.y < (t.h || 12) * 2.6) { parts.push(u); used.add(u); } });
    const text = parts.map(p => s(p.text)).join(' ').replace(/\s*-\s*$/, '').replace(/\s+/g, ' ');
    if (!/PLAN/i.test(text) || /NOTES|LEGEND|SCHEDULE|KEY\s*PLAN/i.test(text)) return;
    titles.push({ text, cx, cy: t.y });
  });
  const views = titles.map(t => ({ title: t.text, kind: kindOf(t.text, sh.disc || 'A'), level: levelFromText(t.text), cx: t.cx, cy: t.cy }))
    .filter(v => ['plan', 'rcp', 'demo', 'framing', 'foundation', 'mep', 'enlarged'].includes(v.kind) || /ATTIC|ROOF|MEZZ/i.test(v.title));
  if (views.length < 2 || !views.some(v => v.level != null)) return null;
  const keys = new Set(views.filter(v => v.level != null).map(v => v.kind + ':' + v.level));
  // + AUTOTAKEOFF: one floor drawn twice on an MEP sheet (power + lighting, sanitary at two scales) is split too: each view its own scale
  const twoMep = keys.size === 1 && views.length >= 2 && views.every(v => ['mep', 'enlarged'].includes(v.kind)) && new Set(views.map(v => v.title)).size === views.length;
  if (keys.size < 1 || (keys.size < 2 && views.filter(v => v.level != null).length > 1 && !twoMep)) return null;
  const W = sh.W || 1e6, H = sh.H || 1e6;
  const xs = views.map(v => v.cx), ys = views.map(v => v.cy), spreadX = Math.max(...xs) - Math.min(...xs), spreadY = Math.max(...ys) - Math.min(...ys);
  const axis = spreadY > H * 0.25 && spreadX < W * 0.25 ? 'y' : spreadY <= H * 0.25 ? 'x' : null; if (!axis) return null;
  const key = axis === 'x' ? 'cx' : 'cy'; views.sort((a, b) => a[key] - b[key]);
  const cuts = []; for (let i = 0; i < views.length - 1; i++) cuts.push(gap(geom, views[i][key], views[i + 1][key], sh, axis) ?? (views[i][key] + views[i + 1][key]) / 2);
  return views.map((v, i) => { const lo = i ? cuts[i - 1] : 0, hi = i < views.length - 1 ? cuts[i] : (axis === 'x' ? W : H);
    return { title: v.title, kind: v.level == null ? 'other' : v.kind, level: v.level, axis, x0: axis === 'x' ? lo : 0, x1: axis === 'x' ? hi : W, y0: axis === 'y' ? lo : 0, y1: axis === 'y' ? hi : H }; });
}
// the widest band in (a, b) along the axis that no drawing line crosses (sheet borders / title-block frame ignored)
function gap(geom, a, b, sh, axis) {
  if (!geom || !geom.segs || !geom.segs.length) return null;
  const X = axis !== 'y', span = X ? (sh.H || 2000) : (sh.W || 2000);
  const lo = Math.min(a, b) - (X ? 400 : 0), hi = Math.max(a, b), bin = 6, n = Math.max(1, Math.ceil((hi - lo) / bin)), used = new Uint8Array(n);
  geom.segs.forEach(g => {
    const p0 = X ? Math.min(g.x1, g.x2) : Math.min(g.y1, g.y2), p1 = X ? Math.max(g.x1, g.x2) : Math.max(g.y1, g.y2), across = X ? Math.abs(g.y2 - g.y1) : Math.abs(g.x2 - g.x1);
    if (across > span * 0.6 || p1 - p0 > (hi - lo) * 0.9) return;
    if (!X && (Math.max(g.x1, g.x2) > (sh.W || 1e6) * 0.82)) return;   // the title block strip at the right edge
    for (let i = Math.max(0, Math.floor((p0 - lo) / bin)); i <= Math.min(n - 1, Math.floor((p1 - lo) / bin)); i++) used[i] = 1;
  });
  let best = null, run = 0, start = 0;
  const from = Math.max(0, Math.floor((Math.min(a, b) - lo) / bin));
  // + AUTOTAKEOFF: views stacked with their titles UNDER them: the cut is the first clear band below the upper title (its scale
  // line) — the widest band can be the one between the lower view's grid bubbles and its plan
  if (!X) { const f0 = from + Math.ceil(24 / bin); for (let i = f0; i < n; i++) { if (!used[i]) { if (!run) start = i; run++; } else { if (run * bin >= 30) return lo + (start + run / 2) * bin; run = 0; } } run = 0; }
  for (let i = from; i <= n; i++) { if (i < n && !used[i]) { if (!run) start = i; run++; } else { if (run && (!best || run > best.run)) best = { run, start }; run = 0; } }
  return best && best.run * bin >= 18 ? lo + (best.start + best.run / 2) * bin : null;
}

const midOf = g => (g.x1 != null && g.x2 != null ? [(g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2] : g.cx != null ? [g.cx, g.cy] : g.x != null ? [g.x + (g.w || 0) / 2, g.y + (g.h || 0) / 2] : g.pts && g.pts.length ? (Array.isArray(g.pts[0]) ? g.pts[0] : [g.pts[0].x, g.pts[0].y]) : [0, 0]);
/** geometryFromOps output → only what lies in the view's box */
export function geomIn(geom, v) {
  const out = {}; Object.keys(geom).forEach(k => { out[k] = Array.isArray(geom[k]) ? geom[k].filter(g => { const [x, y] = midOf(g); return x >= v.x0 && x < v.x1 && y >= v.y0 && y < v.y1; }) : geom[k]; });
  return out;
}
export const inView = (v, x, y) => x >= v.x0 && x < v.x1 && y >= (v.y0 || 0) && y < (v.y1 == null ? 1e9 : v.y1);
/** a sheet → one sheet per view (texts cut to the view; number kept, title / kind / level of the view) */
export function viewSheets(sh, views) {
  return views.map((v, i) => Object.assign({}, sh, {
    texts: (sh.texts || []).filter(t => inView(v, t.x + (t.w || 0) / 2, t.cy != null ? t.cy : t.y)),
    title: v.title, kind: v.kind, level: v.level, view: { n: i + 1, of: views.length, axis: v.axis, x0: Math.round(v.x0), x1: Math.round(v.x1), y0: Math.round(v.y0), y1: Math.round(v.y1), sheetTitle: sh.title },
    plan: undefined, layer: undefined, box: undefined, ceil: undefined, grid: undefined, scale: undefined
  }));
}
