// tools/tests/test_QARCHIVE.mjs — patch QARCHIVE: 🗄 Quarterly archive in a real browser (Playwright), the way an Admin uses it:
// the Jan 31 / Feb 28 practice run builds itself when the Admin opens ⚙ Admin → 🗄 Quarterly archive, a $0.01 problem shows on the
// report and is fixed, the ZIP downloads and its index.html opens offline, the real Q1 run verifies, ✅ Saved, the 30-day window
// passes, the files leave storage, then ↩ Restore job from the downloaded ZIP puts every file back byte-identical.
// Made-up data only; the server runs here in node with in-memory gc_kv / storage. Nothing reaches the network or the live database.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_QARCHIVE.mjs [screenshotDir]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] && !/graycocrm/.test(process.argv[2]) ? process.argv[2] : '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/qarchive';
fs.mkdirSync(SHOTS, { recursive: true });
fs.readdirSync(SHOTS).filter(f => /\.(png|zip)$/.test(f)).forEach(f => fs.unlinkSync(path.join(SHOTS, f)));
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
const Q = require(path.join(ROOT, 'qarchive-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/qarchive.js'));
const crypto = require('crypto');
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function ok(c, m){ if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
const H = b => crypto.createHash('sha256').update(b).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x));

/* ── fake CRM ── */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BYTES = { plans: Buffer.from('%PDF-1.4 fake plans ' + 'x'.repeat(2000)), contract: Buffer.from('%PDF-1.4 fake signed contract'), receipt: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]),
  ph1: Buffer.from('JPEG-before-photo-bytes'), ph1t: Buffer.from('tiny-thumb'), img: PNG, fence: Buffer.from('%PDF-1.4 fence permit') };
const EXT = { receipt: '.jpg', ph1: '.jpg', ph1t: '.jpg', img: '.png' };
const STORE = new Map(), REF = {};
Object.keys(BYTES).forEach(k => { REF[k] = 'sb:crm-files/' + H(BYTES[k]) + (EXT[k] || '.pdf'); STORE.set(REF[k].slice(13), BYTES[k]); });
const has = k => STORE.has(REF[k].slice(13));
const done = at => ({ status: 'Completed', pm: 'Test PM', pmCloseout: { at, by: 'Test PM', how: 'pm' }, completionDate: at });
const data = {
  users: [{ id: 'u1', name: 'Test Admin', email: 'admin.test@grayco-cs.com', role: 'Admin' }],
  customers: [{ id: 'C1', name: 'Pat Example' }],
  projects: [Object.assign({ id: 'J1', name: 'Fake Kitchen', autoPO: 'PO-1', address: '1 Test St', client: 'Pat Example', contractAmount: 1200.3 }, done('2025-11-20')),
    Object.assign({ id: 'J2', name: 'Fake Fence', autoPO: 'PO-2', address: '2 Test St' }, done('2026-12-01')),
    { id: 'J3', name: 'Fake Bath (active)', status: 'In Progress', address: '3 Test St' }],
  invs: [{ id: 'I1', pid: 'J1', number: '1001', status: 'Paid', total: 1200.3, paid: 1200.3, date: '2025-11-01' }, { id: 'I2', pid: 'J2', number: '1002', status: 'Paid', total: 300, paid: 300, date: '2026-11-20' }],
  projectPayments: [{ id: 'P1', pid: 'J1', amount: 1200.3, date: '2025-11-20' }, { id: 'P2', pid: 'J2', amount: 299.99, date: '2026-12-01' }],   /* J2: one cent short */
  schedule: [{ id: 'S1', pid: 'J1', date: '2025-09-01', title: 'Demo' }], logs: [{ id: 'G1', pid: 'J1', date: '2025-09-01', notes: 'Demo done', by: 'Test Super' }],
  gc_job_messages: [{ id: 'M1', pid: 'J1', at: '2025-09-02', text: 'Looks great' }],
  projectDocs: [
    { id: 'D1', pid: 'J1', cat: 'Plans/Drawings', name: 'Plans.pdf', ref: REF.plans, size: BYTES.plans.length, uploaded: '2025-08-01' },
    { id: 'D2', pid: 'J1', cat: 'Contracts', name: 'Contract (signed).pdf', ref: REF.contract, size: BYTES.contract.length, uploaded: '2025-08-02' },
    { id: 'D3', pid: 'J1', cat: 'Receipts', name: 'Lumber receipt.jpg', type: 'image/jpeg', ref: REF.receipt, size: BYTES.receipt.length },
    { id: 'D4', pid: 'J1', cat: 'Specs', name: 'Finish schedule', type: 'link', url: 'https://docs.google.com/document/d/fake' },
    { id: 'D5', pid: 'J1', cat: 'Photos', name: 'site.png', type: 'image/png', ref: REF.img, size: BYTES.img.length, uploaded: '2025-09-03' },
    { id: 'D6', pid: 'J2', cat: 'Permits', name: 'Fence permit.pdf', ref: REF.fence, size: BYTES.fence.length }
  ],
  gc_photos: [{ id: 'PH1', jobId: 'J1', name: 'before.jpg', ref: REF.ph1, thumbRef: REF.ph1t, size: BYTES.ph1.length, at: '2025-09-01T10:00:00Z' }]
};
const ORIG = clone(data);

let NOW = Date.parse('2027-02-28T15:00:00Z');
const KV = new Map(), BELLS = [];
const D = {
  now: () => NOW, data: async () => clone(data),
  kvGet: async k => clone(KV.get(k) || {}), kvCas: async (k, fn) => { const n = fn(clone(KV.get(k) || {})); if (n != null) KV.set(k, n); return n; },
  photosUpdate: async fn => { const m = fn(clone(data.gc_photos)); if (m && m.list) data.gc_photos = m.list; return { ok: true, result: m && m.result }; },
  storage: { get: async (b, p) => STORE.get(p) || null, del: async (b, paths) => { paths.forEach(p => STORE.delete(p)); return paths.length; }, signUpload: async (b, p) => 'https://store.invalid/upload/' + b + '/' + p },
  drive: { status: async () => ({ connected: false }), folder: async () => ({}), session: async () => '', meta: async () => null },
  bell: async (to, o) => { BELLS.push(o.title); return { added: to }; }, origin: () => 'https://crm.grayco-cs.com'
};
const ADMIN = { ok: true, email: 'admin.test@grayco-cs.com', name: 'Test Admin', role: 'Admin' };

/* ── the page ── */
function html(){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial;background:#f8fafc">' +
  '<main id="root"><h2 style="margin:12px 16px">⚙ Admin</h2><div id="box" style="margin:0 16px 40px"></div><div style="margin:0 16px"><button>Files &amp; Docs (5)</button></div></main>' +
  '<script>window.__GC_AUTH__={isAdmin:function(){return true},session:function(){return{access_token:"t"}},email:function(){return "admin.test@grayco-cs.com"}};' +
  'window.__docs=' + JSON.stringify(data.projectDocs) + ';window._crm={projectDocs:window.__docs,users:[]};window._setProjectDocs=function(f){window.__docs=f(window.__docs);window._crm.projectDocs=window.__docs};' +
  'window._gcFileBlob=function(ref){return fetch("/__file/"+ref.slice(13)).then(function(r){return r.ok?r.blob():Promise.reject({kind:"missing"})})};' +
  'window._gcStoreFile=function(f){return fetch("/__store",{method:"POST",body:f}).then(function(r){return r.json()})};' +
  'window._gcAdmAddSection=function(c){window.__sec=c;return true};</script>' +
  '<script src="/jobarchive-core.js"></script><script src="/qarchive-core.js"></script><script src="/filedl.js"></script><script src="/qarchive-ui.js"></script></body></html>'; }
const browser = await chromium.launch();
async function pageAt(width, height){
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, acceptDownloads: true });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'store.invalid') { const p = u.pathname.replace(/^\/upload\/crm-files\//, ''); STORE.set(p, r.request().postDataBuffer() || Buffer.alloc(0)); return r.fulfill({ status: 200, body: '{}' }); }
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html(), contentType: 'text/html' });
    if (u.pathname === '/.netlify/functions/qarchive') { const out = await LIB.act(D, ADMIN, JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: out.code || 200, body: JSON.stringify(out), contentType: 'application/json' }); }
    if (u.pathname.startsWith('/__file/')) { const b = STORE.get(u.pathname.slice(8)); return b ? r.fulfill({ body: b, contentType: 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); }
    if (u.pathname === '/__store') { const b = r.request().postDataBuffer() || Buffer.alloc(0), p = H(b) + '.jpg'; STORE.set(p, b); return r.fulfill({ body: JSON.stringify({ ref: 'sb:crm-files/' + p, size: b.length }), contentType: 'application/json' }); }
    const f = path.join(ROOT, u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f, contentType: 'text/javascript' });
    return r.fulfill({ status: 404, body: '' });
  });
  await pg.goto('http://localhost/');
  await pg.waitForFunction(() => !!window.__sec);
  return { ctx, pg, errs };
}
async function openSection(pg){ await pg.evaluate(() => window.__sec.render(document.getElementById('box'))); }
async function waitDone(pg, kind){ await pg.waitForFunction(k => { const s = window._gcQArchive.state().builds[k]; return s && /done|failed/.test(s.phase); }, kind, { timeout: 30000 }); }
function zipRead(buf){ const end = Q.readEnd(buf.subarray(Math.max(0, buf.length - 65557))), cen = Q.readCentral(buf.subarray(end.cdOff, end.cdOff + end.cdSize)); return cen.map(e => { const st = e.off + Q.dataStart(buf.subarray(e.off, e.off + 30)); return { path: e.path, bytes: buf.subarray(st, st + e.size), crc: e.crc }; }); }

/* ── 1 · Feb 28 practice: the sweep marks it due, the Admin page builds it; the $0.01 problem shows ── */
await LIB.tick(D);
ok(KV.get(LIB.KEY).pending && KV.get(LIB.KEY).pending.kind === 'practice', 'Feb 28 sweep: practice run due');
ok(BELLS.some(t => /Practice archive 2027-Q1/.test(t) && /1 to fix/.test(t)), 'bell: the data check already sees the $0.01 problem: ' + BELLS.join(' | '));
const A = await pageAt(1440, 1000);
await openSection(A.pg);
await waitDone(A.pg, 'docs'); await waitDone(A.pg, 'photos');
let st = await A.pg.evaluate(() => window._gcQArchive.state());
ok(st.builds.docs.practice && !st.builds.docs.ok && st.builds.docs.problems >= 1, 'practice built automatically; verification found the problem: ' + JSON.stringify(st.builds.docs));
const probTxt = await A.pg.textContent('[data-gcqa-problems]');
ok(/Fake Fence/.test(probTxt) && /off by \$0\.01/.test(probTxt), 'report lists the mismatch with the job: ' + probTxt.slice(0, 200));
ok(await A.pg.$('[data-gcqa-confirm]') === null, 'practice: no remove button at all');
await A.pg.waitForTimeout(300);
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_report_mismatch.png'), fullPage: true });
/* the office fixes the payment during Q1; 🧪 Practice archive again */
data.projectPayments[1].amount = 300;
await A.pg.waitForFunction(() => { const b = document.querySelector('[data-gcqa-practice]'); return b && !b.disabled; }, null, { timeout: 15000 });
await A.pg.click('[data-gcqa-practice]');
await A.pg.waitForFunction(() => { const s = window._gcQArchive.state().builds; return s.docs && s.docs.ok && s.photos && /done/.test(s.photos.phase); }, null, { timeout: 30000 });
const sum = await A.pg.textContent('[data-gcqa-card="docs"] [data-gcqa-summary]');
ok(/✅ 2 jobs · 4 files · totals match/.test(sum), 'fixed → "' + sum + '"');
ok(/Would free/.test(await A.pg.textContent('[data-gcqa-card="docs"] [data-gcqa-free]')) && /Google Drive link/.test(await A.pg.textContent('[data-gcqa-card="docs"] [data-gcqa-free]')), 'storage report + Drive links listed');
const [dl0] = await Promise.all([A.pg.waitForEvent('download'), A.pg.click('[data-gcqa-dl="docs:0"]')]);
ok(dl0.suggestedFilename() === 'GrayCo-Archive-2027-Q1.zip', 'download name: ' + dl0.suggestedFilename());
const z0 = path.join(SHOTS, 'practice.zip'); await dl0.saveAs(z0);
const ents0 = zipRead(fs.readFileSync(z0)), names0 = ents0.map(e => e.path);
ok(names0.includes('index.html') && names0.includes('manifest.json') && names0.includes('Fake Kitchen – PO-1/Plans/Plans.pdf') && names0.includes('Fake Kitchen – PO-1/Receipts/Lumber receipt.jpg') && names0.includes('Accounting/job-totals.csv'), 'downloaded ZIP: index.html, manifest, job folders, CSVs');
ok(!names0.some(n => /site\.png|before\.jpg/.test(n)), 'photos are not in the document ZIP');
ok(ents0.every(e => Q.crc32(e.bytes) === e.crc), 'every ZIP entry CRC is right (opens in any unzip tool)');
const man0 = JSON.parse(ents0.find(e => e.path === 'manifest.json').bytes.toString());
ok(man0.practice === true && man0.files.every(f => { const e = ents0.find(x => x.path === f.path); return e && H(e.bytes) === f.sha256; }), 'manifest SHA-256 matches every file in the downloaded ZIP');
ok(man0.counts.jobs === 2 && man0.counts.invoices === 2 && man0.counts.payments === 2, 'record counts per type: ' + JSON.stringify(man0.counts));
/* index.html opens offline */
const VIEW = path.join(SHOTS, 'zipview'); fs.rmSync(VIEW, { recursive: true, force: true });
ents0.forEach(e => { const f = path.join(VIEW, e.path); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.bytes); });
const vctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }), vp = await vctx.newPage();
await vp.goto('file://' + path.join(VIEW, 'index.html'));
ok(/GrayCo archive — 2027-Q1 \(practice\)/.test(await vp.textContent('h1')) && (await vp.$$('a[href$="job.html"]')).length === 2, 'index.html opens offline and lists the jobs');
await vp.click('a[href*="Fake%20Kitchen"]');
ok(/\$1,200\.30/.test(await vp.textContent('body')) && (await vp.$('a[href="Plans/Plans.pdf"]')) !== null, 'job.html: money and links to each file');
await vctx.close(); fs.rmSync(VIEW, { recursive: true, force: true });
ok(JSON.stringify(data.projectDocs) === JSON.stringify(ORIG.projectDocs) && has('plans') && has('ph1'), 'practice removed nothing');

/* ── 2 · Mar 31: the real run → verify → ✅ Saved ── */
NOW = Date.parse('2027-03-31T15:00:00Z'); await LIB.tick(D);
ok(KV.get(LIB.KEY).pending && KV.get(LIB.KEY).pending.kind === 'real', 'Mar 31: the real Q1 run is ready');
await A.ctx.close();
const B = await pageAt(1440, 1000);
await openSection(B.pg);
await B.pg.waitForFunction(() => { const s = window._gcQArchive.state().builds; return s.docs && !s.docs.practice && /done|failed/.test(s.docs.phase) && s.photos && !s.photos.practice && /done|failed/.test(s.photos.phase); }, null, { timeout: 30000 });
st = await B.pg.evaluate(() => window._gcQArchive.state());
ok(st.builds.docs.ok && st.builds.photos.ok, 'real Q1 docs + photos verified 100%: ' + JSON.stringify(st.builds));
ok(/Google Drive is not connected/.test(await B.pg.textContent('[data-gcqa-card="docs"] [data-gcqa-drive]')), 'card says Drive is not connected (no Drive copy)');
ok(await B.pg.$eval('[data-gcqa-confirm="docs"]', b => b.disabled), '✅ Saved waits until every part is downloaded');
await B.pg.screenshot({ path: path.join(SHOTS, 'desktop_archive_card.png'), fullPage: true });
const [dl1] = await Promise.all([B.pg.waitForEvent('download'), B.pg.click('[data-gcqa-dl="docs:0"]')]);
const zDocs = path.join(SHOTS, 'GrayCo-Archive-2027-Q1.zip'); await dl1.saveAs(zDocs);
const [dl2] = await Promise.all([B.pg.waitForEvent('download'), B.pg.click('[data-gcqa-dl="photos:0"]')]);
const zPh = path.join(SHOTS, 'GrayCo-Photos-2027-Q1.zip'); await dl2.saveAs(zPh);
ok(dl2.suggestedFilename() === 'GrayCo-Photos-2027-Q1.zip' && zipRead(fs.readFileSync(zPh)).some(e => e.path === 'Fake Kitchen — 1 Test St/2025-09-01 before.jpg') && zipRead(fs.readFileSync(zPh)).some(e => e.path === 'Fake Kitchen — 1 Test St/index.html'), 'photo ZIP by job with dated names and a contact sheet');
await B.pg.waitForFunction(() => !document.querySelector('[data-gcqa-confirm="docs"]').disabled);
await B.pg.click('[data-gcqa-confirm="docs"]');
await B.pg.waitForSelector('[data-gcqa-sched="docs"]', { timeout: 15000 });
await B.pg.waitForFunction(() => !document.querySelector('[data-gcqa-confirm="photos"]') || !document.querySelector('[data-gcqa-confirm="photos"]').disabled, null, { timeout: 15000 });
await B.pg.click('[data-gcqa-confirm="photos"]');
await B.pg.waitForSelector('[data-gcqa-sched="photos"]', { timeout: 15000 });
const docsNow = await B.pg.evaluate(() => window.__docs);
const stubD1 = docsNow.find(d => d.id === 'D1').qArchive;
ok(stubD1 && stubD1.zip === 'GrayCo-Archive-2027-Q1.zip' && stubD1.path === 'Fake Kitchen – PO-1/Plans/Plans.pdf' && stubD1.sha256 === H(BYTES.plans) && stubD1.removeOn === '2027-04-30', 'stubs on the records: zip, path, SHA-256, removal date');
ok(docsNow.find(d => d.id === 'D5').qArchive && /^sb:crm-files\//.test(docsNow.find(d => d.id === 'D5').thumbRef) && docsNow.find(d => d.id === 'D5').thumbRef !== REF.img, 'a photo in the documents gets a small thumbnail of its own');
const thumbBytes = STORE.get(docsNow.find(d => d.id === 'D5').thumbRef.slice(13));
ok(thumbBytes && thumbBytes.length < 30720, 'the thumbnail is under 30 KB: ' + (thumbBytes && thumbBytes.length));
ok(data.gc_photos[0].qArchive && data.gc_photos[0].thumbRef === REF.ph1t, 'the GrayCo photo keeps its existing small copy');
ok(/scheduled for removal on/.test(await B.pg.textContent('[data-gcqa-sched="docs"]')) && await B.pg.$('[data-gcqa-cancel="2027-Q1:docs"]') !== null, 'card: scheduled for removal + ↩ Cancel');
await B.pg.screenshot({ path: path.join(SHOTS, 'desktop_scheduled.png'), fullPage: true });
data.projectDocs = clone(docsNow);   /* the CRM saved the page's list */
NOW = Date.parse('2027-04-10T15:00:00Z'); await LIB.tick(D);
ok(has('plans') && has('ph1'), 'inside the window: nothing deleted');
/* phone */
const P = await pageAt(390, 844);
await openSection(P.pg);
await P.pg.waitForSelector('[data-gcqa-sched="docs"]', { timeout: 15000 });
ok(await P.pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'phone: no sideways scroll');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_archive_card.png'), fullPage: true });

/* ── 3 · the window passes → the files leave storage; data stays ── */
NOW = Date.parse('2027-04-30T15:00:00Z'); await LIB.tick(D);
ok(!has('plans') && !has('contract') && !has('receipt') && !has('fence') && !has('ph1') && !has('img'), 'after 30 days: the archived files are deleted from storage');
ok(has('ph1t') && STORE.has(docsNow.find(d => d.id === 'D5').thumbRef.slice(13)), 'thumbnails stay');
const keep = o => { const c = clone(o); c.projectDocs.forEach(d => { delete d.qArchive; delete d.thumbRef; }); c.gc_photos.forEach(p => delete p.qArchive); c.projectPayments[1].amount = 0; return c; };
ok(JSON.stringify(keep(data)) === JSON.stringify(keep(ORIG)), 'every record is still in the CRM (only the stub added)');

/* ── 4 · ↩ Restore job from the downloaded ZIP; identical bytes ── */
await B.pg.evaluate(() => window._gcQArchive.restore('J1', 'Fake Kitchen'));
await B.pg.waitForSelector('[data-gcqa-zipin]', { state: 'attached', timeout: 10000 });
await B.pg.screenshot({ path: path.join(SHOTS, 'desktop_restore.png') });
/* a wrong file for one record is refused */
await B.pg.setInputFiles('[data-gcqa-onein="0"]', { name: 'Plans.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 some other plans') });
await B.pg.waitForFunction(() => /⛔|✅/.test(document.querySelector('[data-gcqa-msg]:last-of-type').textContent), null, { timeout: 10000 });
ok(/⛔ Not the archived file/.test(await B.pg.evaluate(() => [].slice.call(document.querySelectorAll('[data-gcqa-msg]')).pop().textContent)), 'a wrong file is refused (SHA-256)');
await B.pg.setInputFiles('[data-gcqa-zipin]', zDocs);
await B.pg.waitForFunction(() => window._gcQArchive.lastRestore, null, { timeout: 20000 });
const lr = await B.pg.evaluate(() => window._gcQArchive.lastRestore);
ok(lr.back === 3 && !lr.bad.length, '↩ Restore job: 3 document files back from the ZIP: ' + JSON.stringify(lr));
ok(['plans', 'contract', 'receipt'].every(k => has(k) && H(STORE.get(REF[k].slice(13))) === H(BYTES[k])), 'restored files are byte-identical');
const after = await B.pg.evaluate(() => window.__docs.filter(d => d.pid === 'J1'));
ok(['D1', 'D2', 'D3'].every(id => { const a = clone(after.find(d => d.id === id)), o = ORIG.projectDocs.find(d => d.id === id); return !a.qArchive && JSON.stringify(a) === JSON.stringify(o); }), 'restored records are identical to before the archive');
await B.pg.evaluate(() => { const m = document.getElementById('gcqa-modal'); if (m) m.remove(); window._gcQArchive.lastRestore = null; });
await B.pg.evaluate(() => window._gcQArchive.restore('J1', 'Fake Kitchen'));
await B.pg.waitForSelector('[data-gcqa-zipin]', { state: 'attached', timeout: 10000 });
await B.pg.setInputFiles('[data-gcqa-zipin]', zPh);
await B.pg.waitForFunction(() => window._gcQArchive.lastRestore, null, { timeout: 20000 });
ok(has('ph1') && has('img') && !data.gc_photos[0].qArchive, 'photos restored from the photo ZIP by hash');
/* Find in archives */
await B.pg.evaluate(() => { const m = document.getElementById('gcqa-modal'); if (m) m.remove(); });
await B.pg.fill('[data-gcqa-q]', 'test st');
await B.pg.click('[data-gcqa-find]');
await B.pg.waitForSelector('[data-gcqa-hits]', { timeout: 10000 });
ok(/Fake Kitchen/.test(await B.pg.textContent('[data-gcqa-hits]')) && /Fake Fence/.test(await B.pg.textContent('[data-gcqa-hits]')), 'Find in archives by address');
ok(!A.errs.length && !B.errs.length && !P.errs.length, 'no page errors: ' + A.errs.concat(B.errs, P.errs).join(' | '));
await browser.close();
fs.readdirSync(SHOTS).filter(f => /\.zip$/.test(f)).forEach(f => fs.unlinkSync(path.join(SHOTS, f)));

console.log((fail ? 'FAIL' : 'PASS') + ' test_QARCHIVE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
