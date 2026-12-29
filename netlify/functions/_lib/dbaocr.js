/* ============================================================================
   GrayCo — OCR OF THE DIVISION OF BUILDING AUTHORITY'S MONTHLY REPORT.   netlify/functions/_lib/dbaocr.js   (patch ARPLAN2)

   The DBA's monthly report to the Arkansas Legislative Council (sas.arkansas.gov → Building Authority → Forms & Resources →
   "Monthly Report") is a scanned PDF: pictures, no words. Its "III. Division of Building Authority – Design Review / State Reviews"
   page is a table of the state's own projects under design review, before they are bid. This finds that page and reads its table:

     1. the page pictures (_lib/pdfimg.js; the report's pages are black-and-white CCITT pictures);
     2. which page: from the back of the report (the design review is near the end), the top strip of each page is read in the three
        ways a page can be turned until one says "State Reviews" (the "Public School Accessibility Reviews" page is not it);
     3. the table's ruled lines → its cells; the table is read once, each word put in the cell it sits in.
   The OCR is tesseract.js (WebAssembly, English only, bundled with plan-scan-background; netlify.toml). It is loaded only here, and
   only in the background function; anywhere it is not there, read() answers { error } and nothing else changes.

     read(buf, { ocr?, deadline? }) → { ok, pages: [{ page, rows: [[cell text …] …] }], header: [column names], ms, error? }
     grid(g)                         → { xs, ys } the table's ruled lines (pure)
   ocr (tests swap it): async (pgmBuffer, { psm }) → { text, words: [{ text, x0, y0, x1, y1 }] }
   ========================================================================== */
'use strict';
const PI = require('./pdfimg.js');

/* tesseract.js, loaded lazily by a name esbuild does not follow (the package is shipped as files: netlify.toml included_files) */
let worker = null;
async function tesseract(){
  if (worker) return worker;
  const path = require('path'), fs = require('fs');
  const roots = [process.env.LAMBDA_TASK_ROOT, process.cwd(), path.join(__dirname, '..', '..', '..'), path.join(__dirname, '..', '..')].filter(Boolean);
  let T = null, lang = '';
  for (const r of roots) {
    const nm = path.join(r, 'node_modules'), m = path.join(nm, 'tesseract.js'), l = path.join(nm, '@tesseract.js-data', 'eng', '4.0.0_best_int');
    /* tesseract.js 7 in Node loads the full engine builds (relaxed SIMD / SIMD / plain, whichever Node supports); a missing one
       would be thrown from the OCR thread where nothing can catch it, so all three are checked first */
    const core = ['tesseract-core-relaxedsimd', 'tesseract-core-simd', 'tesseract-core'].every(c => fs.existsSync(path.join(nm, 'tesseract.js-core', c + '.js')) && fs.existsSync(path.join(nm, 'tesseract.js-core', c + '.wasm')));
    if (!T && core && fs.existsSync(path.join(m, 'src', 'worker-script', 'node', 'index.js'))) { try { T = require(m); } catch (e) {} }
    if (!lang && fs.existsSync(path.join(l, 'eng.traineddata.gz'))) lang = l;
  }
  if (!T) throw new Error('the OCR package (tesseract.js) is not installed with this function');
  if (!lang) throw new Error('the OCR English data is not installed with this function');
  worker = await T.createWorker('eng', 1, { langPath: lang, gzip: true, cacheMethod: 'none', errorHandler: () => {} });   /* errors come back as rejected calls, never thrown */
  return worker;
}
async function ocrTesseract(img, o){
  const w = await tesseract();
  await w.setParameters({ tessedit_pageseg_mode: String((o && o.psm) || 6), preserve_interword_spaces: '1', user_defined_dpi: '300' });
  const r = await w.recognize(img, {}, { text: true, blocks: true }), words = [];
  ((r.data && r.data.blocks) || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => (l.words || []).forEach(x => words.push({ text: x.text, x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1, c: x.confidence })))));
  return { text: (r.data && r.data.text) || '', words };
}
async function done(){ if (worker) { const w = worker; worker = null; try { await w.terminate(); } catch (e) {} } }

/* the ruled lines of the biggest table on the page: rows (long dark runs across), then columns (dark top to bottom of the table) */
function grid(g){
  const { w, h, px } = g, dark = i => px[i] < 128, ys = [];
  for (let y = 0; y < h; y++) {
    let best = 0, run = 0, gap = 0, end = 0;
    for (let x = 0; x < w; x++) { if (dark(y * w + x) || (y + 1 < h && dark((y + 1) * w + x))) { run += gap + 1; gap = 0; } else if (run && gap < 6) gap++; else { run = 0; gap = 0; } if (run > best) { best = run; end = x; } }
    if (best >= w * 0.3) { if (ys.length && y - ys[ys.length - 1].b <= 3) { const l = ys[ys.length - 1]; l.b = y; if (best > l.len) { l.len = best; l.x0 = end - best + 1; l.x1 = end; } } else ys.push({ a: y, b: y, len: best, x0: end - best + 1, x1: end }); }
  }
  if (ys.length < 2) return { xs: [], ys: [] };
  /* the table: from the first row line to the last (the report page has no other long rules) */
  const y0 = ys[0].a, y1 = ys[ys.length - 1].b, span = y1 - y0, xs = [];
  for (let x = 0; x < w; x++) {
    let n = 0; for (let y = y0; y <= y1; y++) if (dark(y * w + x) || (x > 0 && dark(y * w + x - 1)) || (x + 1 < w && dark(y * w + x + 1))) n++;
    if (n >= span * 0.8) { if (xs.length && x - xs[xs.length - 1].b <= 3) xs[xs.length - 1].b = x; else xs.push({ a: x, b: x }); }
  }
  const mid = l => (l.a + l.b) >> 1, X = xs.map(mid);
  /* a faint outer border (the October report's left edge) is not found top to bottom: the row lines' own ends stand in for it */
  const ends = ys.map(l => { let lo = w, hi = -1;   /* the outermost stretch of at least 100 dark pixels on the line's rows */
    for (let y = Math.max(0, l.a - 2); y <= Math.min(h - 1, l.b + 2); y++) { let st = -1, gap = 0;
      for (let x = 0; x <= w; x++) { const d = x < w && dark(y * w + x);
        if (d) { if (st < 0) st = x; gap = 0; } else if (st >= 0 && gap < 6 && x < w) gap++; else { if (st >= 0 && x - gap - st >= 100) { lo = Math.min(lo, st); hi = Math.max(hi, x - gap - 1); } st = -1; gap = 0; } } }
    return [lo, hi]; });
  const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1], L = med(ends.map(e => e[0])), R = med(ends.map(e => e[1]));
  if (X.length && L < X[0] - 25) X.unshift(L); if (X.length && R > X[X.length - 1] + 25) X.push(R);
  return { xs: X, ys: ys.map(mid) };
}
/* words → cells (by the word's middle) */
function cells(words, xs, ys, dx, dy){
  const rows = []; for (let r = 0; r + 1 < ys.length; r++) rows.push(xs.slice(1).map(() => []));
  words.forEach(wd => {
    const t = String(wd.text || '').trim(); if (!t) return;
    const cx = (wd.x0 + wd.x1) / 2 + dx, cy = (wd.y0 + wd.y1) / 2 + dy;
    let c = -1, r = -1; for (let i = 0; i + 1 < xs.length; i++) if (cx > xs[i] && cx < xs[i + 1]) c = i; for (let i = 0; i + 1 < ys.length; i++) if (cy > ys[i] && cy < ys[i + 1]) r = i;
    if (c >= 0 && r >= 0) rows[r][c].push({ t, x: wd.x0 + dx, y: wd.y0 + dy, h: wd.y1 - wd.y0 });
  });
  return rows.map(row => row.map(ws => {
    ws.sort((a, b) => a.y - b.y || a.x - b.x); const lines = [];
    ws.forEach(wd => { const L = lines.find(l => Math.abs(l.y - wd.y) <= Math.max(6, wd.h * 0.6)); if (L) L.w.push(wd); else lines.push({ y: wd.y, w: [wd] }); });
    return lines.sort((a, b) => a.y - b.y).map(l => l.w.sort((a, b) => a.x - b.x).map(x => x.t).join(' ')).join('\n');
  }));
}
/* twice the size, smoothed (bilinear): the table's small print reads better than at the scan's 200 dpi */
function up2(g){
  const W = g.w * 2, H = g.h * 2, o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const fy = y / 2, y0 = Math.min(g.h - 1, fy | 0), y1 = Math.min(g.h - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < W; x++) { const fx = x / 2, x0 = Math.min(g.w - 1, fx | 0), x1 = Math.min(g.w - 1, x0 + 1), ax = fx - x0;
      o[y * W + x] = (g.px[y0 * g.w + x0] * (1 - ax) * (1 - ay) + g.px[y0 * g.w + x1] * ax * (1 - ay) + g.px[y1 * g.w + x0] * (1 - ax) * ay + g.px[y1 * g.w + x1] * ax * ay) | 0; } }
  return { w: W, h: H, px: o };
}
/* the page's title has changed from month to month: "Design Review – State Reviews", "DBA Design Review Section – Plan Reviews",
   "DBA Design Review – Project Plan Reviews"; the public-school accessibility list that follows it is not ours */
const TITLE_RX = /State\s+Revi[eo]ws?|Plan\s+Revi[eo]ws?|Design\s+Revi[eo]w/i, SCHOOL_RX = /Public\s+School|Accessibility/i;
/* a 400-dpi scan is halved to the 200 dpi the rest is tuned for */
function norm(g){ return g && g.w > 2600 ? PI.half(g) : g; }
async function read(buf, o){
  o = o || {}; const ocr = o.ocr || ocrTesseract, t0 = Date.now(), deadline = o.deadline || t0 + 6 * 60e3;
  const out = { ok: false, pages: [], header: [], ms: 0, tried: 0 };
  try {
    const ps = PI.pages(buf); if (!ps.length) { out.error = 'not a PDF'; return out; }
    let found = -1, turn = 0;
    for (let i = ps.length - 1; i >= 0 && found < 0; i--) {
      if (Date.now() > deadline) { out.error = 'out of time looking for the design review page'; break; }
      const g = norm(PI.gray(ps[i].img)); if (!g) { if (ps[i].img && !/CCITT|Flate|^$/.test(ps[i].img.filter)) out.skipped = (out.skipped || []).concat([(i + 1) + ':' + ps[i].img.filter]); continue; }
      for (const deg of [90, 270, 0]) {
        const r = PI.rotate(PI.half(g), (deg + ps[i].rotate) % 360), strip = PI.crop(r, 0, 0, r.w, Math.round(r.h * 0.14)); out.tried++;
        const t = (await ocr(PI.pgm(strip), { psm: 6 })).text || '';
        if (TITLE_RX.test(t) && !SCHOOL_RX.test(t)) { found = i; turn = (deg + ps[i].rotate) % 360; break; }
      }
    }
    if (found < 0) { out.error = out.error || (out.skipped ? 'no design review page could be read (page ' + out.skipped.join(', page ') + ' is a picture kind this reader cannot open)' : 'no design review page in the report'); return out; }
    /* the page, and any next page that carries on the same table (same turn, a table, not the school list) */
    for (let i = found; i < ps.length && Date.now() < deadline; i++) {
      const g0 = norm(PI.gray(ps[i].img)); if (!g0) break;
      const g = PI.deskew(PI.rotate(g0, i === found ? turn : (turn + ps[i].rotate - ps[found].rotate + 360) % 360)), gr = grid(g);
      if (gr.xs.length < 4 || gr.ys.length < 2) { if (i === found) out.error = 'the design review table\'s lines were not found'; break; }
      if (i > found) { const top = PI.crop(PI.half(g), 0, 0, g.w >> 1, Math.round((g.h >> 1) * 0.14)); const t = (await ocr(PI.pgm(top), { psm: 6 })).text || ''; if (SCHOOL_RX.test(t) || (!TITLE_RX.test(t) && !/Project\s+Number/i.test(t))) break; }
      const x0 = gr.xs[0], y0 = gr.ys[0], tb = PI.crop(g, x0 - 4, y0 - 4, gr.xs[gr.xs.length - 1] - x0 + 8, gr.ys[gr.ys.length - 1] - y0 + 8);
      const r = await ocr(PI.pgm(up2(tb)), { psm: 11 });
      const words = (r.words || []).map(wd => ({ text: wd.text, x0: wd.x0 / 2, x1: wd.x1 / 2, y0: wd.y0 / 2, y1: wd.y1 / 2 }));
      const rows = cells(words, gr.xs, gr.ys, x0 - 4, y0 - 4);
      let body = rows;
      if (/project/i.test((rows[0] || []).join(' ')) && /agency|title/i.test((rows[0] || []).join(' '))) { if (!out.header.length) out.header = rows[0].map(c => c.replace(/\s+/g, ' ').trim()); body = rows.slice(1); }
      out.pages.push({ page: i + 1, rows: body.filter(rw => rw.some(c => c.trim())) });
    }
    out.ok = out.pages.length > 0;
  } catch (e) { out.error = 'OCR: ' + String((e && e.message) || e).slice(0, 160); }
  finally { out.ms = Date.now() - t0; if (!o.ocr) await done(); }
  return out;
}
/* NEARPLAN: the words of a scanned paper's first pages (a town's one- or two-page agenda) → { text, pages, error? } */
async function readText(buf, o){
  o = o || {}; const ocr = o.ocr || ocrTesseract, deadline = o.deadline || Date.now() + 90e3, out = [];
  try {
    for (const p of PI.pages(buf).slice(0, o.pages || 3)) {
      if (Date.now() > deadline) break; if (!p.img) continue;
      let g = PI.gray(p.img); if (!g || g.w < 600 || g.h < 600) continue;
      if (p.rotate) g = PI.rotate(g, p.rotate); const r = await ocr(PI.pgm(norm(g)), { psm: 4 }); if (r && r.text) out.push(String(r.text));
    }
    return { text: out.join('\n').trim(), pages: out.length, error: out.length ? '' : 'its pages are pictures this reader can not open' };
  } catch (e) { return { text: '', pages: 0, error: String(e && e.message || e) }; }
  finally { if (!o.ocr) await done(); }
}
module.exports = { readText, read, grid, cells, ocrTesseract, done };
