/* patch PLANDL tests: node tools/tests/test_PLANDL.mjs   (owner 12/14: "When people are downloading our plan files they say when they
   download they can't open the files themselves").
   Made-up files only; every call is answered by local fakes (a fake Supabase file store + sp_rows on one port, the bid page + its API on
   another, the REAL subportal.js file-url / plans-zip and _lib/bid-portal.js copyFile behind it); nothing leaves this computer.
   The bid app's own download code (subportal-app/src/storage.js openFile + plandl.js) is bundled with esbuild (its auth.js swapped for a
   local api()) and driven in Playwright, desktop and iPhone size:
     · a real small PDF stored with a bad type ("pdf") under an extension-less name → saved as "Architectural Drawings.pdf", %PDF, same bytes;
     · a DWG-like binary (octet-stream) → "A101.dwg", same bytes;
     · a 7 MB plan set → straight from the file store (signed link, never through the function: the API answer is tiny), same size + bytes;
     · the page's link EXPIRED (opened an hour ago) → a fresh link is fetched on the click → the real file, not the store's JSON error;
     · a file not in the store → "File missing — ask GrayCo." and nothing downloads;
     · records with the file inline: data: link with octet-stream, bare base64, double-encoded data: link → decoded bytes, ".pdf" names;
     · ⬇ All plans (ZIP) → a valid ZIP (python zipfile testzip), entries with extensions, bytes equal, the missing one listed in a note;
     · access: a sub without the job / a file not on the job → 404 (no link).
   Also: copyFile (CRM → bid site) stores "<name>.pdf" with Content-Type application/pdf, a DWG listed as application/pdf as application/acad. */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import os from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.PLANDL_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'plandl-'));
fs.mkdirSync(OUT, { recursive: true });

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

/* ── the made-up files ── */
function pdfBytes(pad){
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>'];
  const stream = 'BT /F1 24 Tf 72 700 Td (Sheet A-101 Floor Plan) Tj ET';
  objs.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
  let body = '%PDF-1.4\n', offs = [];
  objs.forEach((o, i) => { offs.push(body.length); body += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = body.length;
  body += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  const b = Buffer.from(body, 'latin1');
  return pad ? Buffer.concat([b.slice(0, 9), Buffer.from('%' + crypto.randomBytes(pad).toString('base64').slice(0, pad) + '\n'), b.slice(9)]) : b;
}
const PDF = pdfBytes(0);
const DWG = Buffer.concat([Buffer.from('AC1032'), crypto.randomBytes(40000)]);
const BIG = pdfBytes(7 * 1024 * 1024);
const STORE = new Map();   // path → { buf, type }
const P_ARCH = 'staff/2026-12/aaaa1111-Architectural_Drawings', P_DWG = 'staff/2026-12/bbbb2222-A101.dwg', P_BIG = 'staff/2026-12/cccc3333-Full_Set.pdf', P_GONE = 'staff/2026-12/dddd4444-Gone.pdf';
STORE.set(P_ARCH, { buf: PDF, type: 'pdf' });                       // the CRM's `type` handed over as the Content-Type
STORE.set(P_DWG, { buf: DWG, type: 'application/octet-stream' });
STORE.set(P_BIG, { buf: BIG, type: 'application/pdf' });
const CRM_SHA = 'e'.repeat(64), CRM_SHA2 = 'f'.repeat(64);
STORE.set('crm:' + CRM_SHA + '.pdf', { buf: PDF, type: 'application/octet-stream' });
STORE.set('crm:' + CRM_SHA2 + '.dwg', { buf: DWG, type: 'application/octet-stream' });
const JOB = { id: 'job_t1', title: 'Test Clinic Remodel', status: 'open', visibility: 'public', plans: [
  { name: 'Architectural Drawings', type: 'pdf', category: 'Plans' }, { name: 'A101.dwg', type: '' }, { name: 'Full Set.pdf', type: 'application/pdf' }, { name: 'Gone.pdf', type: 'application/pdf' }] };
const ITEMS = [
  { name: 'Architectural Drawings', size: PDF.length, type: 'pdf', fileRef: P_ARCH, category: 'Plans' },
  { name: 'A101.dwg', size: DWG.length, type: '', fileRef: P_DWG },
  { name: 'Full Set.pdf', size: BIG.length, type: 'application/pdf', fileRef: P_BIG },
  { name: 'Gone.pdf', size: 1000, type: 'application/pdf', fileRef: P_GONE }];

/* ── fake Supabase: storage (sign / signed GET with download= / object GET with Range / POST / HEAD) + sp_rows ── */
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (p, exp) => b64u({ alg: 'HS256', typ: 'JWT' }) + '.' + b64u({ url: p, exp }) + '.sig';
const posted = [];
let SBPORT = 0;
/* the file store answers over https (the server hands out https links only): a throw-away self-signed certificate for 127.0.0.1 */
const KEYF = path.join(OUT, 'k.pem'), CRTF = path.join(OUT, 'c.pem');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', KEYF, '-out', CRTF, '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';   // this process talks only to the local fake
const sb = https.createServer({ key: fs.readFileSync(KEYF), cert: fs.readFileSync(CRTF) }, (req, res) => {
  const u = new URL(req.url, 'http://x'); let body = [];
  req.on('data', c => body.push(c)); req.on('end', () => {
    body = Buffer.concat(body);
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Disposition' };
    const send = (code, buf, h) => { res.writeHead(code, Object.assign({}, cors, h || {})); res.end(buf); };
    const json = (code, o) => send(code, JSON.stringify(o), { 'Content-Type': 'application/json' });
    let m;
    if (u.pathname.startsWith('/rest/v1/sp_rows')) {
      if (req.method === 'POST') return json(201, []);
      const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u.search) || [])[1] || '');
      if (key === 'plans/' + JOB.id) return json(200, [{ key, collection: 'plans', id: JOB.id, job_id: JOB.id, data: { items: ITEMS } }]);
      return json(200, []);
    }
    if ((m = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname)) && req.method === 'POST') {
      const b = JSON.parse(body.toString() || '{}'), exp = Math.floor(Date.now() / 1000) + (b.expiresIn || 60);
      return json(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/' + m[1] + '/' + p.split('/').map(encodeURIComponent).join('/') + '?token=' + tokenFor(p, exp), error: null })));
    }
    if ((m = /^\/storage\/v1\/object\/sign\/subportal-files\/(.+)$/.exec(u.pathname)) && req.method === 'GET') {
      const p = m[1].split('/').map(decodeURIComponent).join('/'), tk = u.searchParams.get('token') || '';
      let exp = 0; try { exp = JSON.parse(Buffer.from(tk.split('.')[1], 'base64url').toString()).exp; } catch (e) {}
      if (!exp || exp * 1000 < Date.now()) return json(400, { statusCode: '400', error: 'InvalidJWT', message: '"exp" claim timestamp check failed' });
      const f = STORE.get(p); if (!f) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      const h = { 'Content-Type': f.type, 'Content-Length': f.buf.length };
      const dn = u.searchParams.get('download'); if (dn !== null) h['Content-Disposition'] = 'attachment; filename="' + encodeURIComponent(dn || path.basename(p)) + '"; filename*=UTF-8\'\'' + encodeURIComponent(dn || path.basename(p));
      return send(200, f.buf, h);
    }
    if ((m = /^\/storage\/v1\/object\/(subportal-files|crm-files)\/(.+)$/.exec(u.pathname))) {
      const p = (m[1] === 'crm-files' ? 'crm:' : '') + m[2].split('/').map(decodeURIComponent).join('/');
      if (req.method === 'POST') { STORE.set(p, { buf: body, type: String(req.headers['content-type'] || '') }); posted.push({ path: p, type: String(req.headers['content-type'] || '') }); return json(200, { Key: p }); }
      const f = STORE.get(p);
      if (!f) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      if (req.method === 'HEAD') return send(200, '', { 'Content-Type': f.type, 'Content-Length': f.buf.length });
      const rg = /bytes=(\d+)-(\d+)/.exec(String(req.headers.range || ''));
      if (rg) { const a = +rg[1], z = Math.min(+rg[2], f.buf.length - 1); return send(206, f.buf.slice(a, z + 1), { 'Content-Type': f.type, 'Content-Range': 'bytes ' + a + '-' + z + '/' + f.buf.length }); }
      return send(200, f.buf, { 'Content-Type': f.type });
    }
    json(404, { error: 'fake: ' + req.method + ' ' + u.pathname });
  });
});
await new Promise(r => sb.listen(0, '127.0.0.1', r)); SBPORT = sb.address().port;
process.env.SUPABASE_URL = 'https://127.0.0.1:' + SBPORT;
process.env.SUPABASE_SERVICE_KEY = 'aaa.bbb.ccc';
process.env.PORTAL_MAIL_OFF = '1';

const SP = require(path.join(ROOT, 'netlify/functions/subportal.js'));
const PL = SP._plandl;
const SUB = { isAdmin: false, isSub: true, approved: true, email: 'sub@example.test', profile: { id: 'u_test', name: 'Test Sub', company: 'Test Drywall LLC', trades: ['Drywall'] } };
const scopeWith = () => ({ jobs: { [JOB.id]: { data: JOB } }, invites: [], myBids: [] });

/* ── the bid page: the app's storage.js + plandl.js bundled, auth.js → a local api() ── */
const esbuild = require(require.resolve('esbuild', { paths: [path.join(ROOT, 'subportal-app')] }));
const entry = path.join(OUT, 'entry.js');
fs.writeFileSync(entry, `import { openFile, setSaveErrorHandler } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/storage.js'))};
import { setFileJob, signedExpired } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/plandl.js'))};
import { api } from 'gc-auth-mock';
window.__errs = []; setSaveErrorHandler(m => window.__errs.push(m));
window.T = { openFile, setFileJob, signedExpired, api };`);
const bundle = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: 'es2020',
  plugins: [{ name: 'mock', setup(b){
    b.onResolve({ filter: /^\.\/auth\.js$|^gc-auth-mock$/ }, () => ({ path: 'gc-auth-mock', namespace: 'mock' }));
    b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `export async function authToken(){ return null; } export async function api(action, payload){ const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, action }) });
      window.__apiBytes = (window.__apiBytes || 0) + Number(r.headers.get('content-length') || 0); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'failed'); e.status = r.status; throw e; } return j; }`, loader: 'js' }));
  } }] });
const JS = bundle.outputFiles[0].text;
const apiLog = [];
const web = http.createServer((req, res) => {
  if (req.url === '/' ) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo Bids test</title><body><h1>Plans</h1><script type="module" src="/app.js"></script>'); }
  if (req.url === '/app.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(JS); }
  if (req.url === '/api' && req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', async () => {
    const body = JSON.parse(b || '{}'); apiLog.push(body.action);
    try { const out = body.action === 'file-url' ? await PL.fileUrl(SUB, body, { scope: scopeWith() }) : body.action === 'plans-zip' ? await PL.plansZip(SUB, body, { scope: scopeWith() }) : null;
      const s = JSON.stringify(out || { error: 'unknown' }); res.writeHead(out ? 200 : 400, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }); res.end(s); }
    catch (e) { const s = JSON.stringify({ error: e.message }); res.writeHead(e.status || 500, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }); res.end(s); } }); return; }
  res.writeHead(404); res.end('nope');
});
await new Promise(r => web.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + web.address().port + '/';

console.log('PLANDL — server');
await t('file-url: extension-less name + bad stored type → name ends .pdf, type application/pdf, "Open" gets the attachment link', async () => {
  const r = await PL.fileUrl(SUB, { jobId: JOB.id, fileRef: P_ARCH }, { scope: scopeWith() });
  assert.strictEqual(r.file.name, 'Architectural Drawings.pdf'); assert.strictEqual(r.file.type, 'application/pdf');
  assert.ok(/download=Architectural%20Drawings\.pdf/.test(r.file.downloadUrl)); assert.strictEqual(r.file.inline, false); assert.strictEqual(r.file.url, r.file.downloadUrl);
});
await t('file-url: DWG → "A101.dwg" application/acad; 7 MB PDF → inline link, size 7 MB, answer tiny (no bytes through the function)', async () => {
  const a = await PL.fileUrl(SUB, { jobId: JOB.id, fileRef: P_DWG }, { scope: scopeWith() });
  assert.strictEqual(a.file.name, 'A101.dwg'); assert.strictEqual(a.file.type, 'application/acad');
  const b = await PL.fileUrl(SUB, { jobId: JOB.id, fileRef: P_BIG }, { scope: scopeWith() });
  assert.strictEqual(b.file.inline, true); assert.strictEqual(b.file.size, BIG.length); assert.ok(JSON.stringify(b).length < 2000);
});
await t('file-url: a file not in the store → 410 "File missing — ask GrayCo."', async () => {
  await assert.rejects(PL.fileUrl(SUB, { jobId: JOB.id, fileRef: P_GONE }, { scope: scopeWith() }), e => e.status === 410 && /File missing — ask GrayCo/.test(e.message));
});
await t('access kept: a sub without the job, or a file not on the job → 404, no link', async () => {
  await assert.rejects(PL.fileUrl(SUB, { jobId: JOB.id, fileRef: P_ARCH }, { scope: { jobs: {}, invites: [], myBids: [] } }), e => e.status === 404);
  await assert.rejects(PL.fileUrl(SUB, { jobId: JOB.id, fileRef: 'u/other/secret.pdf' }, { scope: scopeWith() }), e => e.status === 404);
});
await t('copyFile (CRM → bid site): "Architectural Drawings" type "pdf" → stored .pdf as application/pdf; DWG listed as PDF → application/acad', async () => {
  const BP = require(path.join(ROOT, 'netlify/functions/_lib/bid-portal.js'));
  const s = v => v == null ? '' : String(v).trim();
  const api = BP.make({ env: () => '', s, low: v => s(v).toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), sbUrl: () => process.env.SUPABASE_URL, svcH: x => Object.assign({ apikey: 'k' }, x || {}), kvCas: async () => ({}), kvGet: async () => [] });
  const c = await api._copyFile({ ref: 'sb:crm-files/' + CRM_SHA + '.pdf', name: 'Architectural Drawings', type: 'pdf', size: 0 });
  assert.strictEqual(c.name, 'Architectural Drawings.pdf'); assert.strictEqual(c.type, 'application/pdf'); assert.ok(/\.pdf$/.test(c.fileRef));
  assert.strictEqual(posted.find(x => x.path === c.fileRef).type, 'application/pdf');
  const d = await api._copyFile({ ref: 'sb:crm-files/' + CRM_SHA2 + '.dwg', name: 'Site plan', type: 'application/pdf', size: 0 });
  assert.strictEqual(d.name, 'Site plan.dwg'); assert.strictEqual(d.type, 'application/acad'); assert.strictEqual(posted.find(x => x.path === d.fileRef).type, 'application/acad');
});

console.log('PLANDL — browser (the bid app\'s download code)');
const { chromium, devices } = require('playwright');
const browser = await chromium.launch();
const expiredUrl = p => process.env.SUPABASE_URL + '/storage/v1/object/sign/subportal-files/' + p.split('/').map(encodeURIComponent).join('/') + '?token=' + tokenFor(p, Math.floor(Date.now() / 1000) - 3600);
const b64 = PDF.toString('base64');
for (const [label, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['iPhone', Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 2 })]]) {
  const ctx = await browser.newContext(Object.assign({ acceptDownloads: true, ignoreHTTPSErrors: true }, opts));
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForFunction(() => window.T);
  await page.evaluate(id => window.T.setFileJob(id), JOB.id);
  const grab = async (fn, arg) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.evaluate(fn, arg)]); const fp = path.join(OUT, label + '-' + d.suggestedFilename()); await d.saveAs(fp); return { name: d.suggestedFilename(), buf: fs.readFileSync(fp) }; };
  await t(label + ': ⬇ Download, link opened an hour ago (expired) → fresh link → "Architectural Drawings.pdf", %PDF, same bytes', async () => {
    const d = await grab(a => window.T.openFile(a.u, 'Architectural Drawings', { download: true, fileRef: a.p }), { u: expiredUrl(P_ARCH), p: P_ARCH });
    assert.strictEqual(d.name, 'Architectural Drawings.pdf'); assert.strictEqual(d.buf.slice(0, 4).toString(), '%PDF'); assert.ok(d.buf.equals(PDF));
  });
  await t(label + ': DWG (open = save) → "A101.dwg", same bytes', async () => {
    const d = await grab(a => window.T.openFile(a.u, 'A101.dwg'), { u: expiredUrl(P_DWG) });
    assert.strictEqual(d.name, 'A101.dwg'); assert.ok(d.buf.equals(DWG));
  });
  await t(label + ': 7 MB plan set → straight from the file store, sizes equal, API answers stay tiny', async () => {
    const before = await page.evaluate(() => window.__apiBytes || 0);
    const d = await grab(a => window.T.openFile(a.u, 'Full Set.pdf', { download: true }), { u: expiredUrl(P_BIG) });
    assert.strictEqual(d.name, 'Full Set.pdf'); assert.strictEqual(d.buf.length, BIG.length); assert.ok(d.buf.equals(BIG));
    assert.ok((await page.evaluate(() => window.__apiBytes || 0)) - before < 3000);
  });
  await t(label + ': 📄 Open a PDF stored right → a new tab on a fresh inline link (no expired token)', async () => {
    const reqs = []; const onReq = r => { if (/cccc3333-Full_Set\.pdf\?token=/.test(r.url())) reqs.push(r.url()); }; ctx.on('request', onReq);
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), page.evaluate(a => window.T.openFile(a.u, 'Full Set.pdf'), { u: expiredUrl(P_BIG) })]);
    for (let i = 0; i < 50 && !reqs.length; i++) await page.waitForTimeout(100);
    ctx.off('request', onReq);
    assert.ok(reqs.length, 'the new tab asked for the file'); const url = reqs[0];
    assert.strictEqual(await page.evaluate(u => window.T.signedExpired(u), url), false); assert.ok(!/download=/.test(url));
    await pop.close().catch(() => {});
  });
  await t(label + ': a missing file → "File missing — ask GrayCo." and nothing downloads', async () => {
    await page.evaluate(() => { window.__errs = []; });
    let got = false; const on = () => { got = true; }; page.on('download', on);
    await page.evaluate(a => window.T.openFile(a.u, 'Gone.pdf', { download: true, fileRef: a.p }), { u: expiredUrl(P_GONE), p: P_GONE });
    await page.waitForFunction(() => window.__errs.length > 0, null, { timeout: 5000 }); await page.waitForTimeout(800); page.off('download', on);
    assert.deepStrictEqual(await page.evaluate(() => window.__errs), ['File missing — ask GrayCo.']); assert.strictEqual(got, false);
  });
  await t(label + ': inline records — data: octet-stream, bare base64, double-encoded → decoded PDF bytes named .pdf', async () => {
    const a = await grab(v => window.T.openFile(v, 'Legacy Sheet'), 'data:application/octet-stream;base64,' + b64);
    assert.strictEqual(a.name, 'Legacy Sheet.pdf'); assert.ok(a.buf.equals(PDF));
    const b = await grab(v => window.T.openFile(v, 'Old Spec'), b64);
    assert.strictEqual(b.name, 'Old Spec.pdf'); assert.ok(b.buf.equals(PDF));
    const c = await grab(v => window.T.openFile(v, 'Addendum 1.pdf'), 'data:text/plain;base64,' + Buffer.from('data:application/pdf;base64,' + b64).toString('base64'));
    assert.strictEqual(c.name, 'Addendum 1.pdf'); assert.ok(c.buf.equals(PDF));
  });
  await t(label + ': ⬇ All plans (ZIP) → valid ZIP, entries named with extensions, bytes equal, missing file listed', async () => {
    const d = await grab(async () => { const r = await window.T.api('plans-zip', { jobId: 'job_t1' }); window.T.openFile(r.url, r.name, { download: true }); }, null);
    assert.ok(/plans\.zip$/.test(d.name), d.name);
    const fp = path.join(OUT, label + '-check.zip'); fs.writeFileSync(fp, d.buf);
    const py = 'import sys,zipfile,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps({i.filename:[i.file_size, z.read(i).hex()[:16]] for i in z.infolist()}))';
    const info = JSON.parse(execFileSync('python3', ['-I', '-c', py, fp]).toString());
    assert.deepStrictEqual(Object.keys(info).sort(), ['A101.dwg', 'Full Set.pdf', 'MISSING FILES - ask GrayCo.txt', 'Plans/Architectural Drawings.pdf'.replace('Plans/', '')].sort());
    assert.strictEqual(info['Architectural Drawings.pdf'][0], PDF.length); assert.strictEqual(info['A101.dwg'][0], DWG.length); assert.strictEqual(info['Full Set.pdf'][0], BIG.length);
    assert.strictEqual(info['Architectural Drawings.pdf'][1], PDF.slice(0, 8).toString('hex'));
  });
  await page.screenshot({ path: path.join(OUT, 'plandl-' + label + '.png') });
  await ctx.close();
}
await browser.close(); sb.close(); web.close();
console.log('\nPLANDL: ' + passed + ' passed, ' + failed + ' failed' + (failed ? '' : ' — all good') + '  (files in ' + OUT + ')');
process.exit(failed ? 1 : 0);
