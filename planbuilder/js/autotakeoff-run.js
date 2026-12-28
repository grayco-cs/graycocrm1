// ⚡ Auto takeoff runner (patch AUTOTAKEOFF): one plan-set PDF → PlanBuilder's own reader (planreader.readPdfSet → buildSet,
// the same two passes the 📐 plan-set import uses) → autotakeoff.buildRecord. No new reader, no paid service.
//   Browser (the CRM's job page): pdf.js from planbuilder/vendor, each sheet's drawing read in planworker.js (a Web Worker,
//   the window never freezes; pages are released as soon as they are read). Node (tests): the same call with the vendored
//   pdf.js and no worker.
import { readPdfSet, buildSet, sheetGeometry, sheetFromGeom } from './planreader.js';
import { geometryFromOps, layerNamesOf } from './pdfvector.js';
import { planViews, viewSheets, geomIn } from './planviews.js';
import { buildRecord, DEFAULT_RULES } from './autotakeoff.js';

/**
 * opts: { lib (pdf.js module), data (Uint8Array) | url, answers, worker (true in the browser), onPage(phase, i, n),
 *         cancelled(), meta: { jobId, planFiles, by }, rules, prices, maxPages }
 * → { record, set, ms }
 */
export async function runAutoTakeoff(opts) {
  const lib = opts.lib, t0 = Date.now();
  const pdf = await lib.getDocument(opts.data ? { data: opts.data, isEvalSupported: false, verbosity: 0 } : { url: opts.url, isEvalSupported: false, verbosity: 0, disableAutoFetch: true }).promise;
  const LN = await layerNamesOf(pdf);   /* + AUTOTAKEOFF: PDF layers (OCGs) — the worker needs their names too */
  let WK = null, seq = 0; const wait = new Map();
  if (opts.worker && typeof Worker !== 'undefined') {
    try {
      WK = new Worker(new URL('./planworker.js', import.meta.url), { type: 'module' });
      WK.onmessage = e => { const w = wait.get(e.data.id); if (w) { wait.delete(e.data.id); w(e.data); } };
    } catch (e) { WK = null; }
  }
  const one = WK ? (s, ol, vt) => new Promise(res => {
    const id = ++seq; wait.set(id, d => { if (d.out) Object.assign(s, d.out); else sheetGeometry(s, ol.fnArray, ol.argsArray, lib.OPS, vt); res(); });
    const sheet = { i: s.i, W: s.W, H: s.H, texts: s.texts, disc: s.disc, kind: s.kind, number: s.number, title: s.title, level: s.level, scaleOverride: s.scaleOverride };
    try { WK.postMessage({ id, sheet, fnArray: ol.fnArray, argsArray: ol.argsArray, OPS: lib.OPS, vt, layerNames: LN }); }
    catch (e) { wait.delete(id); sheetGeometry(s, ol.fnArray, ol.argsArray, lib.OPS, vt); res(); }
  }) : null;
  // a sheet with two or more plan views side by side (e.g. ground + 2nd floor on one "FLOOR PLANS" sheet) is read view by view
  const analyze = async (s, ol, vt) => {
    let views = planViews(s);
    if (views) { const geom = geometryFromOps(ol.fnArray, ol.argsArray, lib.OPS, vt); views = planViews(s, geom) || views; s._views = viewSheets(s, views).map(v => sheetFromGeom(v, geomIn(geom, v.view))); return; }
    if (one) return one(s, ol, vt);
    sheetGeometry(s, ol.fnArray, ol.argsArray, lib.OPS, vt);
  };
  try {
    const pause = () => new Promise(r => setTimeout(r, 0));
    const { sheets, cancelled } = await readPdfSet(pdf, lib.OPS, { analyze, maxPages: opts.maxPages, pages: opts.pages, forceKind: opts.forceKind, pause: opts.worker ? pause : null, cancelled: opts.cancelled,
      first: s => (s.kind === 'plan' ? 2 : s.kind === 'rcp' ? 1 : 0), onPage: (s, phase, i, n) => { if (opts.onPage) opts.onPage(phase, i, n, s); } });
    if (cancelled) return { cancelled: true };
    for (let i = sheets.length - 1; i >= 0; i--) if (sheets[i]._views) sheets.splice(i, 1, ...sheets[i]._views);
    let set = buildSet(sheets, opts.answers || {}, {});
    // views cut from one sheet that could not be lined up by grid / outline sit side by side where they are on the sheet:
    // stack them on the base by the outline's corner instead (the plan's own "line it up" question stays open — it is a check)
    const base = set.levels[0], fix = set.levels.filter(L => L !== base && L.alignBy === 'sheet' && L.sheet === base.sheet);
    if (fix.length) {
      const box = P => { const pts = (P.walls || []).flatMap(w => [w.a, w.b]); return pts.length ? { x0: Math.min(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)) } : null; };
      const b0 = box(base.plan);
      const baseSh = sheets.find(x => x.number === base.sheet && x.i === base.page && (base.view == null || (x.view && x.view.n === base.view)));
      fix.forEach(L => { const sh = sheets.find(x => x.number === L.sheet && x.view && x.level === L.n) || sheets.find(x => x.number === L.sheet && x.title && x.levelN === L.n); const b1 = box(L.plan); if (!sh || !b0 || !b1 || !Array.isArray(L.m)) return;
        /* + PBSWEEP round 3: the centerline (℄) / grid marks both views print — the shift that lines most of them up (≥ 3) — beats the outline's corner (a cantilever or a deck moves the corner) */
        const off = baseSh && Array.isArray(base.m) && markShift(clMarks(baseSh.texts), clMarks(sh.texts));
        if (off) { const k = base.m[0]; sh.mAnswer = [base.m[0], base.m[1], base.m[2], base.m[3], base.m[4] - off.dx * k, base.m[5] - off.dy * k]; sh.marksAligned = off.n; return; }
        sh.mAnswer = [L.m[0], L.m[1], L.m[2], L.m[3], L.m[4] + (b0.x0 - b1.x0), L.m[5] + (b0.y0 - b1.y0)]; sh.cornerAligned = true; });
      set = buildSet(sheets, opts.answers || {}, {});
      set.levels.forEach(L => { if (L.alignBy === 'points' && sheets.some(x => x.cornerAligned && x.number === L.sheet && x.levelN === L.n)) L.alignBy = 'corner'; else if (L.alignBy === 'points' && sheets.some(x => x.marksAligned && x.number === L.sheet && x.levelN === L.n)) L.alignBy = 'centerline marks'; });
    }
    set.pdfLayerCount = Object.keys(LN || {}).length;   /* the set's PDF layers (OCGs) — 0 when it has none */
    const ms = Date.now() - t0;
    const record = buildRecord(set, Object.assign({ ms, matOnly: true }, opts.meta || {})   /* patch MATONLY: every new takeoff; saved ones stay as they are */, opts.rules || DEFAULT_RULES, opts.prices || {});
    return { record, set, ms };
  } finally {
    try { await pdf.destroy(); } catch (e) { /* ignore */ }
    if (WK) WK.terminate();
  }
}

/* + PBSWEEP round 3: centerline marks ℄ (a "C" and an "L" printed over each other, or the ℄ glyph) and grid bubbles' letters in
   sheet points; the shift (dx, dy) from base marks to other marks agreed by the most pairs (≥ 3, within 2 pt) → { dx, dy, n } | null */
export function clMarks(texts) {
  const T = texts || [], out = [];
  T.forEach(t => { const u = String(t.text || '').trim(); if (u === '℄' || u === '\u2104') out.push({ x: t.x, y: t.y }); else if (u === 'C') { const l = T.find(v => String(v.text || '').trim() === 'L' && Math.abs(v.x - t.x) < (t.h || 6) * 0.8 && Math.abs(v.y - t.y) < (t.h || 6) * 0.8); if (l) out.push({ x: (t.x + l.x) / 2, y: (t.y + l.y) / 2 }); } });
  return out;
}
export function markShift(a, b) {
  if (!a || !b || a.length < 3 || b.length < 3) return null;
  let best = null;
  a.forEach(p => b.forEach(q => { const dx = q.x - p.x, dy = q.y - p.y; let n = 0, sx = 0, sy = 0; a.forEach(p2 => { const hit = b.find(q2 => Math.abs(q2.x - p2.x - dx) < 2 && Math.abs(q2.y - p2.y - dy) < 2); if (hit) { n++; sx += hit.x - p2.x; sy += hit.y - p2.y; } }); if (!best || n > best.n) best = { dx: sx / n, dy: sy / n, n }; }));
  return best && best.n >= 3 ? best : null;
}

