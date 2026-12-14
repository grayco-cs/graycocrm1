// test_BIGUPLOAD.mjs [repo root] — patch BIGUPLOAD ("make big plan upload, no limit"). Made-up files and a MOCKED Supabase (TUS) server only;
// nothing leaves this computer. Checks:
//   1. the staff-only token function: staff get a signed upload token for one path (bid: staff/<yyyy-mm>/<hex>-<name>; crm: <64 hex>.<ext>),
//      a non-staff sign-in / no sign-in is refused, no extension → refused, a bucket limit under the file → 413 with the bucket SQL,
//      renew only for one of our paths, a DWG into a bucket that does not list its type → octet-stream
//   2. the engine (node): a 300 MB file in 6 MB pieces, the bytes arrive exactly once (sha-256 equal); a dropped connection mid-way is
//      picked up by itself; a "reload" (a new engine with the same browser storage) goes on from the store's offset; two at a time;
//      Supabase's 413 → "Raise the upload limit in Supabase → Storage settings to 1 GB"; the file record has the old shape
//   3. the browser (Playwright): /bigupload.js tray — % bars, ⏸ Pause / ▶ Resume, auto-retry after a dropped connection, a page reload
//      → "Unfinished … pick the same file again" → finishes from where it stopped; screenshots 1440 + 390
//   4. the hooks: index.html (patch_BIGUPLOAD idempotent marker, storeFile record keys unchanged), the bid app (no "Over 50 MB?" link
//      requirement), bid-portal copy inside storage for a big file, a big ZIP kept as one file
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import http from 'http'; import crypto from 'crypto';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/bigupload';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const MB = 1048576, sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── the made-up file: block k (1 MB) is filled with (k*7+seed)&255, the first bytes "%PDF" ── */
function genRange(seed, a, b){ const out = new Uint8Array(b - a); for (let i = a; i < b; ) { const k = Math.floor(i / MB), e = Math.min(b, (k + 1) * MB); out.fill((k * 7 + seed) & 255, i - a, e - a); i = e; } const pdf = [37, 80, 68, 70]; for (let i = 0; i < 4; i++) if (i >= a && i < b) out[i - a] = pdf[i]; return out; }
function shaOf(seed, size){ const h = crypto.createHash('sha256'); for (let a = 0; a < size; a += 8 * MB) h.update(genRange(seed, a, Math.min(size, a + 8 * MB))); return h.digest('hex'); }
function fakeFile(name, size, seed, type){ return { name, size, type: type || 'application/pdf', lastModified: 1700000000000 + seed, slice: (a, b) => ({ arrayBuffer: async () => genRange(seed, a, b).buffer }) }; }

/* ── the mocked Supabase storage ── */
const SVC = 'svc-test-not-a-key';
const M = { projectLimit: 0, buckets: { 'subportal-files': { id: 'subportal-files', file_size_limit: null, allowed_mime_types: null }, 'crm-files': { id: 'crm-files', file_size_limit: null, allowed_mime_types: ['application/pdf', 'application/octet-stream'] } },
  ups: {}, delay: 0, signFail: false, patchRefuse: 0, failAt: {}, active: {}, maxPar: 0, creates: {}, copies: [], patches: 0 };
const tokOf = (bucket, p) => crypto.createHmac('sha256', 'mock').update(bucket + '/' + p).digest('hex');
function cors(res){ res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,HEAD,PATCH,OPTIONS'); res.setHeader('Access-Control-Expose-Headers', 'Location, Upload-Offset, Upload-Length, Tus-Resumable'); }
const sb = http.createServer(async (req, res) => {
  cors(res);
  const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  let m;
  if ((m = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(p)) && req.method === 'POST') {
    if (req.headers.apikey !== SVC) return json(401, { error: 'no key' });
    if (M.signFail) return json(500, { error: 'boom' });
    return json(200, { url: '/object/upload/sign/' + m[1] + '/' + m[2] + '?token=' + tokOf(m[1], m[2]) });
  }
  if ((m = /^\/storage\/v1\/bucket\/(.+)$/.exec(p))) { if (req.headers.apikey !== SVC) return json(401, {}); return M.buckets[m[1]] ? json(200, M.buckets[m[1]]) : json(404, { error: 'Bucket not found' }); }
  if (p === '/storage/v1/object/copy' && req.method === 'POST') { let b = ''; for await (const c of req) b += c; M.copies.push(JSON.parse(b)); return json(200, { Key: 'x' }); }
  if (p === '/storage/v1/upload/resumable/sign' && req.method === 'POST') {
    const meta = {}; String(req.headers['upload-metadata'] || '').split(',').forEach(kv => { const [k, v] = kv.split(' '); meta[k] = Buffer.from(v || '', 'base64').toString(); });
    if (!req.headers.apikey) return json(401, { error: 'no apikey' });
    if (req.headers['x-signature'] !== tokOf(meta.bucketName, meta.objectName)) return json(403, { statusCode: '403', error: 'invalid signature' });
    const len = +req.headers['upload-length'];
    if (M.projectLimit && len > M.projectLimit) return json(413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
    const id = crypto.randomBytes(6).toString('hex');
    M.ups[id] = { meta, len, off: 0, h: crypto.createHash('sha256'), got: 0, done: false };
    M.creates[meta.objectName] = (M.creates[meta.objectName] || 0) + 1;
    res.writeHead(201, { Location: 'http://127.0.0.1:' + sb.address().port + '/storage/v1/upload/resumable/sign/' + id, 'Tus-Resumable': '1.0.0' }); return res.end();
  }
  if ((m = /^\/storage\/v1\/upload\/resumable\/sign\/([0-9a-f]+)$/.exec(p))) {
    const up = M.ups[m[1]]; if (!up) { res.writeHead(404); return res.end(); }
    if (req.headers['x-signature'] !== tokOf(up.meta.bucketName, up.meta.objectName)) { res.writeHead(403); return res.end('invalid signature'); }
    if (req.method === 'HEAD') { res.writeHead(200, { 'Upload-Offset': String(up.off), 'Upload-Length': String(up.len), 'Tus-Resumable': '1.0.0' }); return res.end(); }
    if (req.method === 'PATCH') {
      if (M.patchRefuse) { M.patchRefuse--; res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"statusCode":"400","error":"InvalidRequest"}'); }
      if (+req.headers['upload-offset'] !== up.off) { res.writeHead(409); return res.end('offset mismatch'); }
      M.active[m[1]] = (M.active[m[1]] || 0) + 1; M.maxPar = Math.max(M.maxPar, Object.keys(M.active).filter(k => M.active[k] > 0).length);
      const fa = M.failAt[up.meta.objectName];
      if (fa != null && up.off >= fa) { delete M.failAt[up.meta.objectName]; M.active[m[1]]--; req.socket.destroy(); return; }   /* the connection drops mid-piece */
      const parts = []; for await (const c of req) parts.push(c);
      const buf = Buffer.concat(parts);
      if (M.delay) await sleep(M.delay);
      M.active[m[1]]--; M.patches++;
      if (buf.length > 6 * MB) { res.writeHead(400); return res.end('chunk too big'); }
      up.h.update(buf); up.off += buf.length; up.got += buf.length; if (up.off === up.len) { up.done = true; up.sha = up.h.digest('hex'); }
      res.writeHead(204, { 'Upload-Offset': String(up.off), 'Tus-Resumable': '1.0.0' }); return res.end();
    }
  }
  json(404, { error: 'not mocked ' + req.method + ' ' + p });
});
await new Promise(r => sb.listen(0, '127.0.0.1', r));
const SBURL = 'http://127.0.0.1:' + sb.address().port;
process.env.SUPABASE_URL = SBURL; process.env.SUPABASE_SERVICE_KEY = SVC;
const upFor = obj => Object.values(M.ups).filter(u => u.meta.objectName === obj);

/* ── the staff-only function (with a mocked sign-in) + the test page ── */
const FN = require(path.join(ROOT, 'netlify/functions/bigupload.js'));
FN._auth = async (ev) => { const a = String((ev.headers || {}).authorization || ''); if (a === 'Bearer staff-token') return { ok: true, email: 'staff@example.test', role: 'staff' }; if (a === 'Bearer sub-token') return { ok: false, code: 403, error: 'Not on the GrayCo staff list.' }; return { ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' }; };
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Put on bid portal</title>
<style>body{margin:0;background:#f8fafc;color:#0f172a;font:15px/1.45 Inter,system-ui,Arial,sans-serif}.cd{max-width:760px;margin:24px auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;box-sizing:border-box}
@media(max-width:520px){.cd{margin:12px 16px;padding:14px}}h2{margin:0 0 6px;font-size:20px}.mut{color:#475569;font-size:13px}.drop{border:2px dashed #cbd5e1;border-radius:12px;padding:22px;text-align:center;margin:14px 0}
input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}</style></head><body>
<div class="cd"><h2>📢 Put on bid portal</h2><div class="mut">Clarendon Medical Office — plans, specs and addenda for subs</div>
<div class="drop">⬆ <b>Drop plans, specs and scopes here</b>, or tap to pick (several at once)<div class="mut">Any file — PDF, Word, Excel, PowerPoint, pictures, DWG / DXF, or a ZIP — any size — big plan sets go up in pieces and pick up where they stopped (or add a 🔗 link below).</div></div>
<input type="url" placeholder="or a Drive / Dropbox link — https://…" aria-label="Plans link"></div>
<script>try{localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'staff-token' }))}catch(e){}
window.mkFile=function(name,mbN,seed){var parts=[];for(var k=0;k<mbN;k++){var b=new Uint8Array(1048576);b.fill((k*7+seed)&255);if(k===0)b.set([37,80,68,70]);parts.push(b);}return new File(parts,name,{type:'application/pdf',lastModified:1700000000000+seed});};</script>
<script src="/bigupload.js"></script></body></html>`;
const web = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/.netlify/functions/bigupload') {
    let b = ''; for await (const c of req) b += c;
    const r = await FN.handler({ httpMethod: req.method, headers: req.headers, body: b });
    res.writeHead(r.statusCode, r.headers); return res.end(r.body);
  }
  if (u.pathname === '/split.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><html><head><meta charset="utf-8"><title>split</title></head><body><input type="file" id="f" multiple><script src="/plansplit.js"></script></body></html>'); }
  if (/^\/(plansplit\.js|vendor\/(pdf-lib-1\.17\.1|jszip-3\.10\.1)\.min\.js)$/.test(u.pathname)) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(ROOT, u.pathname.slice(1)))); }
  if (u.pathname === '/bigupload.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(ROOT, 'bigupload.js'))); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE);
});
await new Promise(r => web.listen(0, '127.0.0.1', r));
const WEB = 'http://127.0.0.1:' + web.address().port;
async function call(tok, body){ const r = await fetch(WEB + '/.netlify/functions/bigupload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json() }; }

console.log('1. the staff-only token');
{
  let r = await call('sub-token', { action: 'start', target: 'bid', name: 'Plans.pdf', size: 300 * MB });
  ok(r.status === 403 && !r.j.token, 'a non-staff sign-in is refused (403, no token)', r);
  r = await call('', { action: 'start', target: 'bid', name: 'Plans.pdf', size: 300 * MB });
  ok(r.status === 401 && !r.j.token, 'no sign-in is refused (401)', r);
  r = await call('staff-token', { action: 'start', target: 'bid', name: 'Full Plan Set.pdf', type: '', size: 300 * MB });
  ok(r.status === 200 && r.j.ok && /^staff\/\d{4}-\d{2}\/[0-9a-f]{16}-Full_Plan_Set\.pdf$/.test(r.j.path) && r.j.fileRef === r.j.path && r.j.token === tokOf('subportal-files', r.j.path), 'staff: a token for ONE path under the bid bucket (staff/<yyyy-mm>/…)', r.j);
  ok(r.j.contentType === 'application/pdf' && r.j.name === 'Full Plan Set.pdf' && r.j.endpoint === SBURL + '/storage/v1/upload/resumable/sign' && !JSON.stringify(r.j).includes(SVC), 'real content type + extension, the TUS /sign endpoint, the service key never in the answer');
  r = await call('staff-token', { action: 'start', target: 'crm', name: 'Site.dwg', type: '', size: 80 * MB });
  ok(r.j.ok && /^sb:crm-files\/[0-9a-f]{64}\.dwg$/.test(r.j.ref) && r.j.ref === r.j.fileRef && r.j.contentType === 'application/octet-stream', 'crm: ref sb:crm-files/<64 hex>.dwg (the CRM ref shape); a type the bucket does not list → octet-stream', r.j);
  r = await call('staff-token', { action: 'start', target: 'bid', name: 'Architectural Drawings', type: 'Plans', size: 90 * MB });
  ok(r.status === 415 && /extension/.test(r.j.error), 'no real extension → refused (plandl rules)', r.j);
  r = await call('staff-token', { action: 'start', target: 'bid', name: 'x.html', size: 90 * MB });
  ok(r.status === 415, 'a web page is refused');
  M.buckets['subportal-files'].file_size_limit = 50 * MB; require(path.join(ROOT, 'netlify/functions/_lib/bigupload.js'))._cache['subportal-files'] = undefined;
  r = await call('staff-token', { action: 'start', target: 'bid', name: 'Plans.pdf', size: 300 * MB });
  ok(r.status === 413 && r.j.limit && r.j.limit.which === 'bucket' && r.j.error.includes("update storage.buckets set file_size_limit = null where id = 'subportal-files';") && r.j.error.includes('Raise the upload limit in Supabase → Storage settings to 1 GB'), 'the bucket\'s own 50 MB limit → 413 with the bucket SQL + the project step', r.j);
  M.buckets['subportal-files'].file_size_limit = null; require(path.join(ROOT, 'netlify/functions/_lib/bigupload.js'))._cache['subportal-files'] = undefined;
  r = await call('staff-token', { action: 'renew', target: 'bid', path: 'u/someone/x.pdf' });
  ok(r.status === 400 && !r.j.token, 'renew: only one of our staff paths');
  r = await call('sub-token', { action: 'renew', target: 'bid', path: 'staff/2026-12/0123456789abcdef-a.pdf' });
  ok(r.status === 403, 'renew: non-staff refused');
}

console.log('2. the engine (300 MB in 6 MB pieces, drop, reload, 2 at a time, 413)');
const BU = require(path.join(ROOT, 'bigupload.js'));
function memStore(){ const a = {}; return { all: () => JSON.parse(JSON.stringify(a)), get: k => a[k] ? JSON.parse(JSON.stringify(a[k])) : null, set: (k, v) => { a[k] = Object.assign({}, a[k] || {}, v); }, del: k => { delete a[k]; } }; }
const nodeOpts = (store, tok) => ({ fetch: (u, o) => fetch(u.charAt(0) === '/' ? WEB + u : u, o), store, token: async () => tok || 'staff-token', wait: ms => sleep(Math.min(ms, 20)), keepDone: 0 });
{
  const store = memStore(), E = BU.create(nodeOpts(store));
  const f = fakeFile('Plans-300.pdf', 300 * MB, 3);
  let starts = 0; const p0 = M.patches;
  const pr = E.bid(f);
  await sleep(150);
  const obj = (store.all()[BU.fpOf(f, 'bid')] || {}).path;
  M.failAt[obj] = 120 * MB;   /* the connection drops at 40 % */
  const rec = await pr;
  const up = upFor(obj)[0];
  ok(up && up.done && up.got === 300 * MB && up.sha === shaOf(3, 300 * MB), '300 MB arrived whole and exactly once (sha-256 equal) despite a dropped connection at 40 %', up && { got: up.got, done: up.done });
  ok(M.patches - p0 === 50 && M.creates[obj] === 1, '50 pieces of 6 MB, one upload (no start-over)', { patches: M.patches - p0, creates: M.creates[obj] });
  ok(JSON.stringify(Object.keys(rec).sort()) === JSON.stringify(['fileRef', 'name', 'size', 'type']) && rec.fileRef === obj && rec.name === 'Plans-300.pdf' && rec.size === 300 * MB && rec.type === 'application/pdf', 'the record has the old upload shape { name, size, type, fileRef }', rec);
  ok(!store.all()[BU.fpOf(f, 'bid')], 'the kept upload address is cleared once finished');
  void starts;
}
{
  /* "reload": engine 1 is paused after ~60 MB (as a closed tab would leave it); engine 2 with the same browser storage finishes it */
  const store = memStore(), E1 = BU.create(nodeOpts(store)), f = fakeFile('Revised A-sheets.pdf', 96 * MB, 9);
  M.delay = 40; E1.bid(f);
  for (let i = 0; i < 200; i++) { await sleep(20); const j = E1.jobs()[0]; if (j && j.sent >= 60 * MB) { E1.pause(j.id); break; } }
  await sleep(200); M.delay = 0;
  const kept = store.all()[BU.fpOf(f, 'bid')], obj = kept.path, before = upFor(obj)[0].off;
  ok(kept && kept.url && before >= 60 * MB && before < 96 * MB, 'stopped part-way; the upload address is kept in the browser', { before });
  const E2 = BU.create(nodeOpts(store)); let resumed = false; E2.on(j => { if (j && j.resumed) resumed = true; });
  const rec = await E2.bid(fakeFile('Revised A-sheets.pdf', 96 * MB, 9));
  const up = upFor(obj)[0];
  ok(resumed && up.done && up.got === 96 * MB && up.sha === shaOf(9, 96 * MB) && M.creates[obj] === 1 && rec.fileRef === obj, 'after the "reload" it goes on from the store\'s offset (no byte sent twice, one upload)', { got: up.got, creates: M.creates[obj] });
}
{
  const E = BU.create(nodeOpts(memStore())); M.delay = 30; M.maxPar = 0;
  const rs = await Promise.all([E.bid(fakeFile('A.pdf', 30 * MB, 11)), E.bid(fakeFile('B.pdf', 30 * MB, 12)), E.bid(fakeFile('C.pdf', 30 * MB, 13))]);
  M.delay = 0;
  ok(rs.length === 3 && rs.every(r => r.fileRef) && M.maxPar === 2, 'three files: two at a time, all finish', { maxPar: M.maxPar });
}
{
  M.projectLimit = 200 * MB;
  const E = BU.create(nodeOpts(memStore()));
  let e = null; try { await E.bid(fakeFile('Huge.pdf', 300 * MB, 21)); } catch (x) { e = x; }
  ok(e && e.kind === 'toobig' && e.message.includes('Raise the upload limit in Supabase → Storage settings to 1 GB') && e.message.includes("where id = 'subportal-files'") && /Free plan stops at 50 MB/.test(e.message), 'Supabase 413 → the admin message (project setting to 1 GB, bucket SQL, plan caveat)', e && e.message);
  M.projectLimit = 0;
  const Es = BU.create(nodeOpts(memStore(), 'sub-token')); let e2 = null; try { await Es.bid(fakeFile('P.pdf', 30 * MB, 22)); } catch (x) { e2 = x; }
  const NA = 'Big upload not available yet — paste a Drive/Dropbox link';
  ok(e2 && e2.kind === 'unavailable' && e2.message === NA && e2.denied, 'a non-staff sign-in cannot start an upload → "' + NA + '"', e2 && e2.message);
  M.signFail = true; let e3 = null; try { await BU.create(nodeOpts(memStore())).bid(fakeFile('NoToken.pdf', 60 * MB, 24)); } catch (x) { e3 = x; } M.signFail = false;
  ok(e3 && e3.kind === 'unavailable' && e3.message === NA, 'no token from the server → "Big upload not available yet — paste a Drive/Dropbox link"', e3 && { m: e3.message, why: e3.why });
  M.patchRefuse = 1; const stF = memStore(); let e4 = null; try { await BU.create(nodeOpts(stF)).bid(fakeFile('FirstPiece.pdf', 60 * MB, 25)); } catch (x) { e4 = x; }
  ok(e4 && e4.kind === 'unavailable' && e4.message === NA && !Object.keys(stF.all()).length, 'the first piece refused (4xx) → the same plain message, nothing kept half-done', e4 && { m: e4.message, why: e4.why });
  M.patchRefuse = 0;
  ok(BU.MIN.bid === 45 * MB && BU.MIN.crm === 45 * MB, 'only files over 45 MB take the new path (both sides)');
  const Ep = BU.create(nodeOpts(memStore())); Ep.prefetch([fakeFile('Small.pdf', 45 * MB, 26), fakeFile('Smaller.pdf', 44 * MB, 27)], 'bid'); Ep.prefetch([fakeFile('S.pdf', 45 * MB, 28)], 'crm');
  ok(Ep.jobs().length === 0, 'a 45 MB / 44 MB file is never started on the new path (today\'s upload handles it)');
  const Ec = BU.create(nodeOpts(memStore()));
  const rc = await Ec.crm(fakeFile('Spec Book.pdf', 60 * MB, 23));
  ok(JSON.stringify(Object.keys(rc).sort()) === JSON.stringify(['name', 'ref', 'size', 'type']) && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(rc.ref), 'crm: { ref, name, type, size } like the CRM file store', rc);
}

console.log('3. the browser: tray, pause / resume, auto-retry, reload, screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = require('playwright');
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  await page.goto(WEB + '/'); await page.waitForFunction(() => !!window.GCBigUpload && !!window.GCBigUpload.bid);
  M.delay = 120;
  await page.evaluate(() => { window.R = {}; const go = (k, n, mb, seed) => window.GCBigUpload.bid(window.mkFile(n, mb, seed)).then(r => { window.R[k] = r; }, e => { window.R[k] = { err: e.message, kind: e.kind }; });
    go('a', 'Clarendon MOB - Full Plan Set.pdf', 300, 31); go('b', 'Project Manual - Specs Div 01-33.pdf', 90, 32); go('c', 'Addendum 2.pdf', 30, 33); });
  await page.waitForFunction(() => { const j = window.GCBigUpload.jobs()[0]; return j && j.sent / j.size > 0.12; }, null, { timeout: 60000 });
  const t1 = await page.locator('#gc-bigup').innerText();
  ok(/Uploading 3 files/.test(t1) && /\d+% · /.test(t1) && /Waiting its turn/.test(t1) && (await page.locator('#gc-bigup [data-bu-act=pause]').count()) === 2, 'tray: % bars for the two running, the third waits its turn, ⏸ Pause on each', t1.slice(0, 300));
  await page.screenshot({ path: path.join(SHOTS, 'bigupload_desktop_1440.png') });
  /* pause the big one */
  await page.locator('#gc-bigup [data-bu-act=pause]').first().click();
  await page.waitForFunction(() => window.GCBigUpload.jobs()[0].state === 'paused', null, { timeout: 15000 });
  const s1 = await page.evaluate(() => window.GCBigUpload.jobs()[0].sent); await sleep(1200); const s2 = await page.evaluate(() => window.GCBigUpload.jobs()[0].sent);
  ok(s1 === s2 && (await page.locator('#gc-bigup [data-bu-act=resume]').count()) === 1, '⏸ Pause stops it (no bytes move); ▶ Resume shows', { s1, s2 });
  await page.screenshot({ path: path.join(SHOTS, 'bigupload_desktop_1440_paused.png') });
  const objA = await page.evaluate(() => window.GCBigUpload.jobs()[0].rec.path);
  M.failAt[objA] = Math.min(250 * MB, upFor(objA)[0].off + 30 * MB);   /* a dropped connection after it resumes */
  M.delay = 15;
  await page.locator('#gc-bigup [data-bu-act=resume]').first().click();
  await page.waitForFunction(() => window.R.a && window.R.b && window.R.c, null, { timeout: 120000 });
  const R = await page.evaluate(() => window.R);
  const upA = upFor(objA)[0];
  ok(R.a.fileRef === objA && upA.done && upA.got === 300 * MB && upA.sha === shaOf(31, 300 * MB) && M.creates[objA] === 1, 'browser: 300 MB finished after pause + resume + a dropped connection (retried by itself), bytes exact', { got: upA.got, R: R.a });
  ok(['a', 'b', 'c'].every(k => R[k] && JSON.stringify(Object.keys(R[k]).sort()) === '["fileRef","name","size","type"]'), 'browser: every record is { name, size, type, fileRef }', R);
  /* reload mid-upload */
  M.delay = 120;
  await page.evaluate(() => { window.GCBigUpload.bid(window.mkFile('Revised Sheets A-201 to A-240.pdf', 60, 41)); });
  await page.waitForFunction(() => { const j = window.GCBigUpload.jobs().find(x => /Revised/.test(x.name)); return j && j.sent >= 18 * 1048576; }, null, { timeout: 60000 });
  await page.reload(); await page.waitForSelector('#gc-bigup [data-bu-old]', { timeout: 10000 });
  const t2 = await page.locator('#gc-bigup').innerText();
  ok(/Unfinished/.test(t2) && /pick the same file again/.test(t2), 'after a reload the tray says "Unfinished … pick the same file again"', t2.slice(0, 200));
  await page.screenshot({ path: path.join(SHOTS, 'bigupload_desktop_1440_unfinished.png') });
  M.delay = 10;
  const objR = Object.values(M.ups).find(u => /Revised_Sheets/.test(u.meta.objectName)).meta.objectName, offR = upFor(objR)[0].off;
  const RR = await page.evaluate(() => window.GCBigUpload.bid(window.mkFile('Revised Sheets A-201 to A-240.pdf', 60, 41)).then(r => r, e => ({ err: e.message })));
  const upR = upFor(objR)[0];
  ok(RR.fileRef === objR && upR.done && upR.got === 60 * MB && upR.sha === shaOf(41, 60 * MB) && M.creates[objR] === 1 && offR >= 18 * MB, 'picked again after the reload: finished from ' + Math.round(offR / MB) + ' MB, nothing sent twice', { RR, got: upR.got });
  ok(!errs.length, 'no page errors, no browser pop-ups', errs);
  /* phone */
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pp = await ph.newPage(); await pp.goto(WEB + '/'); await pp.waitForFunction(() => !!window.GCBigUpload);
  M.delay = 120;
  await pp.evaluate(() => { window.GCBigUpload.bid(window.mkFile('Clarendon MOB - Full Plan Set.pdf', 240, 51)); window.GCBigUpload.bid(window.mkFile('Addendum 3 - Revised Doors.pdf', 36, 52)); });
  await pp.waitForFunction(() => { const j = window.GCBigUpload.jobs()[0]; return j && j.sent / j.size > 0.2; }, null, { timeout: 60000 });
  const box = await pp.locator('#gc-bigup').boundingBox();
  const sw = await pp.evaluate(() => document.documentElement.scrollWidth);
  ok(box && box.x >= 11 && box.x + box.width <= 390 - 11 && sw <= 390, 'phone 390: the tray fits with a gutter, no sideways scroll', { box, sw });
  await pp.screenshot({ path: path.join(SHOTS, 'bigupload_phone_390.png') });
  M.delay = 0;
  await ph.close(); await ctx.close();
} finally { await browser.close(); }

console.log('4. the hooks');
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(html.includes('<script src="bigupload.js"></script>') && html.includes('input.size > 45 * 1048576 && window.GCBigUpload') && html.includes('window.GCBigUpload.crm(input, opts)'), 'index.html loads /bigupload.js; the CRM file store sends ONLY a file over 45 MB in pieces (the rest: unchanged path)');
  ok(/storeFile[\s\S]{0,1200}return toBlob\(input, opts\)/.test(html), 'the ordinary upload pipeline after the hook is untouched');
  const orig = /var meta = \{ ref: ref, name: name, type: ftype, size: fin\.size, hash: hash,\s*uploadedAt: [^,]+, by: [^}]+\}/.exec(html), hook = /var meta = \{ ref: m\.ref, name: [^,]+, type: m\.type, size: m\.size, hash: p\.hash, uploadedAt: [^,]+, by: [^}]+\}/.exec(html);
  const keys = s => (s.match(/(\w+):/g) || []).map(x => x.slice(0, -1)).filter(k => !/^(opts|input)$/.test(k));
  ok(orig && hook && JSON.stringify(keys(orig[0])) === JSON.stringify(keys(hook[0])), 'the big file\'s CRM record has the same fields as an ordinary upload (ref, name, type, size, hash, uploadedAt, by)', hook && keys(hook[0]));
  ok(!/if \(f\.size > 50 \* 1048576\) \{ left\.push/.test(html) && !/up to 50 MB a file \(bigger: add a/.test(html), 'no 50 MB block left on 📢 Put on bid portal / the bid portal dialog / 📂 Manage');
  const { execFileSync } = await import('child_process');
  const again = execFileSync('python3', [path.join(ROOT, 'tools/patch_BIGUPLOAD.py'), path.join(ROOT, 'index.html')], { cwd: ROOT }).toString();
  ok(/already patched/.test(again), 'tools/patch_BIGUPLOAD.py is idempotent');
  const app = fs.readFileSync(path.join(ROOT, 'subportal-app/src/App.jsx'), 'utf8'), sp = fs.readFileSync(path.join(ROOT, 'subportal/index.html'), 'utf8');
  ok(!/Over 50 MB\? Paste/.test(app) && /Or paste a Drive \/ Dropbox link/.test(app) && /bigPrefetch\(files\)/.test(app), 'bid app: the link is an option, not a requirement; big files start at once');
  const st = fs.readFileSync(path.join(ROOT, 'subportal-app/src/storage.js'), 'utf8'), spi = fs.readFileSync(path.join(ROOT, 'subportal-app/index.html'), 'utf8');
  ok(spi.includes('/bigupload.js') && /bigReady\(blob && blob\.size\)/.test(st) && /size > B\.MIN\.bid/.test(st) && sp.includes('/bigupload.js') && sp.includes('/plansplit.js'), 'bid app SOURCE wired (over 45 MB only; staff only); r242 rebuilt bid site loads /bigupload.js + /plansplit.js');
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  ok(toml.indexOf('bids.grayco-cs.com/bigupload.js') > -1 && toml.indexOf('bids.grayco-cs.com/bigupload.js') < toml.indexOf('from = "https://bids.grayco-cs.com/*"'), 'bids.grayco-cs.com serves /bigupload.js (before the catch-all)');
  /* 📢 Put on bid portal: a big CRM file is copied inside the store */
  const BP = require(path.join(ROOT, 'netlify/functions/_lib/bid-portal.js'));
  const mk = BP.make || (BP._make);
  if (typeof mk === 'function') {
    const inst = mk({ env: () => '', s: v => v == null ? '' : String(v).trim(), low: v => String(v || '').toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), sbUrl: () => SBURL, svcH: x => Object.assign({ apikey: SVC }, x || {}), kvCas: async () => ({}), kvGet: async () => null });
    const cf = inst._copyFile || inst.copyFile;
    if (cf) { const r = await cf({ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'Full set', type: 'pdf', size: 400 * MB });
      ok(r && r.fileRef && /\.pdf$/.test(r.name) && M.copies.length === 1 && M.copies[0].destinationBucket === 'subportal-files' && M.copies[0].bucketId === 'crm-files', 'Put on bid portal: a 400 MB CRM file is copied inside Supabase (never through the function), named with its extension', { r, c: M.copies }); }
    else ok(/copyBig/.test(fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/bid-portal.js'), 'utf8')), 'Put on bid portal: big files use the in-store copy');
  } else ok(/copyBig/.test(fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/bid-portal.js'), 'utf8')), 'Put on bid portal: big files use the in-store copy');
  const spj = fs.readFileSync(path.join(ROOT, 'netlify/functions/subportal.js'), 'utf8');
  ok(/const bigZip = ext === 'zip' && Number\(body\.size\) > MAX_FILE;/.test(spj) && /PLAN_EXT\[ext\] \|\| 'application\/zip'/.test(spj), 'a ZIP over 50 MB is kept as one plan file (not unpacked in a function)');
}

console.log('5. PLANSPLIT: a 150 MB, 60-sheet PDF split in the browser before upload');
{
  const PL = require(path.join(ROOT, 'vendor/pdf-lib-1.17.1.min.js')), JZ = require(path.join(ROOT, 'vendor/jszip-3.10.1.min.js'));
  const DIR = fs.mkdtempSync(path.join('/dev/shm', 'plansplit-'));
  async function genPdf(file, sheets, perMB){
    const doc = await PL.PDFDocument.create(), font = await doc.embedFont(PL.StandardFonts.Helvetica);
    for (let n = 1; n <= sheets; n++) {
      const pg = doc.addPage([2592, 1728]); pg.drawText('SHEET ' + n, { x: 100, y: 1600, size: 60, font });
      const body = Buffer.alloc(Math.round(perMB * MB)); body.write('% SHEET ' + n + '\n'); for (let o = 12; o < body.length; o += 64) { const h = crypto.randomBytes(30).toString('hex'); body.write('%' + h + '\n', o, 'latin1'); }
      const ref = doc.context.register(doc.context.stream(body)); pg.node.addContentStream(ref);
    }
    const bytes = await doc.save({ useObjectStreams: false }); fs.writeFileSync(file, bytes); return bytes.length;
  }
  const big = path.join(DIR, 'Clarendon MOB Full Set.pdf'), sz = await genPdf(big, 60, 2.5);
  ok(sz > 150 * MB && sz < 160 * MB, 'made a ' + Math.round(sz / MB) + ' MB, 60-sheet PDF');
  const specs = path.join(DIR, 'Specs.pdf'); await genPdf(specs, 19, 2.5);
  const small = path.join(DIR, 'A-101.pdf'); await genPdf(small, 1, 0.1);
  const z = new JZ(); z.file('Plans/A-101.pdf', fs.readFileSync(small)); z.file('Specs.pdf', fs.readFileSync(specs)); z.file('__MACOSX/._Specs.pdf', 'x');
  const zipf = path.join(DIR, 'Bid set.zip'); fs.writeFileSync(zipf, await z.generateAsync({ type: 'nodebuffer', compression: 'STORE' }));
  const browser2 = await chromium.launch();
  try {
    const pg = await (await browser2.newContext()).newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(WEB + '/split.html'); await pg.waitForFunction(() => !!window.GCPlanSplit);
    await pg.setInputFiles('#f', [big, zipf]);
    const t0 = Date.now();
    const R = await pg.evaluate(async () => {
      const says = []; const parts = await window.GCPlanSplit.expand(document.getElementById('f').files, t => says.push(t));
      const out = [];
      for (const f of parts) {
        const info = { name: f.name, size: f.size, tag: window.GCPlanSplit.tagOf(f), sheets: [] };
        if (/\.pdf$/i.test(f.name)) { const d = await window.PDFLib.PDFDocument.load(await f.arrayBuffer());
          for (const p of d.getPages()) { const c = p.node.Contents(); const arr = c instanceof window.PDFLib.PDFArray ? c.asArray() : [c]; let txt = '';
            for (const r of arr) { const st = d.context.lookup(r); const b = st.contents || st.getContents(); txt += new TextDecoder('latin1').decode(b.slice(0, 40)); }
            const m = /% SHEET (\d+)/.exec(txt); info.sheets.push(m ? +m[1] : 0); } }
        out.push(info);
      }
      return { says, out };
    });
    const secs = Math.round((Date.now() - t0) / 1000);
    const setParts = R.out.filter(x => x.tag && x.tag.name === 'Clarendon MOB Full Set.pdf'), N = setParts.length;
    const allSheets = [].concat(...setParts.map(x => x.sheets));
    ok(N >= 4 && setParts.every(x => x.size < 40 * MB), 'split into ' + N + ' parts, each under 40 MB (' + secs + ' s)', setParts.map(x => Math.round(x.size / MB)));
    ok(allSheets.length === 60 && allSheets.every((v, i) => v === i + 1), 'whole sheets, all 60, in order', allSheets);
    const re = /^Clarendon MOB Full Set \(part (\d+) of (\d+), sheets (\d+)–(\d+)\)\.pdf$/;
    ok(setParts.every((x, i) => { const m = re.exec(x.name); return m && +m[1] === i + 1 && +m[2] === N && +m[3] === x.sheets[0] && +m[4] === x.sheets[x.sheets.length - 1] && x.tag.part === i + 1 && x.tag.of === N && x.tag.id === setParts[0].tag.id; }),
      'named "<name> (part i of N, sheets a–b).pdf", one plan-set tag, in order', setParts.map(x => x.name));
    ok(setParts.every(x => x.size <= 45 * MB) && setParts.every(x => !(x.size > BU.MIN.bid)), 'every part goes through the EXISTING normal upload (≤ 45 MB — the resumable path is not used)');
    const fromZip = R.out.filter(x => !x.tag || x.tag.name === 'Specs.pdf');
    ok(fromZip.some(x => x.name === 'A-101.pdf') && fromZip.filter(x => x.tag && x.tag.name === 'Specs.pdf').length >= 2 && !R.out.some(x => /MACOSX|^\._/.test(x.name)) && fromZip.every(x => x.size < 40 * MB),
      'a ZIP over 45 MB is unpacked in the browser; its big PDF is split too; Mac extras skipped', fromZip.map(x => x.name + ' ' + Math.round(x.size / MB)));
    ok(R.says.some(t => /^Splitting Clarendon MOB Full Set\.pdf… \d+\/\d+ parts$/.test(t)) && R.says.some(t => /Uploading…$/.test(t)) && R.says.some(t => /^Unpacking Bid set\.zip/.test(t)), 'progress: "Splitting… 3/7 parts", "Unpacking…", "· Uploading…"', R.says.slice(-4));
    ok(!errs.length, 'no page errors while splitting', errs);
  } finally { await browser2.close(); fs.rmSync(DIR, { recursive: true, force: true }); }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), app = fs.readFileSync(path.join(ROOT, 'subportal-app/src/App.jsx'), 'utf8'), spj = fs.readFileSync(path.join(ROOT, 'netlify/functions/subportal.js'), 'utf8');
  ok((html.match(/patch PLANSPLIT: big plans → loadable parts first/g) || []).length === 2 && /GCPlanSplit\.expand\(files, function\(t\)\{ toast\(t\); \}\)/.test(html) && html.includes('<script src="plansplit.js"></script>'), 'CRM: 📢 Put on bid portal, the bid portal dialog, the bid queue and 📂 Manage split before the normal upload');
  ok((app.match(/expandBig\(/g) || []).length >= 4 && /planSet: planTag\(f\)/.test(app) && /planSet: ps/.test(spj), 'bid app source + plans-import keep the parts as one plan set (planSet tag)');
}

sb.close(); web.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
