// test_PLANTAKEOFF_ui.mjs — patch PLANTAKEOFF in a real browser (Playwright / Chromium), desktop + phone.
//   node tools/tests/test_PLANTAKEOFF_ui.mjs      (screenshots → $SHOTS, default <scratchpad>/plantakeoff; never in the repo)
// Made-up plan PDFs generated here with pdf-lib: a 36×24 in sheet at 1/4"=1'-0" with a 40 × 20 ft room, a 1/8"=1'-0" sheet, an NTS sheet,
// a sheet with two scales (plan + detail) and a resized (non-standard size) sheet. Checks: the sheet's own scale is used automatically and
// shown ("— from the sheet"), a 40 ft wall measures 40 ft at 1/4" and at 1/8" and after zooming, NTS → calibrate first, several scales →
// pick, resized → flagged; area → material list (SF, waste %), labels, highlight, note, drag to move a point / the whole measurement,
// a corrected scale recomputes; downloads: plans · plans with my notes (pdf-lib, markups drawn on + summary + list) · my notes only (PDF,
// CSV) · my material list (PDF, CSV); the ⬇ Scopes panel on a bid job page; no who-sees-it line anywhere in the viewer (owner 12/15).
// patch SUBTKVIEW: the CRM's 📐 Their takeoff on 📊 All bids (read only; desktop + phone; a person the server refuses sees nothing).
import { createRequire } from 'module'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/plantakeoff';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= Math.abs(b) * tol, m + ' (got ' + (Math.round(a * 1000) / 1000) + ', want ' + b + ')');
const PL = require(ROOT + '/vendor/pdf-lib-1.17.1.min.js'), C = require(ROOT + '/planmeasure-core.js');

/* ── made-up plans ── */
async function sheet(w, h, texts, draw){
  const d = await PL.PDFDocument.create(), f = await d.embedFont(PL.StandardFonts.Helvetica), p = d.addPage([w, h]);
  texts.forEach(t => p.drawText(t[0], { x: t[1], y: h - t[2], size: t[3] || 14, font: f }));
  if (draw) draw(p, h);
  return Buffer.from(await d.save());
}
const room = (p, h, x, y, ww, hh) => { const L = (a, b) => p.drawLine({ start: { x: a[0], y: h - a[1] }, end: { x: b[0], y: h - b[1] }, thickness: 2 }); L([x, y], [x + ww, y]); L([x + ww, y], [x + ww, y + hh]); L([x + ww, y + hh], [x, y + hh]); L([x, y + hh], [x, y]); };
const PLANS = {
  q: await sheet(2592, 1728, [['FLOOR PLAN', 1900, 1500], ['SCALE: 1/4" = 1\'-0"', 1900, 1525], ['A-101', 2100, 1600, 28], ['40\'-0"', 620, 380]], (p, h) => room(p, h, 400, 400, 720, 360)),   // 40 × 20 ft at 18 pt/ft
  e: await sheet(1728, 2592, [['SITE PLAN', 1100, 2400], ['SCALE: 1/8" = 1\'-0"', 1100, 2425], ['C-1', 1300, 2500, 28]], (p, h) => room(p, h, 300, 300, 360, 180)),   // 40 × 20 ft at 9 pt/ft
  n: await sheet(1224, 792, [['DOOR DETAILS', 900, 700], ['NOT TO SCALE', 900, 725]], (p, h) => room(p, h, 200, 200, 300, 150)),
  m: await sheet(2592, 1728, [['FLOOR PLAN  SCALE: 1/4" = 1\'-0"', 300, 1300], ['DETAIL 4  SCALE: 3/4" = 1\'-0"', 1700, 1300], ['A-501', 2100, 1600, 28]], (p, h) => room(p, h, 300, 300, 720, 360)),
  r: await sheet(2500, 1700, [['FLOOR PLAN', 1900, 1500], ['SCALE: 1/4" = 1\'-0"', 1900, 1525]], (p, h) => room(p, h, 400, 400, 720, 360)) };
const STORE = {}; let LIST = null;
const HARNESS = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>pt</title></head><body style="margin:0">
<script src="/planmeasure-core.js"></script><script src="/planmeasure.js"></script><script>
var q = new URLSearchParams(location.search), f = q.get('f') || 'q';
window.__dl = [];
var oc = URL.createObjectURL; URL.createObjectURL = function (b) { var u = oc.call(URL, b); window.__lastBlob = b; return u; };
document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[download]'); if (a) { window.__dl.push({ name: a.getAttribute('download'), href: a.href, blob: window.__lastBlob }); } }, true);
window.__h = GCPlanMeasure.open({ file: { name: 'Plan ' + f + '.pdf', type: 'application/pdf', url: '/plan-' + f + '.pdf' }, ownerLabel: 'Sample Flooring Co.', jobName: 'Made-up Clinic',
  load: function () { return fetch('/__store?f=' + f).then(function (r) { return r.json(); }); },
  save: function (doc) { return fetch('/__store?f=' + f, { method: 'POST', body: JSON.stringify(doc) }).then(function (r) { return r.json(); }); } });
</script></body></html>`;
const PACK = { ok: true, jobId: 'J1', title: 'Made-up Clinic', jobScope: 'Furnish and install flooring.', docs: [{ name: 'Scope narrative.pdf', fileRef: 'staff/s/n.pdf' }],
  trades: [{ trade: 'Flooring', text: 'LVP in units', files: [{ name: 'Flooring scope.pdf', fileRef: 'staff/s/f.pdf' }] }, { trade: 'Base', text: 'Rubber base', files: [] }],
  pdfs: [{ name: 'Scopes.pdf', label: 'all', pdf: Buffer.from(C.makePdf([['B', 'Scope of work'], ['', 'LVP in units']]), 'latin1').toString('base64') },
    { name: 'Scope - Flooring.pdf', label: 'Flooring', pdf: Buffer.from(C.makePdf([['B', 'Flooring']]), 'latin1').toString('base64') }, { name: 'Scope - Base.pdf', label: 'Base', pdf: Buffer.from(C.makePdf([['B', 'Base']]), 'latin1').toString('base64') }] };
const JOBPAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>job</title>
<script>localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'made-up' }));</script><script src="/scopedl.js" defer></script></head>
<body style="margin:0;font-family:Inter,Arial"><div style="padding:16px"><h2>Made-up Clinic</h2><div class="fade-in"><button data-zip="1" style="padding:8px 12px">⬇ All plans (ZIP)</button></div></div>
<script>window.addEventListener('load', function () { fetch('/.netlify/functions/subportal', { method: 'POST', body: JSON.stringify({ action: 'takeoffs', op: 'job', jobId: 'J1' }) }); });</script></body></html>`;
let PACKASK = [];
/* patch SUBTKVIEW: the CRM side — a stand-in 📊 All bids sheet + the bid-hub answers (the real role check is in test_PLANTAKEOFF_fn) */
const TKDOC = { pages: { 1: { ppf: 18, label: '1/4"=1\'-0"', sheet: 'A-101', src: 'sheet', ok: true } }, items: [
  { id: 'a1', page: 1, type: 'area', pts: [[400, 400], [1120, 400], [1120, 760], [400, 760]], name: 'LVP — unit 2 living', ppf: 18, scale: '1/4"=1\'-0"' },
  { id: 'l1', page: 1, type: 'line', pts: [[400, 400], [1120, 400]], name: 'Base — north wall', ppf: 18, scale: '1/4"=1\'-0"' },
  { id: 'h1', page: 1, type: 'highlight', pts: [[1200, 400], [1400, 500]], text: 'Floor prep by others?' },
  { id: 'n1', page: 1, type: 'note', pts: [[600, 600]], text: 'Transition at the door', note: 'match sample' },
  { id: 'p1', page: 1, type: 'pen', pts: [[1300, 900], [1500, 1000], [1700, 900]], color: '#DC2626', w: 5 }, { id: 'c1', page: 1, type: 'cloud', pts: [[1300, 1100], [1800, 1300]], color: '#2563EB', w: 3 }] };   /* patch PLANMARK: + two drawn marks */
const TKVIEW = { ok: true, jobId: 'J1', readOnly: true, sub: { id: 'subA', company: 'Sample Flooring Co.', name: 'Pat Example', email: 'pat@flooring.example' },
  docs: [{ file: { name: 'A-101 Floor plan.pdf', type: 'application/pdf' }, url: '/plan-q.pdf', pages: TKDOC.pages, items: TKDOC.items, updatedAt: '2026-12-15T15:00:00Z' }],
  matList: { rows: [{ id: 'r1', item: 'LVP — unit 2 living', qty: 800, unit: 'SF', waste: 10, notes: 'match sample', src: { file: 'A-101 Floor plan.pdf', page: 1, label: 'A-101' } }, { id: 'r2', item: 'Transition strips', qty: 6, unit: 'EA', waste: 0, notes: '' }],
    notes: 'Ask GC about the floor prep.\nUnits 2 and 4 first.', updatedAt: '2026-12-15T15:05:00Z' } };
const BHASK = [];
const CRMPAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>crm</title>
<script src="/planmeasure-core.js"></script><script src="/subtakeoff-ui.js"></script></head><body style="margin:0;font-family:Inter,Arial;background:#fff">
<div id="box" style="padding:12px 16px;max-width:1100px"><h3>📊 All bids — Made-up Clinic</h3><div class="bepj" data-be-proj="P1">📁 Awarded bids go into the estimate of <b>Made-up Clinic</b></div>
<div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%"><tbody>
<tr data-be-bid="k1"><td style="padding:6px"><b>Sample Flooring Co.</b><div>pat@flooring.example</div></td><td style="padding:6px">Flooring</td><td style="padding:6px"><div class="acts"><button>🏆 Award</button></div></td></tr>
<tr data-be-bid="k2"><td style="padding:6px"><b>Other Tile Co.</b><div>sam@tile.example</div></td><td style="padding:6px">Tile</td><td style="padding:6px"><div class="acts"><button>🏆 Award</button></div></td></tr></tbody></table></div></div>
<script>window.addEventListener('load', function () { window._gcSubTk.paint(document.getElementById('box'), 'J1'); });</script></body></html>`;
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__pt.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(HARNESS); }
  if (u.pathname === '/__crm.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(CRMPAGE.replace("'J1'", "'" + (u.searchParams.get('job') || 'J1') + "'")); }
  if (u.pathname === '/.netlify/functions/bid-hub') { BHASK.push({ method: req.method, q: u.search });
    if (u.searchParams.get('subtakeoffs') === 'DENY') { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Only an Owner / admin, an Executive, the office, an estimator or this job\'s PM sees the subs\' takeoffs.' })); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(u.searchParams.get('sub') ? TKVIEW : { ok: true, jobId: 'J1', subs: [{ id: 'subA', company: 'Sample Flooring Co.', email: 'pat@flooring.example', files: 1, items: 4, rows: 2, notes: true, updatedAt: '2026-12-15T15:05:00Z' }] })); }
  if (u.pathname === '/__job.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(JOBPAGE); }
  const m = /^\/plan-(\w)\.pdf$/.exec(u.pathname); if (m && PLANS[m[1]]) { res.writeHead(200, { 'Content-Type': 'application/pdf' }); return res.end(PLANS[m[1]]); }
  if (u.pathname === '/__store') { const k = u.searchParams.get('f');
    if (req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', () => { const d = JSON.parse(b); if (d.matList && d.matList.dirty) LIST = d.matList; delete d.matList; STORE[k] = d; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); }); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(STORE[k] || LIST ? Object.assign({ pages: {}, items: [] }, STORE[k] || {}, { matList: LIST || { rows: [], notes: '' } }) : null)); }
  if (u.pathname === '/.netlify/functions/subportal') { let b = ''; req.on('data', c => b += c); req.on('end', () => { const j = JSON.parse(b || '{}'); PACKASK.push(j);
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j.action === 'scope-pack' ? PACK : j.action === 'file-url' ? { ok: true, file: { downloadUrl: '/plan-q.pdf' } } : { ok: true })); }); return; }
  const allowed = ['/planmeasure.js', '/planmeasure-core.js', '/scopedl.js', '/subtakeoff-ui.js', '/vendor/pdf-lib-1.17.1.min.js', '/planbuilder/vendor/pdfjs/pdf.min.mjs', '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs'];
  if (!allowed.includes(u.pathname)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(u.pathname)] || 'application/octet-stream' }); fs.createReadStream(ROOT + u.pathname).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const { chromium } = require('playwright');
const browser = await chromium.launch();
const errors = [];
async function openPage(vp, f, opt = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: opt.mobile ? 2 : 1, hasTouch: !!opt.mobile, isMobile: !!opt.mobile, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { errors.push('dialog ' + d.type()); d.dismiss(); });
  await page.goto(BASE + '/__pt.html?f=' + f);
  await page.waitForFunction(() => window.__h && window.__h.state().size && document.querySelector('[data-pm-viewport] canvas').width > 100, null, { timeout: 30000 });
  return { ctx, page };
}
const S = page => page.evaluate(() => { const s = window.__h.state(); return { pages: s.doc.pages, items: s.doc.items, pg: s.pg, z: s.view.z, tool: s.tool, sel: s.sel, list: s.list, panel: s.panel }; });
const client = (page, p) => page.evaluate(p => window.__h.toClient(p), p).then(c => [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10]);
async function clickPts(page, pts, touch) { for (const p of pts) { const c = await client(page, p); if (touch) await page.touchscreen.tap(c[0], c[1]); else await page.mouse.click(c[0], c[1]); await page.waitForTimeout(60); } }
const last = st => st.items[st.items.length - 1];
const sugKind = page => page.evaluate(() => { const e = document.querySelector('[data-pm-sug]'); return e && e.style.display !== 'none' ? e.getAttribute('data-pm-sugkind') : ''; });
async function lastDownload(page, n0) { await page.waitForFunction(n => window.__dl.length > n, n0, { timeout: 30000 }); return page.evaluate(async () => { const d = window.__dl[window.__dl.length - 1]; const ab = d.blob ? await d.blob.arrayBuffer() : null; return { name: d.name, href: d.href, b64: ab ? btoa(Array.from(new Uint8Array(ab), c => String.fromCharCode(c)).join('')) : '' }; }); }
const dlCount = page => page.evaluate(() => window.__dl.length);

// ── desktop, 1/4" sheet
let { ctx, page } = await openPage({ width: 1440, height: 900 }, 'q');
await page.waitForFunction(() => window.__h.state().doc.pages[1] && window.__h.state().doc.pages[1].ppf > 0, null, { timeout: 15000 });
let st = await S(page);
ok(st.pages[1].ppf === 18 && st.pages[1].src === 'sheet', 'the sheet\'s own scale (1/4"=1\'-0" from its text) is used at once', st.pages);
ok(/1\/4"=1' — from the sheet/.test(await page.textContent('[data-pm-scalechip]')) && await sugKind(page) === 'sheet', 'shown on screen: "Scale: 1/4"=1\' — from the sheet" (+ ✓ OK / choose another)');
await page.screenshot({ path: SHOTS + '/desktop_1_scale_from_sheet.png' });
await page.click('[data-pm-tool="line"]');
await clickPts(page, [[400, 400], [1120, 400]]); await page.click('[data-pm-finish]');
st = await S(page); near(C.measure(last(st), st.pages[1].ppf).lf, 40, 0.001, '1/4" sheet: the 40 ft wall measures 40 ft');
ok(last(st).ppf === 18 && last(st).scale === '1/4"=1\'', 'the measurement keeps the scale it used');
ok(await sugKind(page) === '', 'the scale banner goes once they measure');
const vb = await page.locator('[data-pm-viewport]').boundingBox(); const rc = await client(page, [400, 580]); await page.mouse.move(rc[0], rc[1]); await page.mouse.wheel(0, -260); await page.waitForTimeout(150);
ok((await S(page)).z > st.z * 1.5, 'zoomed in');
await page.click('[data-pm-tool="line"]');
const zc = await client(page, [400, 400]), zd = await client(page, [400, 760]); ok(zc[1] > vb.y + 50 && zd[1] < vb.y + vb.height - 10 && zc[0] > vb.x + 10, 'the wall is still on screen after zoom', { zc, zd, vb });
await clickPts(page, [[400, 400], [400, 760]]); await page.click('[data-pm-finish]');
st = await S(page); near(C.measure(last(st), 18).lf, 20, 0.001, 'after zooming: the 20 ft wall measures 20 ft');
await page.click('[data-pm-fit]');
// area → name → material list → waste
await page.click('[data-pm-tool="area"]');
await clickPts(page, [[400, 400], [1120, 400], [1120, 760], [400, 760], [400, 400]]);
st = await S(page); near(C.measure(last(st), 18).sf, 800, 0.001, 'area of the 40 × 20 ft room = 800 sq ft');
await page.fill('[data-pm-f="name"]', 'LVP – unit 2 living');
await page.click('[data-pm-tolist]');
st = await S(page);
ok(st.list.rows.length === 1 && st.list.rows[0].unit === 'SF' && Math.abs(st.list.rows[0].qty - 800) < 2 && st.list.rows[0].item === 'LVP – unit 2 living' && st.list.rows[0].src.mid === last(st).id, 'one tap: the area goes on their material list as 800 SF, labelled, linked to the measurement', st.list.rows);
await page.click('[data-pm-listbtn]');
await page.fill('[data-pm-l="waste"]', '10');
ok(/= 8(79|80)(\.\d+)? SF with waste/.test(await page.textContent('[data-pm-lwaste]')), '10 % waste → 880 SF');
await page.click('[data-pm-ladd]'); const items2 = page.locator('[data-pm-l="item"]'); await items2.nth(1).fill('Transition strips'); await page.locator('[data-pm-l="qty"]').nth(1).fill('6');
await page.fill('[data-pm-jobnotes]', 'Ask GC about the floor prep.\nUnits 2 and 4 first.');
await page.waitForFunction(() => window.__h.state().save === 'saved', null, { timeout: 5000 }).catch(() => {});
ok(LIST && LIST.rows.length === 2 && LIST.rows[0].waste === 10 && LIST.rows[1].qty === 6 && /floor prep/.test(LIST.notes), 'the list + job notes are saved (only when changed)', LIST);
await page.screenshot({ path: SHOTS + '/desktop_2_material_list.png' });
const PRIV = /Only you|never see|Only you and GrayCo|Other subs/i;
ok(!PRIV.test(await page.evaluate(() => document.body.innerText)), 'material list: plain labels, no who-sees-it line (no "Only you", no "never see")');
await page.click('[data-pm-listbtn]');
// highlight + note
await page.click('[data-pm-tool="highlight"]'); await clickPts(page, [[1300, 300], [1700, 600]]);
await page.fill('[data-pm-f="text"]', 'Owner furnished – check');
st = await S(page); ok(last(st).type === 'highlight' && last(st).text === 'Owner furnished – check' && last(st).pts.length === 2, 'highlight: two taps → a marked box with its note');
await page.click('[data-pm-done]');
await page.click('[data-pm-tool="note"]'); await clickPts(page, [[1500, 900]]); await page.fill('[data-pm-f="text"]', 'Floor drain here'); await page.click('[data-pm-done]');
// move: select the first line, drag its end point, then drag the whole thing
const line1 = st.items[0].id;
await page.click('[data-pm-tool="pan"]'); await clickPts(page, [[760, 400]]);
st = await S(page); ok(st.sel === line1, 'tap a measurement → selected (handles shown)', st.sel);
let a = await client(page, [1120, 400]), b = await client(page, [1300, 400]);
await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, a[1], { steps: 4 }); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up();
st = await S(page); near(C.measure(st.items[0], 18).lf, 50, 0.01, 'drag its end point → 50 ft');
a = await client(page, [800, 400]); b = await client(page, [800, 500]);
await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(a[0], (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up();
st = await S(page); near(C.measure(st.items[0], 18).lf, 50, 0.01, 'drag the whole line → same length'); ok(Math.abs(st.items[0].pts[0][1] - 500) < 3, 'and it moved', st.items[0].pts);
await page.click('[data-pm-done]');
await page.screenshot({ path: SHOTS + '/desktop_3_markups.png' });
// a corrected scale recomputes what was measured with the old one
await page.click('[data-pm-tool="scale"]'); await page.click('[data-pm-preset="1/8\\"=1\'"]');
st = await S(page); near(C.measure(st.items[0], st.pages[1].ppf).lf, 100, 0.01, 'scale corrected to 1/8" → the 50 ft line is worked out again (100 ft)');
await page.click('[data-pm-tool="scale"]'); await page.click('[data-pm-preset="1/4\\"=1\'"]');
st = await S(page); near(C.measure(st.items[0], st.pages[1].ppf).lf, 50, 0.01, 'back to 1/4" → 50 ft');
// downloads
await page.click('[data-pm-dlbtn]');
await page.screenshot({ path: SHOTS + '/desktop_4_downloads.png' });
let n0 = await dlCount(page); await page.click('[data-pm-dlx="plans"]'); let d = await lastDownload(page, n0);
ok(d.name === 'Plan q.pdf' && Buffer.from(d.b64, 'base64').equals(PLANS.q), 'Download plans → the clean original PDF, byte for byte');
n0 = await dlCount(page); await page.click('[data-pm-dlx="marked"]'); d = await lastDownload(page, n0);
const marked = Buffer.from(d.b64, 'base64'), md = await PL.PDFDocument.load(marked);
ok(/with my marks\.pdf$/.test(d.name) && md.getPageCount() >= 3, 'Plans with my notes → a PDF: the sheet + the takeoff summary + the material list (' + md.getPageCount() + ' pages)');
ok(Math.abs(md.getPage(0).getWidth() - 2592) < 1 && marked.length > PLANS.q.length + 1000, 'the plan sheet keeps its true size, with the markups drawn on');
fs.writeFileSync(SHOTS + '/plan_with_my_notes.pdf', marked);
n0 = await dlCount(page); await page.click('[data-pm-dlx="notes"]'); d = await lastDownload(page, n0);
const notesPdf = Buffer.from(d.b64, 'base64').toString('latin1');
ok(/^my-notes-/.test(d.name) && notesPdf.startsWith('%PDF') && /LVP - unit 2 living/.test(notesPdf) && /Owner furnished - check/.test(notesPdf) && /Floor drain here/.test(notesPdf) && /floor prep/.test(notesPdf) && /page 1/.test(notesPdf) && !/\/Image/.test(notesPdf), 'My notes only (PDF): each note / markup / measurement with its plan file, page and label + the job notes, no sheets');
n0 = await dlCount(page); await page.click('[data-pm-dlx="notescsv"]'); d = await lastDownload(page, n0);
const notesCsv = Buffer.from(d.b64, 'base64').toString('utf8');
ok(/"Plan q\.pdf","A-101","1","Area","LVP – unit 2 living","(799|800)(\.\d+)?","SF"/.test(notesCsv) && /Highlight/.test(notesCsv), 'My notes only (CSV): the measurement list', notesCsv.slice(0, 300));
n0 = await dlCount(page); await page.click('[data-pm-dlx="listcsv"]'); d = await lastDownload(page, n0);
const listCsv = Buffer.from(d.b64, 'base64').toString('utf8');
ok(/"LVP – unit 2 living","(799|800)(\.\d+)?","SF","10","8(79|80)(\.\d+)?"/.test(listCsv) && /"Transition strips","6"/.test(listCsv) && /Units 2 and 4 first/.test(listCsv), 'My material list (CSV): rows, waste, with-waste quantity, job notes', listCsv.slice(0, 300));
n0 = await dlCount(page); await page.click('[data-pm-dlx="list"]'); d = await lastDownload(page, n0);
ok(/^material-list-/.test(d.name) && /8(79|80)(\.\d+)? SF/.test(Buffer.from(d.b64, 'base64').toString('latin1')), 'My material list (PDF)');
await page.evaluate(() => window.__h.close()); await ctx.close();
// view the marked PDF itself (proof the markups are on the sheet)
STORE.v = null; PLANS.v = marked;
({ ctx, page } = await openPage({ width: 1440, height: 900 }, 'v'));
await page.waitForTimeout(600); await page.screenshot({ path: SHOTS + '/desktop_5_plan_with_my_notes_rendered.png' }); await ctx.close();

// ── 1/8" sheet, NTS, two scales, resized
({ ctx, page } = await openPage({ width: 1280, height: 860 }, 'e'));
await page.waitForFunction(() => (window.__h.state().doc.pages[1] || {}).ppf > 0, null, { timeout: 15000 });
await page.click('[data-pm-tool="line"]'); await clickPts(page, [[300, 300], [660, 300]]); await page.click('[data-pm-finish]');
st = await S(page); ok(st.pages[1].ppf === 9, '1/8" sheet read as 9 pt/ft'); near(C.measure(last(st), st.pages[1].ppf).lf, 40, 0.001, '1/8" sheet: the 40 ft wall measures 40 ft');
await ctx.close();
({ ctx, page } = await openPage({ width: 1280, height: 860 }, 'n'));
await page.waitForFunction(() => document.querySelector('[data-pm-sug]') && document.querySelector('[data-pm-sug]').getAttribute('data-pm-sugkind'), null, { timeout: 15000 });
ok(await sugKind(page) === 'nts' && /NOT TO SCALE/.test(await page.textContent('[data-pm-sug]')), 'NTS sheet: says so and asks for a known dimension first');
await page.screenshot({ path: SHOTS + '/desktop_6_nts.png' });
await page.click('[data-pm-tool="line"]'); await clickPts(page, [[200, 200]]);
st = await S(page); ok(st.items.length === 0 && st.tool === 'scale', 'measuring before a scale → nothing drawn, the scale panel opens');
await page.click('[data-pm-calib]'); await clickPts(page, [[200, 200], [500, 200]]); await page.fill('[data-pm-known]', "20'"); await page.click('[data-pm-knownset]');
st = await S(page); near(st.pages[1].ppf, 15, 0.001, 'calibrated on a known 20 ft dimension'); ok(st.pages[1].src === 'calibrated', 'kept as calibrated');
await ctx.close();
({ ctx, page } = await openPage({ width: 1280, height: 860 }, 'm'));
await page.waitForFunction(() => document.querySelector('[data-pm-sug]') && document.querySelector('[data-pm-sug]').getAttribute('data-pm-sugkind') === 'many', null, { timeout: 15000 });
ok(await page.locator('[data-pm-sugpick]').count() === 2, 'a sheet with a plan + a detail scale: both offered to pick');
await page.screenshot({ path: SHOTS + '/desktop_7_two_scales.png' });
await page.click('[data-pm-sugpick="3/4\\"=1\'"]'); st = await S(page); ok(st.pages[1].ppf === 54, 'picked the detail\'s 3/4"=1\' scale');
await ctx.close();
({ ctx, page } = await openPage({ width: 1280, height: 860 }, 'r'));
await page.waitForFunction(() => (window.__h.state().doc.pages[1] || {}).ppf > 0, null, { timeout: 15000 });
await page.click('[data-pm-sugok]').catch(() => {}); await page.waitForTimeout(100);
ok(await sugKind(page) === 'resized' && /not a standard plan sheet size/.test(await page.textContent('[data-pm-sug]')), 'a resized PDF (34.7 × 23.6 in) → flagged, with "check with a known dimension"');
await page.screenshot({ path: SHOTS + '/desktop_8_resized.png' });
await ctx.close();

// ── phone 390 × 844 (touch)
delete STORE.q;
({ ctx, page } = await openPage({ width: 390, height: 844 }, 'q', { mobile: true }));
await page.waitForFunction(() => (window.__h.state().doc.pages[1] || {}).ppf > 0, null, { timeout: 15000 });
await page.screenshot({ path: SHOTS + '/phone_1_scale_from_sheet.png' });
await page.tap('[data-pm-tool="line"]'); await clickPts(page, [[400, 400], [1120, 400]], true); await page.tap('[data-pm-finish]');
st = await S(page); near(C.measure(last(st), st.pages[1].ppf).lf, 40, 0.001, 'phone: the 40 ft wall measures 40 ft (touch)');
await page.tap('[data-pm-tolist]'); st = await S(page); ok(st.list.rows.some(r => r.unit === 'LF' && Math.abs(r.qty - 40) < 0.01 && r.src.mid === last(st).id), 'phone: the length goes on the list as 40 LF (updates the same row, never a duplicate)', st.list.rows);
await page.screenshot({ path: SHOTS + '/phone_2_measure.png' });
await page.tap('[data-pm-done]');
await page.tap('[data-pm-listbtn]'); await page.waitForTimeout(150); await page.screenshot({ path: SHOTS + '/phone_3_material_list.png' });
await page.tap('[data-pm-dlbtn]'); await page.waitForTimeout(150); await page.screenshot({ path: SHOTS + '/phone_4_downloads.png' });
ok(!PRIV.test(await page.evaluate(() => document.body.innerText)), 'phone downloads panel: no who-sees-it line');
ok(await page.locator('[data-pm-dlx]').count() === 6, 'phone: the 6 downloads (plans · with my notes · my notes PDF / CSV · list PDF / CSV)');
const ow = await page.evaluate(() => document.documentElement.scrollWidth); ok(ow <= 392, 'phone: no sideways scroll (' + ow + ')');
await ctx.close();

// ── ⬇ Scopes on a bid job (phone)
const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true }); const jp = await c2.newPage();
jp.on('pageerror', e => errors.push(String(e))); jp.on('dialog', d2 => { errors.push('dialog'); d2.dismiss(); });
await jp.goto(BASE + '/__job.html'); await jp.waitForSelector('[data-scopedl-btn="J1"]', { timeout: 10000 });
ok(!PACKASK.some(x => x.action === 'scope-pack'), '⬇ Scopes: nothing asked of the server before the tap');
await jp.tap('[data-scopedl-btn]'); await jp.waitForSelector('[data-scopedl-pdf="all"]');
ok(await jp.locator('[data-scopedl-pdf]').count() === 3 && await jp.locator('[data-scopedl-file]').count() === 2, '⬇ Scopes: all-in-one + one PDF per trade + the original scope files');
const [dl] = await Promise.all([jp.waitForEvent('download'), jp.tap('[data-scopedl-pdf="all"]')]);
ok(/Scopes\.pdf$/.test(dl.suggestedFilename()), 'the scopes PDF downloads');
await jp.screenshot({ path: SHOTS + '/phone_5_scopes.png' });
await c2.close();

// ── patch SUBTKVIEW: the CRM's 📐 Their takeoff (desktop + phone)
for (const vp of [{ name: 'desktop', v: { width: 1366, height: 860 } }, { name: 'phone', v: { width: 390, height: 844 }, mobile: true }]) {
  const c3 = await browser.newContext({ viewport: vp.v, isMobile: !!vp.mobile, hasTouch: !!vp.mobile, deviceScaleFactor: vp.mobile ? 2 : 1 }); const cp = await c3.newPage();
  cp.on('pageerror', e => errors.push(String(e))); cp.on('dialog', d3 => { errors.push('dialog'); d3.dismiss(); });
  BHASK.length = 0;
  await cp.goto(BASE + '/__crm.html'); await cp.waitForSelector('[data-subtk-bar="J1"] [data-subtk-open="subA"]', { timeout: 10000 });
  ok(await cp.locator('tr[data-be-bid="k1"] [data-subtk-row="subA"]').count() === 1 && await cp.locator('tr[data-be-bid="k2"] [data-subtk-row]').count() === 0, vp.name + ': "📐 Their takeoff" on the bid row of the sub who has one (not on the others)');
  if (vp.mobile) await cp.tap('tr[data-be-bid="k1"] [data-subtk-row]'); else await cp.click('tr[data-be-bid="k1"] [data-subtk-row]');
  await cp.waitForSelector('#gc-subtk [data-subtk-list]', { timeout: 10000 });
  const txt = await cp.textContent('#gc-subtk');
  ok(/Their takeoff — Sample Flooring Co\./.test(txt) && /Read only/.test(txt), vp.name + ': 📐 Their takeoff — the sub, marked 🔒 Read only');
  ok(await cp.locator('#gc-subtk [data-subtk-item]').count() === 4 && /800 sq ft|800 SF/i.test(txt) && /40' ?0?"?/.test(txt) && /1\/4"=1'-0"/.test(txt) && /LVP — unit 2 living/.test(txt) && /Base — north wall/.test(txt), vp.name + ': measurements with labels, quantities and the scale each was measured at', txt.slice(0, 400));
  ok(/Floor prep by others\?/.test(txt) && /Transition at the door/.test(txt) && /Highlight/.test(txt) && /Note/.test(txt), vp.name + ': highlights and text notes');
  ok(/Ask GC about the floor prep\./.test(txt) && /880 SF/.test(txt) && /10%/.test(txt) && /Transition strips/.test(txt), vp.name + ': job notes + material list (10 % waste → 880 SF)');
  ok(await cp.locator('#gc-subtk input, #gc-subtk textarea, #gc-subtk select, #gc-subtk [contenteditable]').count() === 0, vp.name + ': nothing to edit (read only)');
  /* patch PLANMARK: 🖍 See it on the plan → the plan with their marks, read only, over the sheet; Esc / ✕ closes only the plan */
  ok(/2 drawn marks/.test(txt), vp.name + ': "+ 2 drawn marks" is said, not listed as measurements', txt.slice(0, 300));
  if (vp.mobile) await cp.tap('[data-subtk-plan="0"]'); else await cp.click('[data-subtk-plan="0"]');
  await cp.waitForFunction(() => { const c = document.querySelector('.gcpm [data-pm-viewport] canvas'); return c && c.width > 100 && document.querySelectorAll('.gcpm-svg [data-pm-item]').length >= 6; }, null, { timeout: 30000 }).catch(() => {});
  const pv = await cp.evaluate(() => { const g = document.querySelector('.gcpm'), q = g && document.elementFromPoint(innerWidth / 2, innerHeight / 2); return { top: !!(q && g.contains(q)), marks: document.querySelectorAll('.gcpm-svg [data-pm-item]').length, tools: [...document.querySelectorAll('.gcpm [data-pm-tool]')].filter(b => b.getClientRects().length && !/^(pan|select)$/.test(b.getAttribute('data-pm-tool'))).length, t: g ? g.innerText : '' }; });
  ok(pv.top && pv.marks >= 6 && pv.tools === 0 && /Sample Flooring Co\./.test(pv.t), vp.name + ': 🖍 See it on the plan → their marks on the sheet, nothing to draw with', pv);
  await cp.screenshot({ path: SHOTS + '/' + vp.name + '_crm_marks_on_plan.png' }); await cp.click('.gcpm [data-pm-close]'); await cp.waitForTimeout(300); ok(!(await cp.locator('.gcpm').count()) && await cp.locator('#gc-subtk').count() === 1, vp.name + ': ✕ goes back to their takeoff');
  for (const x of ['notes', 'notescsv', 'list', 'listcsv']) { if (vp.mobile) await cp.tap('[data-subtk-x="' + x + '"]'); else await cp.click('[data-subtk-x="' + x + '"]'); }
  const lastDl = await cp.evaluate(() => window.__gcSubTkLast);
  ok(lastDl && /Sample Flooring Co\. - Made-up Clinic - material list\.csv|Sample Flooring Co\. - bid job - material list\.csv/.test(lastDl.name) && /"880"/.test(lastDl.text), vp.name + ': ⬇ notes PDF / CSV and material list PDF / CSV', lastDl && lastDl.name);
  ok(BHASK.every(a => a.method === 'GET'), vp.name + ': only reads (GET) — nothing saved, nothing stamped', BHASK);
  if (vp.mobile) { const w3 = await cp.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('gc-subtk').scrollWidth)); ok(w3 <= 392, 'phone: no sideways scroll (' + w3 + ')'); }
  await cp.screenshot({ path: SHOTS + '/' + vp.name + '_crm_their_takeoff.png' });
  await cp.evaluate(() => { document.getElementById('gc-subtk').scrollTop = 99999; }); await cp.waitForTimeout(100);
  await cp.screenshot({ path: SHOTS + '/' + vp.name + '_crm_their_takeoff_list.png' });
  await cp.click('[data-subtk="close"]'); ok(!(await cp.locator('#gc-subtk').count()), vp.name + ': ✕ closes');
  await cp.screenshot({ path: SHOTS + '/' + vp.name + '_crm_all_bids_bar.png' });
  await c3.close();
}
{ const c4 = await browser.newContext({ viewport: { width: 1366, height: 860 } }); const dp = await c4.newPage(); dp.on('pageerror', e => errors.push(String(e)));
  await dp.goto(BASE + '/__crm.html?job=DENY'); await dp.waitForTimeout(800);
  ok(await dp.locator('[data-subtk-bar], [data-subtk-row]').count() === 0, 'a person the server refuses (a PM not on the job, …): nothing shown on 📊 All bids');
  await c4.close(); }

ok(errors.length === 0, 'no page errors / dialogs', errors);
await browser.close(); server.close();
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' PLANTAKEOFF_ui ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
