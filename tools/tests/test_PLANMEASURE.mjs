// patch PLANMEASURE: node tools/tests/test_PLANMEASURE.mjs
// The plan viewer + takeoff tools (planmeasure.js / planmeasure-core.js) and the saved takeoffs (subportal.js takeoffsAct):
//   1. the math: scales (architectural + engineering), feet-inches to 1/8", typed lengths, scale notes, pitch factor, deducts, totals, PDF.
//   2. privacy: sub A's takeoff is never read by sub B; GrayCo staff read a sub's takeoff read-only (an in-memory database, no network).
//   3. the browser (Playwright, a generated plan PDF: a 100 × 50 ft rectangle at 1/8"=1' with a 100'-0" dimension, and a 1/4"=1' sheet):
//      title-block scale suggestion, calibration on the dimension (±1%), linear / area / deduct / roof pitch / count / perimeter / wall,
//      undo / redo, CSV + PDF export, save + reload, per-sheet scale, rotate, iPad touch (tap + pinch), phone, staff read-only.
// Screenshots → <scratchpad>/shots/planmeasure_*.png (SHOTS env to change).
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= Math.abs(b) * tol, m + ' — got ' + a + ', want ' + b + ' ±' + (tol * 100) + '%');

// ─────────────────────────────────────────────────────────── 1. the math
const C = require(ROOT + '/planmeasure-core.js');
const labels = C.SCALES.map(s => s.label);
['1/16"=1\'', '3/32"=1\'', '1/8"=1\'', '3/16"=1\'', '1/4"=1\'', '3/8"=1\'', '1/2"=1\'', '3/4"=1\'', '1"=1\'', '1-1/2"=1\'', '3"=1\'',
  '1"=10\'', '1"=20\'', '1"=30\'', '1"=40\'', '1"=50\'', '1"=60\'', '1"=80\'', '1"=100\''].forEach(l => ok(labels.includes(l), 'scale list has ' + l));
ok(C.scaleByLabel('1/8"=1\'').ppf === 9 && C.scaleByLabel('1"=20\'').ppf === 3.6 && C.scaleByLabel('3"=1\'').ppf === 216, 'ppf of 1/8"=1\' / 1"=20\' / 3"=1\'');
ok(C.fmtFtIn(12 + 4.375 / 12) === '12\' 4 3/8"', 'feet-inches to 1/8": ' + C.fmtFtIn(12 + 4.375 / 12));
ok(C.fmtFtIn(100) === '100\' 0"' && C.fmtFtIn(1 / 96) === '0\' 1/8"' && C.fmtFtIn(5.5 / 12) === '0\' 5 1/2"' && C.fmtFtIn(0.99999) === '1\' 0"', 'feet-inches edge cases');
ok(C.fmtFtIn(10 + 0.06 / 12) === '10\' 0"' && C.fmtFtIn(10 + 0.07 / 12) === '10\' 1/8"', 'rounds to the nearest 1/8"');
ok(C.parseLen('12\' 4 3/8"') === 12 + 4.375 / 12 && C.parseLen('12\'-6"') === 12.5 && C.parseLen('100') === 100 && C.parseLen('150"') === 12.5 && C.parseLen('12 ft 4 in') === 12 + 4 / 12 && C.parseLen('3/8"') === 0.375 / 12, 'typed lengths');
ok(C.parseLen('abc') === null && C.parseLen('') === null, 'bad lengths → null');
const ds = C.detectScale('FLOOR PLAN  SCALE: 1/8" = 1\'-0"   A-101');
ok(ds && ds.ppf === 9 && ds.label === '1/8"=1\'', 'title-block scale read: ' + JSON.stringify(ds));
ok(C.detectScale('SCALE 1" = 20\'-0"').ppf === 3.6 && C.detectScale('DETAIL 1 1/2" = 1\'-0"').ppf === 108 && C.detectScale('SCALE: N.T.S.') === null, 'engineering / 1 1/2" / NTS');
ok(C.sheetNumber('GRAYCO  SHEET A-101') === 'A-101', 'sheet number');
near(C.pitchFactor('6/12'), 1.118034, 1e-5, 'pitch factor 6/12'); near(C.pitchFactor('12/12'), Math.SQRT2, 1e-6, 'pitch factor 12/12'); ok(C.pitchFactor('') === 1, 'no pitch → 1');
const rect = [[0, 0], [900, 0], [900, 450], [0, 450]];
const m1 = C.measure({ type: 'area', pts: rect, deducts: [[[0, 0], [90, 0], [90, 90], [0, 90]]], pitch: '6/12' }, 9);
near(m1.grossSf, 5000, 1e-9, 'gross area'); near(m1.sf, 4900, 1e-9, 'net area after deduct'); near(m1.slopedSf, 4900 * 1.118034, 1e-6, 'sloped area'); near(m1.squares, 49 * 1.118034, 1e-6, 'squares'); near(m1.lf, 300, 1e-9, 'area perimeter');
near(C.measure({ type: 'wall', pts: [[0, 0], [900, 0]], height: 8 }, 9).wallSf, 800, 1e-9, 'wall SF = LF × height');
near(C.measure({ type: 'perimeter', pts: rect }, 9).lf, 300, 1e-9, 'perimeter closes the outline');
ok(C.measure({ type: 'count', pts: [[1, 1], [2, 2]] }, 0).ea === 2 && JSON.stringify(C.measure({ type: 'line', pts: rect }, 0)) === '{}', 'count needs no scale; length does');
const pdfTxt = C.pdfSummary({ pages: { 1: { ppf: 9, label: '1/8"=1\'' } }, items: [{ type: 'line', page: 1, pts: [[0, 0], [900, 0]], name: 'Base' }] }, { fileName: 'x.pdf' });
ok(pdfTxt.startsWith('%PDF-1.4') && pdfTxt.includes('Base') && pdfTxt.includes("100' 0") && /%%EOF\s*$/.test(pdfTxt), 'PDF summary is a PDF with the measurements');

// ─────────────────────────────────────────────────────────── 2. privacy (subportal.js takeoffsAct, in-memory sp_rows)
process.env.SUPABASE_URL = 'https://db.example.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
const DB = new Map();
const put = (collection, id, data, extra) => DB.set(collection + '/' + id, Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data }, extra || {}));
put('jobs', 'J1', { id: 'J1', title: 'Test job', status: 'open', visibility: 'public', plans: [{ name: 'plan.pdf', subsVisible: true }] });
put('plans', 'J1', { items: [{ name: 'plan.pdf', type: 'application/pdf', subsVisible: true }] });
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(String(u));
  const res = (code, body) => ({ ok: code < 300, status: code, json: async () => body, text: async () => JSON.stringify(body) });
  if (!url.pathname.endsWith('/sp_rows')) return res(200, []);
  if ((o.method || 'GET') === 'POST') { JSON.parse(o.body).forEach(r => DB.set(r.key, r)); return res(201, []); }
  const f = [...url.searchParams.entries()].filter(([k]) => ['key', 'collection', 'user_id', 'job_id', 'email', 'id'].includes(k));
  const rows = [...DB.values()].filter(r => f.every(([k, v]) => v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('in.(') ? v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(r[k])) : true));
  return res(200, rows);
};
const SP = require(ROOT + '/netlify/functions/subportal.js')._pm;
const subA = { email: 'a@sub.test', isSub: true, approved: true, isAdmin: false, profile: { id: 'subA', email: 'a@sub.test', role: 'sub', trades: [] } };
const subB = { email: 'b@sub.test', isSub: true, approved: true, isAdmin: false, profile: { id: 'subB', email: 'b@sub.test', role: 'sub', trades: [] } };
const staff = { email: 'est@grayco.test', isAdmin: true, isSub: false, approved: true, profile: null, staff: { role: 'admin' } };
const file = { name: 'plan.pdf', type: 'application/pdf' };
const docA = { pages: { 1: { ppf: 9, label: '1/8"=1\'' } }, items: [{ id: 'a1', page: 1, type: 'area', pts: rect, name: 'Slab', color: '#059669', pitch: '6/12', deducts: [[[0, 0], [90, 0], [90, 90]]] }] };
const r1 = await SP.takeoffsAct(subA, { op: 'put', jobId: 'J1', file, doc: docA });
ok(r1.ok && r1.saved === 1, 'sub A saves a takeoff');
const gA = await SP.takeoffsAct(subA, { op: 'get', jobId: 'J1', file });
ok(gA.doc && gA.doc.items.length === 1 && gA.doc.items[0].pitch === '6/12' && gA.doc.items[0].deducts.length === 1 && gA.doc.items[0].color === '#059669', 'sub A reads it back (pitch, cut-out, color kept)');
const gB = await SP.takeoffsAct(subB, { op: 'get', jobId: 'J1', file });
ok(gB.doc === null, 'sub B cannot read sub A\'s takeoff (same job, same plan)');
const gB2 = await SP.takeoffsAct(subB, { op: 'get', jobId: 'J1', file, sub: 'subA' });
ok(gB2.doc === null, 'sub B asking for sub A by id still gets only their own');
const jB = await SP.takeoffsAct(subB, { op: 'job', jobId: 'J1', sub: 'subA' });
ok(jB.plans.length === 0 && jB.totals.length === 0, 'sub B\'s job list shows none of sub A\'s takeoffs');
await SP.takeoffsAct(subB, { op: 'put', jobId: 'J1', file, doc: { pages: {}, items: [{ id: 'b1', page: 1, type: 'count', pts: [[1, 1]] }] } });
const gA2 = await SP.takeoffsAct(subA, { op: 'get', jobId: 'J1', file });
ok(gA2.doc.items.length === 1 && gA2.doc.items[0].id === 'a1', 'sub B saving does not touch sub A\'s takeoff');
const sA = await SP.takeoffsAct(staff, { op: 'get', jobId: 'J1', file, sub: 'subA' });
ok(sA.doc && sA.doc.items[0].id === 'a1', 'GrayCo staff read sub A\'s takeoff');
const sJ = await SP.takeoffsAct(staff, { op: 'job', jobId: 'J1', sub: 'subA' });
ok(sJ.plans.length === 1 && sJ.plans[0].file.name === 'plan.pdf' && sJ.totals.some(t => t.unit === 'SQ'), 'staff list a sub\'s takeoff files + totals (roof squares)');
let denied = ''; try { await SP.takeoffsAct(staff, { op: 'put', jobId: 'J1', file, sub: 'subA', doc: { items: [] } }); } catch (e) { denied = e.message; }
ok(/read-only/.test(denied), 'staff cannot save over a sub\'s takeoff: ' + denied);
const gStaffOwn = await SP.takeoffsAct(staff, { op: 'get', jobId: 'J1', file });
ok(gStaffOwn.doc === null, 'staff\'s own takeoff (gc) is separate from the subs\'');
let d2 = ''; try { await SP.takeoffsAct(subA, { op: 'get', jobId: 'J1', file: { name: 'secret.pdf' } }); } catch (e) { d2 = e.message; }
ok(/not open to you/.test(d2), 'a sub cannot open a takeoff on a plan file not shared with subs');
ok([...DB.values()].filter(r => r.collection === 'takeoffs').every(r => !/price|cost|amount/i.test(JSON.stringify(r.data))), 'takeoffs hold no prices');
globalThis.fetch = realFetch;

// ─────────────────────────────────────────────────────────── 3. the browser
// a plan PDF: sheet 1 = 24×18 in at 1/8"=1' (100 × 50 ft rectangle = 900 × 450 pt, 100'-0" dimension); sheet 2 = 1/4"=1' (a 20 ft line)
function makePdf() {
  const W = 1728, H = 1296, Y = y => H - y;   // page units with y down → PDF y up
  const s1 = ['2 w', `300 ${Y(546)} m 1200 ${Y(546)} l 1200 ${Y(996)} l 300 ${Y(996)} l h S`, '0.7 w', `300 ${Y(500)} m 1200 ${Y(500)} l S`, `300 ${Y(490)} m 300 ${Y(540)} l S`, `1200 ${Y(490)} m 1200 ${Y(540)} l S`,
    `400 ${Y(600)} m 490 ${Y(600)} l 490 ${Y(690)} l 400 ${Y(690)} l h S`,
    `BT /F1 18 Tf 1 0 0 1 720 ${Y(492)} Tm (100'-0") Tj ET`, `BT /F1 14 Tf 1 0 0 1 1350 ${Y(1180)} Tm (FLOOR PLAN) Tj ET`, `BT /F1 14 Tf 1 0 0 1 1350 ${Y(1205)} Tm (SCALE: 1/8" = 1'-0") Tj ET`,
    `BT /F1 24 Tf 1 0 0 1 1500 ${Y(1250)} Tm (A-101) Tj ET`, `1300 ${Y(1150)} m 1700 ${Y(1150)} l 1700 ${Y(1270)} l 1300 ${Y(1270)} l h S`].join('\n');
  const s2 = ['2 w', `200 ${Y(400)} m 560 ${Y(400)} l S`, `BT /F1 14 Tf 1 0 0 1 330 ${Y(390)} Tm (20'-0") Tj ET`, `BT /F1 14 Tf 1 0 0 1 1350 ${Y(1205)} Tm (SCALE: 1/4" = 1'-0") Tj ET`, `BT /F1 24 Tf 1 0 0 1 1500 ${Y(1250)} Tm (A-102) Tj ET`].join('\n');
  const objs = [null, '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 6 0 R] /Count 2 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>`, `<< /Length ${s1.length} >>\nstream\n${s1}\nendstream`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R >> >> /Contents 7 0 R >>`, `<< /Length ${s2.length} >>\nstream\n${s2}\nendstream`];
  let out = '%PDF-1.4\n'; const offs = [];
  for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const x = out.length; out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const PDF = makePdf();
const STORE = {};   // the test server's own store: { "<sub>": doc } (the real per-sub rules are checked in part 2)
const HARNESS = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>pm</title></head><body>
<script src="/planmeasure-core.js"></script><script src="/planmeasure.js"></script><script>
var q = new URLSearchParams(location.search), sub = q.get('sub') || 'subA', ro = q.get('ro') === '1';
window.__saves = 0;
window.__h = GCPlanMeasure.open({ file: { name: 'Sample plans.pdf', type: 'application/pdf', url: '/plan.pdf' }, readOnly: ro, ownerLabel: ro ? 'takeoff by Sample Sub' : '',
  load: function(){ return fetch('/__store?sub=' + sub).then(function(r){ return r.json(); }); },
  save: ro ? null : function(doc){ window.__saves++; return fetch('/__store?sub=' + sub, { method: 'POST', body: JSON.stringify(doc) }).then(function(r){ return r.json(); }); },
  onClose: function(){ window.__closed = true; } });
</script></body></html>`;
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.pdf': 'application/pdf' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (u.pathname === '/__pm.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(HARNESS); }
  if (u.pathname === '/plan.pdf') { res.writeHead(200, { 'Content-Type': 'application/pdf' }); return res.end(PDF); }
  if (u.pathname === '/__store') {
    const k = u.searchParams.get('sub');
    if (req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', () => { STORE[k] = JSON.parse(b); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); }); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(STORE[k] || null));
  }
  const allowed = ['/planmeasure.js', '/planmeasure-core.js', '/planbuilder/vendor/pdfjs/pdf.min.mjs', '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs'];
  if (!allowed.includes(u.pathname)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(u.pathname)] }); fs.createReadStream(ROOT + u.pathname).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const { chromium } = require('playwright');
const browser = await chromium.launch();
const errors = [];
async function openPage(vp, opt = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: !!opt.touch, isMobile: !!opt.mobile, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => { errors.push('dialog ' + d.type()); d.dismiss(); });
  await page.goto(BASE + '/__pm.html' + (opt.qs || ''));
  await page.waitForFunction(() => window.__h && window.__h.state().size && document.querySelector('[data-pm-viewport] canvas').width > 100, null, { timeout: 30000 });
  return { ctx, page };
}
const S = page => page.evaluate(() => { const s = window.__h.state(); return { pages: s.doc.pages, items: s.doc.items, pg: s.pg, z: s.view.z, tool: s.tool, sel: s.sel, save: s.save, undo: s.undo.length }; });
const client = (page, p) => page.evaluate(p => window.__h.toClient(p), p).then(c => [Math.round(c[0]), Math.round(c[1])]);
async function clickPts(page, pts, opt = {}) { for (const p of pts) { const c = await client(page, p); if (opt.touch) await page.touchscreen.tap(c[0], c[1]); else await page.mouse.click(c[0], c[1]); await page.waitForTimeout(40); } }
const qty = (it, ppf) => C.measure(it, ppf);
const R = { tl: [300, 546], tr: [1200, 546], br: [1200, 996], bl: [300, 996] };

// ── desktop 1440 × 900
let { ctx, page } = await openPage({ width: 1440, height: 900 });
await page.waitForSelector('[data-pm-sug] [data-pm-sugok]', { timeout: 15000 });
ok((await page.textContent('[data-pm-sug]')).includes('1/8"=1\''), 'the 1/8"=1\' scale note is suggested from the title block');
await page.screenshot({ path: SHOTS + '/planmeasure_desktop_detect.png' });
ok(await page.locator('[data-pm-sheet]').count() === 2, 'sheet list shows both sheets');
// calibrate on the 100'-0" dimension instead of taking the suggestion
await page.click('[data-pm-tool="scale"]');
ok(await page.locator('[data-pm-preset]').count() === 19, 'the scale panel lists 11 architectural + 8 engineering scales');
await page.click('[data-pm-calib]');
await clickPts(page, [[300, 500], [1200, 500]]);
await page.fill('[data-pm-known]', "100'");
await page.click('[data-pm-knownset]');
let st = await S(page);
near(st.pages[1].ppf, 9, 0.01, 'calibration on the 100\' dimension → 1/8"=1\' (9 pt/ft)');
const calibErr = Math.abs(st.pages[1].ppf - 9) / 9 * 100;
// linear (polyline): top + right edges = 150 ft
await page.click('[data-pm-tool="line"]');
await clickPts(page, [R.tl, R.tr, R.br]);
await page.click('[data-pm-finish]');
st = await S(page); let it = st.items[st.items.length - 1];
near(qty(it, st.pages[1].ppf).lf, 150, 0.01, 'linear polyline = 150 ft');
const lineLabel = await page.textContent('[data-pm-qty]');
ok(/^1(49|50)' \d+( \d\/\d)?"/.test(lineLabel.trim()), 'length shows feet-inches to 1/8": ' + lineLabel.trim().slice(0, 30));
await page.fill('[data-pm-f="name"]', 'Footing'); await page.fill('[data-pm-f="note"]', 'north + east');
await page.click('[data-pm-color="#DC2626"]');
st = await S(page); it = st.items[st.items.length - 1];
ok(it.name === 'Footing' && it.note === 'north + east' && it.color === '#DC2626', 'name, note and color saved on the measurement');
// area (close by clicking the first point) → 5000 sf; then a 10×10 ft cut-out → 4900; then roof pitch 6/12
await page.click('[data-pm-tool="area"]');
await clickPts(page, [R.tl, R.tr, R.br, R.bl, R.tl]);
st = await S(page); it = st.items[st.items.length - 1];
ok(it.type === 'area' && it.pts.length === 4, 'clicking the first point closes the area');
near(qty(it, st.pages[1].ppf).sf, 5000, 0.01, 'area 100 × 50 ft = 5,000 sq ft');
await page.click('[data-pm-deduct]');
await clickPts(page, [[400, 600], [490, 600], [490, 690], [400, 690]]);
await page.click('[data-pm-finish]');
st = await S(page); it = st.items.find(x => x.id === it.id);
near(qty(it, st.pages[1].ppf).sf, 4900, 0.01, 'area minus the 10 × 10 ft cut-out = 4,900 sq ft');
await page.fill('[data-pm-f="pitch"]', '6/12');
st = await S(page); it = st.items.find(x => x.id === it.id);
const q2 = qty(it, st.pages[1].ppf);
near(q2.slopedSf, 4900 * 1.118034, 0.01, 'roof pitch 6/12 → sloped area'); near(q2.squares, 54.78, 0.01, 'roof squares');
ok((await page.getAttribute('[data-pm-factor]', 'data-pm-factor')) === '1.1180', 'pitch factor shown 1.1180');
// count: 3 markers
await page.click('[data-pm-tool="count"]');
await clickPts(page, [[500, 700], [700, 700], [900, 700]]);
await page.click('[data-pm-countdone]');
st = await S(page); it = st.items[st.items.length - 1];
ok(it.type === 'count' && it.pts.length === 3, 'count = 3 EA');
// perimeter: 300 ft
await page.click('[data-pm-tool="perimeter"]');
await clickPts(page, [R.tl, R.tr, R.br, R.bl]);
await page.keyboard.press('Enter');
st = await S(page); it = st.items[st.items.length - 1];
near(qty(it, st.pages[1].ppf).lf, 300, 0.01, 'perimeter = 300 ft');
// wall: 100 ft × 8 ft = 800 sf
await page.click('[data-pm-tool="wall"]');
await clickPts(page, [R.bl, R.br]);
await page.click('[data-pm-finish]');
await page.fill('[data-pm-f="height"]', '8');
st = await S(page); it = st.items[st.items.length - 1];
ok(it.type === 'wall', 'wall measurement made');
near(qty(it, st.pages[1].ppf).wallSf, 800, 0.01, 'wall 100 ft × 8 ft = 800 sq ft');
const nItems = st.items.length;
// undo / redo / delete
await page.click('[data-pm-done]');
await page.click('[data-pm-undo]'); await page.click('[data-pm-undo]');
st = await S(page); const afterUndo = st.items.length;
await page.click('[data-pm-redo]'); await page.click('[data-pm-redo]');
st = await S(page);
ok(afterUndo < nItems && st.items.length === nItems && st.items[nItems - 1].height === 8, 'undo / redo (' + nItems + ' → ' + afterUndo + ' → ' + st.items.length + ')');
// running totals panel + labels on the sheet
ok(await page.locator('[data-pm-tot="line"]').count() === 1 && await page.locator('[data-pm-tot="roof"]').count() === 1 && await page.locator('[data-pm-tot="count"]').count() === 1 && await page.locator('[data-pm-tot="wall"]').count() === 1, 'running totals per tool');
ok(/sq/.test(await page.textContent('[data-pm-tot="roof"]')), 'roof total in squares');
ok(await page.locator('svg.gcpm-svg text').count() >= 5, 'labels drawn on the sheet');
// exports
const [dl1] = await Promise.all([page.waitForEvent('download'), page.click('[data-pm-csv]')]);
const csv = fs.readFileSync(await dl1.path(), 'utf8');
ok(/Footing/.test(csv) && /TOTALS/.test(csv) && /"SQ"/.test(csv) && /150' 0"|149' 1|150' /.test(csv), 'CSV export has the measurements, ft-in and totals');
const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-pm-pdf]')]);
const pdfOut = fs.readFileSync(await dl2.path(), 'latin1');
ok(pdfOut.startsWith('%PDF') && /Footing/.test(pdfOut) && /Roof .{0,2}pitch adjusted/.test(pdfOut), 'PDF summary export');
// saved
await page.waitForFunction(() => window.__h.state().save === 'saved', null, { timeout: 5000 }).catch(() => {});
ok((STORE.subA && STORE.subA.items.length) === nItems, 'saved to the store (' + (STORE.subA ? STORE.subA.items.length : 0) + ' items)');
await page.screenshot({ path: SHOTS + '/planmeasure_desktop.png' });
// sheet 2: its own scale (suggested 1/4"=1'), sheet 1 keeps 1/8"
await page.click('[data-pm-sheet="2"]');
await page.waitForFunction(() => window.__h.state().pg === 2 && window.__h.state().size, null, { timeout: 10000 });
await page.waitForSelector('[data-pm-sug] [data-pm-sugok]', { timeout: 10000 });
await page.click('[data-pm-sug] [data-pm-sugok]');
await page.click('[data-pm-tool="line"]');
await clickPts(page, [[200, 400], [560, 400]]);
await page.click('[data-pm-finish]');
st = await S(page); it = st.items[st.items.length - 1];
ok(st.pages[2].ppf === 18 && st.pages[2].src === 'sheet', 'sheet 2 scale 1/4"=1\' confirmed from its title block');
near(qty(it, 18).lf, 20, 0.01, 'sheet 2 line = 20 ft');
near(st.pages[1].ppf, 9, 0.01, 'sheet 1 keeps its own scale');
// rotate sheet 2 and measure again (points stay in sheet units)
await page.click('[data-pm-rot]'); await page.waitForTimeout(150);
await page.click('[data-pm-tool="line"]');
await clickPts(page, [[200, 400], [560, 400]]);
await page.click('[data-pm-finish]');
st = await S(page); it = st.items[st.items.length - 1];
ok(st.pages[2].rot === 90, 'rotated 90°'); near(qty(it, 18).lf, 20, 0.01, 'measuring on a rotated sheet = 20 ft');
await page.screenshot({ path: SHOTS + '/planmeasure_desktop_rotated.png' });
// wheel zoom
const z0 = (await S(page)).z; const vc = await page.locator('[data-pm-viewport]').boundingBox();
await page.mouse.move(vc.x + vc.width / 2, vc.y + vc.height / 2); await page.mouse.wheel(0, -400); await page.waitForTimeout(100);
ok((await S(page)).z > z0 * 1.5, 'mouse wheel zooms in');
await page.waitForFunction(() => window.__h.state().save === 'saved', null, { timeout: 5000 }).catch(() => {});
const savedN = STORE.subA.items.length;
// reload → the takeoff and the per-sheet scales come back
await page.reload();
await page.waitForFunction(() => window.__h && window.__h.state().size, null, { timeout: 20000 });
st = await S(page);
ok(st.items.length === savedN && st.pages[1].ppf > 8.9 && st.pages[2].ppf === 18 && st.pages[2].rot === 90, 'reload: measurements, per-sheet scale and rotation remembered');
ok(await page.locator('[data-pm-sug]:visible').count() === 0, 'no suggestion once the sheet has a scale');
// another sub opening the same plan starts empty (their own store)
const p2 = await ctx.newPage(); await p2.goto(BASE + '/__pm.html?sub=subB'); await p2.waitForFunction(() => window.__h && window.__h.state().size, null, { timeout: 20000 });
ok((await p2.evaluate(() => window.__h.state().doc.items.length)) === 0, 'sub B\'s viewer loads none of sub A\'s measurements');
await p2.close();
await ctx.close();

// ── staff read-only (GrayCo looking at sub A's takeoff)
STORE.ro = STORE.subA;
({ ctx, page } = await openPage({ width: 1440, height: 900 }, { qs: '?sub=ro&ro=1' }));
await page.waitForTimeout(300);
ok(await page.locator('[data-pm-tools]').count() === 0 && await page.locator('[data-pm-undo]').count() === 0, 'read-only: no tools, no undo');
ok((await page.textContent('[data-pm-save]')).includes('Read-only'), 'read-only banner');
ok(await page.locator('[data-pm-tot]').count() >= 4, 'read-only shows the sub\'s totals');
const before = JSON.stringify(STORE.subA);
await page.mouse.click(700, 500); await page.keyboard.press('Delete'); await page.waitForTimeout(900);
ok(JSON.stringify(STORE.subA) === before && (await page.evaluate(() => window.__saves)) === 0, 'read-only never saves');
await page.screenshot({ path: SHOTS + '/planmeasure_staff_readonly.png' });
await ctx.close();

// ── iPad (touch): tap points, pinch zoom
delete STORE.subA;
({ ctx, page } = await openPage({ width: 820, height: 1180 }, { touch: true, mobile: true }));
await page.waitForSelector('[data-pm-sug] [data-pm-sugok]', { timeout: 15000 });
await page.tap('[data-pm-sug] [data-pm-sugok]');
st = await S(page); ok(st.pages[1].ppf === 9, 'iPad: suggested scale accepted with a tap');
await page.tap('[data-pm-tool="area"]');
await clickPts(page, [R.tl, R.tr, R.br, R.bl], { touch: true });
await page.tap('[data-pm-finish]');
st = await S(page); it = st.items[st.items.length - 1];
near(qty(it, 9).sf, 5000, 0.01, 'iPad: area by touch = 5,000 sq ft');
const cdp = await ctx.newCDPSession(page); const z1 = (await S(page)).z;
const b = await page.locator('[data-pm-viewport]').boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 40, y: cy, id: 1 }, { x: cx + 40, y: cy, id: 2 }] });
for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 40 - k * 20, y: cy, id: 1 }, { x: cx + 40 + k * 20, y: cy, id: 2 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(100);
const z2 = (await S(page)).z; ok(z2 > z1 * 1.8, 'iPad: pinch zooms (' + z1.toFixed(3) + ' → ' + z2.toFixed(3) + ')');
ok((await S(page)).items.length === 1, 'iPad: pinching adds no points');
await page.tap('[data-pm-fit]');
await page.screenshot({ path: SHOTS + '/planmeasure_ipad.png' });
await ctx.close();

// ── phone 390
({ ctx, page } = await openPage({ width: 390, height: 844 }, { touch: true, mobile: true }));
await page.waitForTimeout(400);
await page.tap('[data-pm-totbtn]');
await page.waitForTimeout(100);
const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
ok(noHScroll, 'phone: no sideways page scroll');
await page.screenshot({ path: SHOTS + '/planmeasure_phone.png' });
await ctx.close();
await browser.close(); server.close();

// ── the code rules + the wiring
const src = fs.readFileSync(ROOT + '/planmeasure.js', 'utf8') + fs.readFileSync(ROOT + '/planmeasure-core.js', 'utf8');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval\s*\(/.test(src), 'viewer: no alert / confirm / prompt, no interval timers');
ok(!/fetch\s*\(/.test(src), 'viewer: no network calls of its own (saving goes through the page\'s save)');
ok(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/4\.10\.38\//.test(src) && /\/planbuilder\/vendor\/pdfjs\//.test(src), 'pdf.js: PlanBuilder\'s copy, cdnjs pinned 4.10.38 as the fallback');
const toml = fs.readFileSync(ROOT + '/netlify.toml', 'utf8');
ok(toml.indexOf('bids.grayco-cs.com/planmeasure.js') > 0 && toml.indexOf('bids.grayco-cs.com/planmeasure.js') < toml.indexOf('from = "https://bids.grayco-cs.com/*"'), 'bid site serves the viewer before its catch-all');
const html = fs.readFileSync(ROOT + '/subportal/index.html', 'utf8'), m = /assets\/(index-[\w-]+\.js)/.exec(html), bundle = fs.readFileSync(ROOT + '/subportal/assets/' + m[1], 'utf8');
ok(bundle.includes('/planmeasure.js') && bundle.includes('Measure & mark up') && bundle.includes('data-bid-tkview'), 'bid site bundle: 📐 Open & measure loads the viewer; staff "View takeoff (read-only)"');
ok(/gc-hp\.js/.test(html) && /__gcBidUpd/.test(html), 'bid site page keeps its other scripts');
ok(fs.readFileSync(ROOT + '/portal-app.js', 'utf8').includes("measureBtn: '📐 Measure & mark up'"), 'portal plan view: 📐 Measure & mark up');
ok(errors.length === 0, 'no page errors / dialogs: ' + errors.slice(0, 3).join(' | '));

console.log(`calibration error ${calibErr.toFixed(3)}%`);
console.log(`PLANMEASURE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
