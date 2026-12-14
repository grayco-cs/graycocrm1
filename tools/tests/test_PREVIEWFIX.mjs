// patch PREVIEWFIX + PORTALOPEN: node tools/tests/test_PREVIEWFIX.mjs
// PREVIEWFIX (field 12/14, a sub on an Android phone: "It will not do the preview"): the bid app's real open code (subportal-app/src/storage.js
// openFile + src/inview.js, bundled with esbuild, auth.js → a local fake API) and the real viewer (/planmeasure.js + pdf.js), in Playwright:
//   · Android (Pixel 7) and iPhone: 📄 Open of a PDF → no new tab, no blank window → the in-page viewer (view mode), page 1 drawn ≤ ~5 MP,
//     ‹ › pages through the sheets, ⬇ Download saves the file, 📐 Measure switches to the takeoff tools; a picture → the same viewer;
//     a DWG → downloaded with "opens in AutoCAD or a viewer app"; a 60-sheet ~100 MB PDF → sheet 1 shows after reading only part of the file.
//   · Desktop Chrome: 📄 Open still opens the browser's own preview tab (no in-page viewer).
// PORTALOPEN (owner 12/14: "Make sure everyone can get on the portal tonight"): subportal.js subScope / apprHold with an in-memory database:
//   a signed-up, not-yet-approved sub sees the job they were invited to (and an open public job of their trade), never another sub's invite;
//   blocked / revoked / turned-off / removed / unconfirmed accounts see nothing; accepting their bid is held until GrayCo approves them.
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/previewfix';
fs.mkdirSync(SHOTS, { recursive: true });
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'previewfix-'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

// ─────────────────────────────────────────── PORTALOPEN (server rules, no network)
process.env.SUPABASE_URL = 'https://db.example.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
const DB = new Map();
const put = (collection, id, data, extra) => DB.set(collection + '/' + id, Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data }, extra || {}));
put('jobs', 'JINV', { id: 'JINV', title: 'Belltower hunting club', status: 'open', visibility: 'private', tradesSought: ['Septic'] });
put('jobs', 'JPUB', { id: 'JPUB', title: 'Public job', status: 'open', visibility: 'public', tradesSought: ['Septic'] });
put('jobs', 'JOTHER', { id: 'JOTHER', title: 'Someone else\'s private job', status: 'open', visibility: 'private' });
put('invites', 'i1', { id: 'i1', jobId: 'JINV', email: 'thomas@septic.test' }, { job_id: 'JINV', email: 'thomas@septic.test' });
put('invites', 'i2', { id: 'i2', jobId: 'JOTHER', email: 'other@sub.test' }, { job_id: 'JOTHER', email: 'other@sub.test' });
const PEND = { id: 'uPend', email: 'thomas@septic.test', role: 'sub', approved: false, trades: ['Septic'] };
put('users', 'uPend', PEND, { email: PEND.email, user_id: 'uPend' });
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(String(u));
  const res = (code, body) => ({ ok: code < 300, status: code, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } });
  if (!url.pathname.endsWith('/sp_rows')) return res(200, []);
  if ((o.method || 'GET') === 'POST') { JSON.parse(o.body).forEach(r => DB.set(r.key, r)); return res(201, []); }
  const f = [...url.searchParams.entries()].filter(([k]) => ['key', 'collection', 'user_id', 'job_id', 'email', 'id'].includes(k));
  const rows = [...DB.values()].filter(r => f.every(([k, v]) => v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('in.(') ? v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(r[k])) : true));
  return res(200, rows);
};
const HUB = require(ROOT + '/netlify/functions/subportal.js')._hub;
const PB = HUB.pendingBidder;
ok(PB(PEND) === true, 'a signed-up, not-yet-approved sub may bid');
ok(!PB({ ...PEND, approved: true }), 'approved → the normal path (not "pending bidder")');
[['bidsRevoked', true], ['blockedSub', { id: 'b' }], ['signinDisabled', true], ['prevRemoved', { id: 'rm_1' }], ['emailUnverified', true]].forEach(([k, v]) => ok(!PB({ ...PEND, [k]: v }), 'kept out: ' + k));
ok(!PB({ ...PEND, role: 'supplier' }) && !PB({ ...PEND, email: 'bad' }), 'kept out: not a sub / no e-mail');
const whoP = { email: PEND.email, isSub: true, isAdmin: false, approved: false, mayBid: true, profile: PEND };
const sc = await HUB.subScope(whoP);
const ids = Object.keys(sc.jobs || {}).sort();
ok(ids.includes('JINV'), 'pending sub sees the job they were invited to — got ' + ids);
ok(ids.includes('JPUB'), 'pending sub sees an open public job of their trade — got ' + ids);
ok(!ids.includes('JOTHER'), 'pending sub never sees another sub\'s private invited job');
const scNo = await HUB.subScope({ ...whoP, mayBid: false });
ok(Object.keys(scNo.jobs || {}).length === 0, 'a blocked / denied account (mayBid false) sees no jobs');
const hold = await HUB.apprHold('uPend', 'JINV');
ok(hold.some(x => /approval of this sub/.test(x)), 'accepting their bid waits for GrayCo approval: ' + JSON.stringify(hold));
put('users', 'uOk', { id: 'uOk', email: 'ok@sub.test', role: 'sub', approved: true }, { email: 'ok@sub.test' });
ok(!(await HUB.apprHold('uOk', 'JINV')).some(x => /approval of this sub/.test(x)), 'an approved sub has no approval hold');
globalThis.fetch = realFetch;

// ─────────────────────────────────────────── PREVIEWFIX (the browser)
function bigPdf(pages, junkPerPage) {   // N sheets 36×24 in, each with a big unreferenced junk object (makes a ~100 MB file without a heavy render)
  const W = 2592, H = 1728, parts = [Buffer.from('%PDF-1.4\n')]; let len = parts[0].length; const offs = [];
  const add = (i, body) => { offs[i] = len; const b = Buffer.isBuffer(body) ? body : Buffer.from(`${i} 0 obj\n${body}\nendobj\n`, 'latin1'); parts.push(b); len += b.length; };
  const kids = []; for (let p = 0; p < pages; p++) kids.push(`${4 + p * 3} 0 R`);
  add(1, '<< /Type /Catalog /Pages 2 0 R >>'); add(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages} >>`); add(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const junk = Buffer.alloc(junkPerPage, 0x41);
  for (let p = 0; p < pages; p++) {
    const n = 4 + p * 3, st = `2 w 100 100 m 2400 100 l 2400 1600 l 100 1600 l h S BT /F1 60 Tf 1 0 0 1 300 800 Tm (SEPTIC SHEET C-${p + 1}) Tj ET`;
    add(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n + 1} 0 R >>`);
    add(n + 1, `<< /Length ${st.length} >>\nstream\n${st}\nendstream`);
    add(n + 2, Buffer.concat([Buffer.from(`${n + 2} 0 obj\n<< /Length ${junk.length} >>\nstream\n`), junk, Buffer.from('\nendstream\nendobj\n')]));
  }
  const size = 4 + pages * 3, x = len;
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`; for (let i = 1; i < size; i++) xref += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  parts.push(Buffer.from(xref + `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`));
  return Buffer.concat(parts);
}
const SMALL = bigPdf(3, 10);
const BIG = bigPdf(60, 1700 * 1024);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const DWG = Buffer.concat([Buffer.from('AC1032'), Buffer.alloc(2000, 7)]);
const FILES = { 'Septic Plan.pdf': SMALL, 'Full Set.pdf': BIG, 'Site photo.png': PNG, 'A101.dwg': DWG };
const CT = { pdf: 'application/pdf', png: 'image/png', dwg: 'application/acad' };

const esbuild = require(require.resolve('esbuild', { paths: [path.join(ROOT, 'subportal-app')] }));
const entry = path.join(OUT, 'entry.js');
fs.writeFileSync(entry, `import { openFile, setSaveErrorHandler, setPageViewer, setInfoHandler } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/storage.js'))};
import { setFileJob } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/plandl.js'))};
import { viewInPage } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/inview.js'))};
window.__errs = []; window.__info = []; setSaveErrorHandler(m => window.__errs.push(m)); setInfoHandler(m => window.__info.push(m)); setPageViewer(viewInPage);
setFileJob('JINV');
window.T = { openFile };`);
const bundle = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: 'es2020', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl' },
  nodePaths: [path.join(ROOT, 'subportal-app/node_modules')],
  plugins: [{ name: 'mock', setup(b) {
    b.onResolve({ filter: /^\.\/auth\.js$/ }, () => ({ path: 'gc-auth-mock', namespace: 'mock' }));
    b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `export async function authToken(){ return null; } export async function api(action, payload){ const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, action }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'failed'); e.status = r.status; throw e; } return j; }`, loader: 'js' }));
  } }] });
const JS = bundle.outputFiles[0].text;
let served = 0;
const web = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bids</title><body><h1>Plans</h1><script type="module" src="/app.js"></script>'); }
  if (u.pathname === '/app.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(JS); }
  if (u.pathname === '/planmeasure.js' || u.pathname === '/planmeasure-core.js' || u.pathname.startsWith('/planbuilder/vendor/pdfjs/')) {
    const fp = path.join(ROOT, u.pathname); if (!fs.existsSync(fp)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(fp));
  }
  if (u.pathname === '/api' && req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const body = JSON.parse(b || '{}'); let out = { error: 'unknown' }, code = 400;
    if (body.action === 'file-url') { const nm = decodeURIComponent(String(body.fileRef).split('/').pop()); if (FILES[nm]) { code = 200; out = { file: { name: nm, url: '/store/' + encodeURIComponent(nm) + '?token=t', downloadUrl: '/store/' + encodeURIComponent(nm) + '?token=t&download=' + encodeURIComponent(nm) } }; } else { code = 410; out = { error: 'File missing — ask GrayCo.' }; } }
    if (body.action === 'takeoffs') { code = 200; out = body.op === 'get' ? { doc: null } : { ok: true, saved: 1 }; }
    const s = JSON.stringify(out); res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(s); }); return; }
  if (u.pathname.startsWith('/store/')) {
    const nm = decodeURIComponent(u.pathname.slice(7)), buf = FILES[nm]; if (!buf) { res.writeHead(404); return res.end(); }
    const h = { 'Content-Type': CT[nm.split('.').pop()] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    if (u.searchParams.get('download')) h['Content-Disposition'] = 'attachment; filename="' + nm + '"';
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (m) { const a = +m[1], z = m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1; const part = buf.subarray(a, z + 1); served += part.length;
      res.writeHead(206, Object.assign(h, { 'Content-Range': `bytes ${a}-${z}/${buf.length}`, 'Content-Length': part.length })); return res.end(part); }
    h['Content-Length'] = buf.length; res.writeHead(200, h);
    if (req.method === 'HEAD') return res.end();
    /* a full GET: pdf.js aborts it once it knows ranges work — count only what it actually reads */
    let i = 0; const CH = 256 * 1024; const pump = () => { while (i < buf.length) { const c = buf.subarray(i, i + CH); i += c.length; served += c.length; if (!res.write(c)) return res.once('drain', pump); } res.end(); };
    res.on('close', () => { i = buf.length; }); return pump();
  }
  res.writeHead(404); res.end();
});
await new Promise(r => web.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + web.address().port + '/';
const { chromium, devices } = require('playwright');
const browser = await chromium.launch();
const ref = nm => 'u/job/JINV/' + encodeURIComponent(nm);

for (const [label, dev] of [['android', devices['Pixel 7']], ['iphone', devices['iPhone 13']]]) {
  const ctx = await browser.newContext(Object.assign({}, dev, { acceptDownloads: true }));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let popups = 0; ctx.on('page', () => popups++);
  await page.goto(BASE); await page.waitForFunction(() => window.T);
  await page.evaluate(r => window.T.openFile('', 'Septic Plan.pdf', { fileRef: r, jobId: 'JINV' }), ref('Septic Plan.pdf'));
  await page.waitForSelector('[data-planmeasure][data-pm-mode="view"]', { timeout: 15000 });
  await page.waitForFunction(() => { const c = document.querySelector('.gcpm-stage canvas'); return c && c.width > 10; }, null, { timeout: 15000 });
  ok(popups === 0, label + ': 📄 Open opened no new tab / blank window (' + popups + ')');
  const dims = await page.evaluate(() => { const c = document.querySelector('.gcpm-stage canvas'); return [c.width, c.height]; });
  ok(dims[0] * dims[1] <= 5.2e6, label + ': sheet drawn at a phone-sized resolution ≤ ~5 MP — ' + dims.join('×'));
  ok(await page.locator('[data-pm-tools]').count() === 0 && await page.locator('[data-pm-panel]').count() === 0, label + ': view mode has no takeoff tools / side panel');
  ok(await page.locator('[data-pm-dl]').count() === 1 && await page.locator('[data-pm-measure]').count() === 1, label + ': ⬇ Download + 📐 Measure buttons');
  await page.click('[aria-label="next sheet"]'); await page.waitForSelector('[data-pm-page="2"]', { timeout: 8000 });
  ok(true, label + ': › goes to sheet 2');
  await page.screenshot({ path: path.join(SHOTS, 'previewfix_' + label + '_pdf.png') });
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('[data-pm-dl]')]);
  ok(d.suggestedFilename() === 'Septic Plan.pdf', label + ': ⬇ Download saves "Septic Plan.pdf" — ' + d.suggestedFilename());
  await page.click('[data-pm-measure]'); await page.waitForSelector('[data-planmeasure][data-pm-mode="measure"]', { timeout: 10000 });
  ok(await page.locator('[data-planmeasure]').count() === 1 && await page.locator('[data-pm-tools]').count() === 1, label + ': 📐 Measure switches to the takeoff tools (one viewer)');
  await page.click('[data-pm-close]');
  // a picture → the in-page viewer (lightbox)
  await page.evaluate(r => window.T.openFile('', 'Site photo.png', { fileRef: r, jobId: 'JINV' }), ref('Site photo.png'));
  await page.waitForSelector('[data-planmeasure][data-pm-mode="view"]', { timeout: 10000 });
  ok(popups === 0, label + ': a picture opens in the page, no tab');
  await page.click('[data-pm-close]');
  // DWG → download with a note
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.evaluate(r => window.T.openFile('', 'A101.dwg', { fileRef: r, jobId: 'JINV' }), ref('A101.dwg'))]);
  ok(d2.suggestedFilename() === 'A101.dwg', label + ': DWG downloads — ' + d2.suggestedFilename());
  ok((await page.evaluate(() => window.__info)).some(m => /AutoCAD or a viewer app/.test(m)), label + ': DWG note "opens in AutoCAD or a viewer app"');
  // the big set: 60 sheets, ~100 MB
  served = 0;
  await page.evaluate(r => window.T.openFile('', 'Full Set.pdf', { fileRef: r, jobId: 'JINV' }), ref('Full Set.pdf'));
  await page.waitForSelector('[data-pm-page="1"]', { timeout: 30000 });
  await page.waitForFunction(() => { const c = document.querySelector('.gcpm-stage canvas'); return c && c.width > 10 && document.querySelector('.gcpm-mute') && getComputedStyle(document.querySelector('.gcpm-vp .gcpm-mute')).display === 'none'; }, null, { timeout: 30000 });
  const txt = await page.textContent('.gcpm-top');
  ok(/1\/60/.test(txt), label + ': big set shows sheet 1/60');
  ok(served < 40 * 1024 * 1024, label + ': big set (' + (BIG.length / 1048576).toFixed(0) + ' MB) — sheet 1 shown after reading ' + (served / 1048576).toFixed(1) + ' MB');
  await page.click('[aria-label="next sheet"]'); await page.waitForSelector('[data-pm-page="2"]', { timeout: 15000 });
  ok(true, label + ': big set pages to sheet 2');
  ok(!errs.length, label + ': no page errors ' + errs.join(' | '));
  await page.screenshot({ path: path.join(SHOTS, 'previewfix_' + label + '_bigset.png') });
  await ctx.close();
}
{ // desktop keeps the browser's own preview
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => true }); } catch (e) {} });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForFunction(() => window.T);
  const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), page.evaluate(r => window.T.openFile('', 'Septic Plan.pdf', { fileRef: r, jobId: 'JINV' }), ref('Septic Plan.pdf'))]);
  await page.waitForTimeout(800);
  ok(!!pop, 'desktop: 📄 Open opens the browser preview tab');
  ok(await page.locator('[data-planmeasure]').count() === 0, 'desktop: no in-page viewer');
  await ctx.close();
}
await browser.close(); web.close();
console.log('\nPREVIEWFIX: ' + pass + ' passed, ' + fail + ' failed' + (fail ? '' : ' — all good') + '  (screenshots in ' + SHOTS + ')');
process.exit(fail ? 1 : 0);
