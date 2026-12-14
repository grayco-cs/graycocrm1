// tools/tests/test_JOBARCHIVE.mjs — patch JOBARCHIVE: the quarterly archive of finished jobs' files into the company Google Drive.
// Local fixtures only (fake jobs, in-memory gc_kv / storage / Drive / mail); nothing reaches the network or the live database.
//   node tools/tests/test_JOBARCHIVE.mjs [screenshotDir]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || '/tmp/claude-0/s/056645135592/scratchpad/jobarchive';
fs.mkdirSync(SHOTS, { recursive: true });
fs.readdirSync(SHOTS).filter(f => /\.png$/.test(f)).forEach(f => fs.unlinkSync(path.join(SHOTS, f)));
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
const CORE = require(path.join(ROOT, 'jobarchive-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/jobarchive.js'));
const DRV = require(path.join(ROOT, 'netlify/functions/_lib/jobarchive-drive.js'));
const crypto = require('crypto');

let pass = 0, fail = 0;
function ok(c, m){ if (c) { pass++; } else { fail++; console.log('  ✗ ' + m); } }
function eq(a, b, m){ ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }

/* ── 1 · quarter rounding ── */
eq(CORE.schedule('2026-06-10').runOn, '2026-10-05', 'Jun 10 → +3 mo Sep 10 → Sep 30 → Oct 5');
eq(CORE.schedule('2026-03-31').runOn, '2026-07-05', 'Mar 31 → Jun 30 exactly (already a quarter end) → Jul 5');
eq(CORE.schedule('2026-04-01').runOn, '2026-10-05', 'Apr 1 → Jul 1 → Sep 30 → Oct 5');
eq(CORE.schedule('2026-11-30').threeMonths, '2027-02-28', 'Nov 30 + 3 months clamps to Feb 28');
eq(CORE.schedule('2026-11-30').runOn, '2027-04-05', 'Nov 30 → Mar 31 → Apr 5');
for (const f of ['2026-01-01', '2026-02-14', '2026-06-30', '2026-09-30', '2026-10-01', '2026-12-31']) {
  const sc = CORE.schedule(f), d = CORE.daysBetween(f, sc.runOn);
  ok(sc.runOn > sc.threeMonths && d >= 89 + 5 && d <= 184 + 5, f + ': between ~3 and ~6 months (+5 days): ' + d + ' days');
}
eq(CORE.currentRun('2026-12-14').quarter, '2026-Q3', 'run due on Dec 14 = the Q3 run');
eq(CORE.currentRun('2027-01-04').due, false, 'Jan 4: Q4 run not yet due');
eq(CORE.currentRun('2027-01-05').quarter, '2026-Q4', 'Jan 5: the Q4 run');

/* ── 2 · fake CRM ── */
const users = [{ id: 'u1', name: 'Test Admin', email: 'admin.test@grayco-cs.com', role: 'Admin' }, { id: 'u2', name: 'Test PM', email: 'pm.test@grayco-cs.com', role: 'Project Manager' }];
const H = t => crypto.createHash('sha256').update(t).digest('hex');
const BYTES = { a: Buffer.from('%PDF-1.4 plan set A ' + 'x'.repeat(400)), b: Buffer.from('contract B (signed, in the portal)'), c: Buffer.from('photo C bytes'), d: Buffer.from('deck permit'), s: Buffer.from('shared spec') };
const REF = {}; Object.keys(BYTES).forEach(k => { REF[k] = 'sb:crm-files/' + H(BYTES[k]) + (k === 'c' ? '.jpg' : '.pdf'); });
const STORE = new Map(); Object.keys(BYTES).forEach(k => STORE.set('crm-files/' + REF[k].split('/')[1], BYTES[k]));
const has = k => STORE.has('crm-files/' + REF[k].split('/')[1]);
const data = {
  users,
  projects: [
    { id: 'J1', name: 'Fake Kitchen', autoPO: 'PO-1', status: 'Completed', pm: 'Test PM', pmCloseout: { at: '2026-05-20', by: 'Test PM', how: 'pm' } },
    { id: 'J2', name: 'Fake Roof (punch open)', autoPO: 'PO-2', status: 'Completed', pm: 'Test PM', pmCloseout: { at: '2026-04-02', how: 'pm' } },
    { id: 'J3', name: 'Fake Bath (no closeout)', autoPO: 'PO-3', status: 'Completed', pm: 'Test PM' },
    { id: 'J4', name: 'Fake Deck (waived)', autoPO: 'PO-4', status: 'Closed', pm: 'Former PM', pmCloseout: { at: '2026-03-15', by: 'Test Admin', how: 'waived', reason: 'PM left' } },
    { id: 'J5', name: 'Fake Porch (recent)', autoPO: 'PO-5', status: 'Completed', pm: 'Test PM', pmCloseout: { at: '2026-10-01', how: 'pm' } },
    { id: 'J6', name: 'Other job using the shared spec', status: 'In Progress' }
  ],
  projectPayments: [{ id: 'P1', pid: 'J1', date: '2026-06-10', amount: 1 }],
  invs: [{ id: 'I1', pid: 'J1', number: '1001', status: 'Paid', total: 10, paid: 10, balance: 0, lines: [{ desc: 'Work', amt: 10 }] }],
  punch: [{ id: 'PU1', pid: 'J2', status: 'open' }],
  projectDocs: [
    { id: 'D1', pid: 'J1', cat: 'Plans/Drawings', name: 'Plans.pdf', ref: REF.a, size: BYTES.a.length, by: 'Test PM', uploaded: '2026-01-05' },
    { id: 'D2', pid: 'J1', cat: 'Contracts', name: 'Contract.pdf', ref: REF.b, size: BYTES.b.length, by: 'Test Admin', uploaded: '2026-01-06', inPortal: true },
    { id: 'D3', pid: 'J1', cat: 'Specs', name: 'Spec.pdf', ref: REF.s, size: BYTES.s.length },
    { id: 'D9', pid: 'J1', cat: 'Receipts', name: 'Old receipt.txt', data: 'data:text/plain;base64,' + Buffer.from('inline receipt').toString('base64') },
    { id: 'D4', pid: 'J4', cat: 'Permits', name: 'Permit.pdf', ref: REF.d, size: BYTES.d.length },
    { id: 'D6', pid: 'J6', cat: 'Specs', name: 'Spec.pdf', ref: REF.s }
  ],
  gc_photos: [{ id: 'PH1', pid: 'J1', name: 'Before.jpg', ref: REF.c, type: 'image/jpeg', shared: false }]
};
const today = '2026-12-14';
const ev = id => CORE.evaluate(data.projects.find(p => p.id === id), data, today);
eq(ev('J1').finished, '2026-06-10', 'finished = later of PM closeout (May 20) and last payment (Jun 10)');
ok(ev('J1').eligible && !ev('J1').blockers.length, 'J1 eligible');
ok(!ev('J2').eligible && ev('J2').blockers.some(b => /punch/.test(b)), 'J2 skipped: open punch item');
ok(!ev('J3').eligible && ev('J3').blockers.some(b => /closed out/.test(b)) && !ev('J3').sched, 'J3 not closed out by the PM → never eligible');
ok(ev('J4').eligible && CORE.closeoutOf(data.projects[3]).how === 'waived', 'J4 Admin waiver counts as closeout');
ok(!ev('J5').eligible && !ev('J5').nowOk, 'J5 finished Oct 1: not eligible, not even "now"');
const blk = CORE.blockers(data.projects[0], Object.assign({}, data, { invoices: [{ pid: 'J1', status: 'pending' }], changeOrders: [{ pid: 'J1', status: 'sent' }], schedule: [{ pid: 'J1', date: '2027-01-10' }], gc_warranty_tickets: [{ pid: 'J1', status: 'open' }], gc_approval_queue: [{ projectId: 'J1', status: 'waiting' }], rfis: [{ pid: 'J1', status: 'open' }], gc_sign_requests: [{ projectId: 'J1', status: 'sent' }], gc_submittals_index: { rows: { 'J1|s1': { pid: 'J1', status: 'submitted' } } } }), today);
eq(blk.length, 8, 'every open-item kind blocks: ' + blk.join(' | '));
/* the Drive sign-in pieces */
eq(DRV._t.unseal(DRV._t.seal('refresh-xyz')), 'refresh-xyz', 'the Drive sign-in is sealed (AES-GCM) and opens again server-side');
ok(!DRV._t.seal('refresh-xyz').includes('refresh-xyz'), 'the sealed value does not show the token');
const st0 = DRV._t.stateMake({ email: 'owner.test@grayco-cs.com', name: 'Owner' }); ok(DRV._t.stateRead(st0) && !DRV._t.stateRead(st0.slice(0, -2) + 'xx'), 'sign-in state is signed (a changed one is refused)');
eq(DRV.SCOPE.split(' ')[0], 'https://www.googleapis.com/auth/drive.file', 'scope is drive.file');

/* ── 3 · the server flow with a fake Drive ── */
let NOW = Date.parse('2026-12-14T15:00:00Z'), CONNECTED = false, CORRUPT = '';
const KV = new Map(), MAIL = [], KICKS = [], DRIVE = { folders: {}, files: {} };
const md5 = b => crypto.createHash('md5').update(b).digest('hex');
const D = {
  now: () => NOW,
  data: async () => JSON.parse(JSON.stringify(data)),
  kvGet: async k => JSON.parse(JSON.stringify(KV.get(k) || {})),
  kvCas: async (k, fn) => { const n = fn(JSON.parse(JSON.stringify(KV.get(k) || {}))); if (n != null) KV.set(k, n); return n; },
  photosMark: async (ids, mark) => { data.gc_photos.forEach(p => { if (ids.includes(p.id)) p.fileArchive = mark; }); return { ok: true }; },
  published: (d, f) => f.kind === 'photo' ? data.gc_photos.find(x => x.id === f.id).shared === true : !!(data.projectDocs.find(x => x.id === f.id) || {}).inPortal,
  storage: {
    get: async (b, p) => STORE.get(b + '/' + p) || null,
    put: async (b, p, buf) => { STORE.set(b + '/' + p, Buffer.from(buf)); return true; },
    del: async (b, paths) => { let n = 0; paths.forEach(p => { if (STORE.delete(b + '/' + p)) n++; }); return n; },
    sign: async (b, p) => 'https://example.invalid/signed/' + p
  },
  drive: {
    status: async () => ({ connected: CONNECTED, account: CONNECTED ? 'archive.test@grayco-cs.com' : '' }),
    folder: async (y, n, pid) => { const p = 'GrayCo Job Archives/' + y + '/' + n; DRIVE.folders[p] = DRIVE.folders[p] || 'F' + Object.keys(DRIVE.folders).length; return { id: DRIVE.folders[p], url: 'https://drive.example.invalid/' + DRIVE.folders[p], path: p }; },
    upload: async (fid, name, buf) => { const id = 'X' + Object.keys(DRIVE.files).length; DRIVE.files[id] = { name, folder: fid, buf: Buffer.from(buf) }; return { id }; },
    meta: async id => { const f = DRIVE.files[id]; const b = CORRUPT && f.name.endsWith('.zip') ? Buffer.concat([f.buf, Buffer.from('!')]) : f.buf; return { id, size: String(b.length), md5Checksum: md5(b), webViewLink: 'https://drive.example.invalid/f/' + id }; },
    download: async id => DRIVE.files[id].buf
  },
  mail: async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; },
  todo: async () => true,
  invoicePdf: doc => require(path.join(ROOT, 'netlify/functions/_lib/invoice-pdf.js')).build(doc),
  kick: async (op, pids) => { KICKS.push({ op, pids }); return true; }
};
const ADMIN = { ok: true, email: 'admin.test@grayco-cs.com', name: 'Test Admin', role: 'Admin' };
const OFFICE = { ok: true, email: 'office.test@grayco-cs.com', name: 'Test Office', role: 'Office' };
const t0 = await LIB.tick(D);
ok(/not connected/.test(t0.drive || '') && !KV.get(LIB.KEY)?.batches?.['2026-Q3'], 'Drive not connected → nothing archived, no batch');
const l0 = await LIB.act(D, OFFICE, { action: 'list' }); eq(l0.drive.connected, false, 'Archive page knows Drive is not connected');
eq((await LIB.act(D, ADMIN, { action: 'now', pid: 'J1' })).ok, false, '"Archive this job now" refused without Drive');
CONNECTED = true;
const t1 = await LIB.tick(D);
eq(t1.batch, { waiting: 2, skipped: 1 }, 'quarterly batch: J1 + J4 waiting, J2 skipped');
let L = KV.get(LIB.KEY);
ok(/punch/.test(L.jobs.J2.why.join()) && !L.jobs.J3 && !L.jobs.J5, 'J2 skipped with reason; J3 / J5 not in the batch');
ok(MAIL.some(m => /waiting for approval/.test(m.subject)) && !MAIL.some(m => m.to.includes('pm.test@grayco-cs.com')), 'Admins told; no PM e-mail');
eq((await LIB.tick(D)).batch, null, 'the batch is made once per quarter');
eq((await LIB.act(D, OFFICE, { action: 'approve', batch: '2026-Q3' })).code, 403, 'office cannot approve (Admin only)');
ok(has('a') && !Object.values(DRIVE.files).length, 'nothing filed or removed without Admin approval');
const ap = await LIB.act(D, ADMIN, { action: 'approve', batch: '2026-Q3' });
eq(ap.approved.sort(), ['J1', 'J4'], 'Admin approved the batch'); eq(KICKS.pop(), { op: 'build', pids: ap.approved }, 'filing started in the background');
/* J4: the Drive copy does not check out → nothing removed */
CORRUPT = 'J4';
const b4 = await LIB.build(D, ['J4'], ADMIN);
L = KV.get(LIB.KEY);
ok(!b4[0].ok && L.jobs.J4.state === 'failed' && /checksum/.test(L.jobs.J4.error) && has('d'), 'J4 Drive copy mismatch → not archived, file still in CRM storage');
CORRUPT = '';
const b1 = await LIB.build(D, ['J1'], ADMIN);
ok(b1[0].ok, 'J1 filed: ' + JSON.stringify(b1));
L = KV.get(LIB.KEY);
const F1 = KV.get(LIB.FKEY('J1'));
eq(F1.folder.path, 'GrayCo Job Archives/2026/Fake Kitchen – PO-1', 'Drive folder GrayCo Job Archives/<year>/<Job name – PO#>');
const inFolder = Object.values(DRIVE.files).filter(f => f.folder === F1.folder.id).map(f => f.name);
ok(inFolder.some(n => /\.zip$/.test(n)) && inFolder.includes('manifest.csv'), 'ZIP + manifest.csv in the job folder: ' + inFolder.join(', '));
const zbuf = Object.values(DRIVE.files).find(f => f.folder === F1.folder.id && /\.zip$/.test(f.name)).buf, ents = LIB._t.zipList(zbuf), names = ents.map(e => e.path).sort();
ok(names.includes('Plans/Plans.pdf') && names.includes('Contracts/Contract.pdf') && names.includes('Photos/Before.jpg') && names.includes('Receipts/Old receipt.txt') && names.some(n => /^Invoices\/Invoice 1001/.test(n)) && names.includes('manifest.csv'), 'ZIP organized by folder (+ invoice PDF): ' + names.join(', '));
const man = CORE.parseManifest(LIB._t.zipRead(zbuf, ents.find(e => e.path === 'manifest.csv')).toString('utf8'));
ok(man.length === names.length - 1 && man.every(r => r.name && r.folder && r.sha256), 'manifest.csv lists every file');
eq(L.jobs.J1.state, 'archived', 'J1 archived after the Drive copy checked out (id + size + MD5)');
ok(!has('a') && !has('c'), 'J1 files removed from CRM storage');
ok(has('b'), 'the contract published in the customer portal stays in CRM storage');
ok(has('s'), 'a file another job uses stays');
eq(data.projectDocs.filter(d => d.pid === 'J1').length, 4, 'every J1 file RECORD stays');
eq(L.jobs.J1.note, 'Archived 2026-12-14 — Google Drive', 'note');
ok(data.gc_photos[0].fileArchive && /drive\.example/.test(data.gc_photos[0].fileArchive.link), 'photo record marked with the Drive folder link');
const lst = await LIB.act(D, OFFICE, { action: 'list' });
const mk = lst.marks.J1 || {};
ok(mk.link === F1.folder.url && mk.ids.some(x => x.id === 'D2' && x.kept) && mk.ids.some(x => x.id === 'D1' && !x.kept), 'marks: Drive link; portal paper flagged kept');
ok(lst.archived.some(x => x.pid === 'J1') && lst.skipped.some(x => x.pid === 'J2') && lst.working.some(x => x.pid === 'J4'), 'Archive page buckets: archived / skipped / working (failed)');
eq((await LIB.act(D, ADMIN, { action: 'now', pid: 'J5' })).ok, false, '"Archive this job now" refused before 3 months');
const jb = await LIB.act(D, { ok: true, email: 'x@grayco-cs.com', name: 'Crew', role: 'Laborer' }, { action: 'job', pid: 'J1' });
eq(jb.entry.folderUrl, '', 'the Drive link is staff only');
/* restore: list, pull from Drive, match */
const rl = await LIB.act(D, OFFICE, { action: 'restore-list', pid: 'J1' });
ok(!rl.files.some(f => f.id === 'D2') && rl.parts.length === 1, 'restore list: archived files (not the kept portal paper) + the Drive ZIP');
const pull = await LIB.act(D, OFFICE, { action: 'restore-pull', pid: 'J1', part: 1 });
ok(pull.ok && /signed\/tmp\//.test(pull.url) && KV.get(LIB.KEY).tmp.length === 1, 'pull from Drive → a 10-minute private copy');
const mr = CORE.matchRestore(man, names, rl.files);
eq(mr.missing.length, 0, 'restore: every archived record matched through manifest.csv');
NOW += 2 * 864e5; await LIB.tick(D);
eq(KV.get(LIB.KEY).tmp.length, 0, 'the temporary restore copy is deleted the next day');
const rs = await LIB.act(D, OFFICE, { action: 'restored', pid: 'J1', ids: rl.files.map(f => f.id) });
eq([rs.left, KV.get(LIB.KEY).jobs.J1.state], [0, 'restored'], 'restored → job state restored');

/* ── 4 · the page (Playwright) ── */
const { chromium } = require('playwright');
const listResp = Object.assign({}, lst, { owner: true });
listResp.waiting = [{ pid: 'J7', name: 'Fake Garage', po: 'PO-7', pm: 'Test PM', finished: '2026-06-02', entry: { state: 'waiting', batch: '2026-Q3', files: 42, bytes: 31457280 } }, { pid: 'J8', name: 'Fake Fence', po: 'PO-8', pm: 'Test PM', finished: '2026-05-11', entry: { state: 'waiting', batch: '2026-Q3', files: 9, bytes: 2097152 } }];
listResp.upcoming = [{ pid: 'J5', name: 'Fake Porch (recent)', po: 'PO-5', pm: 'Test PM', finished: '2026-10-01', runOn: '2027-04-05', threeMonths: '2027-01-01', blockers: [], nowOk: false }, { pid: 'J9', name: 'Fake Siding', po: 'PO-9', pm: 'Test PM', finished: '2026-08-20', runOn: '2027-01-05', threeMonths: '2026-11-20', blockers: [], nowOk: true }];
const offResp = Object.assign({}, listResp, { drive: { connected: false } });
const jobEntry = Object.assign({}, KV.get(LIB.KEY).jobs.J1, { state: 'archived' });
function html(list){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial;background:#fff">' +
  '<main id="root"><h2 style="margin:12px 16px">Fake Kitchen</h2><div style="margin:0 16px"><button>Files &amp; Docs (5)</button></div><div style="margin:8px 16px"><div><b data-gc-fdl-open="D1">Plans.pdf</b> <button title="Download">📥</button></div><div><b data-gc-fdl-open="D2">Contract.pdf</b> <button title="Download">📥</button></div></div></main>' +
  '<script>window.__GC_AUTH__={isAdmin:function(){return true},session:function(){return{access_token:"t"}}};window._gcOpenProject={id:"J1",name:"Fake Kitchen"};' +
  'window.__docs=' + JSON.stringify(data.projectDocs.filter(d => d.pid === 'J1')) + ';window._crm={projectDocs:window.__docs,users:[]};' +
  'window._setProjectDocs=function(f){window.__docs=f(window.__docs);window._crm.projectDocs=window.__docs};window.__stored=[];window._gcStoreFile=function(f){return f.arrayBuffer().then(function(ab){return crypto.subtle.digest("SHA-256",ab)}).then(function(h){var x=Array.from(new Uint8Array(h)).map(function(b){return("0"+b.toString(16)).slice(-2)}).join("");window.__stored.push(x);return{ref:"sb:crm-files/"+x+"."+f.name.split(".").pop().toLowerCase(),size:f.size}})};' +
  'window.__calls=[];var LIST=' + JSON.stringify(list) + ',RL=' + JSON.stringify(rl) + ',JOB=' + JSON.stringify(jobEntry) + ';window.fetch=function(u,o){if(/signed\\/tmp/.test(u))return Promise.resolve({blob:function(){return Promise.resolve(window.__zipBlob)}});var b=JSON.parse(o&&o.body||"{}");window.__calls.push(b.action||b.op);var r={ok:true};' +
  'if(b.action==="list")r=LIST;else if(b.op==="status")r={ok:true,owner:true,connected:LIST.drive.connected};else if(b.action==="job")r={ok:true,admin:true,entry:JOB};else if(b.action==="restore-list")r=RL;else if(b.action==="restore-pull")r={ok:true,url:"https://x/signed/tmp/a.zip",name:"Fake Kitchen.zip"};else if(b.action==="restored")r={ok:true,left:0};return Promise.resolve({json:function(){return Promise.resolve(r)}})};</script>' +
  '<script src="/jobarchive-core.js"></script><script src="/filedl.js"></script><script src="/jobarchive-ui.js"></script></body></html>'; }
const browser = await chromium.launch();
async function pageAt(width, height, list){
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'cdnjs.cloudflare.com' && /jszip/.test(u.pathname)) return r.fulfill({ path: '/opt/node-tools/node_modules/jszip/dist/jszip.min.js', contentType: 'text/javascript' });
    if (u.hostname === 'localhost') { if (u.pathname === '/') return r.fulfill({ body: html(list), contentType: 'text/html' }); const f = path.join(ROOT, u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f, contentType: 'text/javascript' }); } return r.abort(); });
  await pg.goto('http://localhost/');
  return { ctx, pg, errs };
}
const A = await pageAt(1440, 900, listResp);
/* the Archive page applies the marks (records stay; portal paper kept and still opens) */
await A.pg.evaluate(() => window._gcJobArchive.open());
await A.pg.waitForSelector('[data-gcja-card]', { timeout: 8000 });
ok(/2 job\(s\) · 51 files · 32\.0 MB/.test(await A.pg.textContent('[data-gcja-card]')), 'approval card lists the batch (jobs, files, sizes)');
ok(/Google Drive connected/.test(await A.pg.textContent('[data-gcja-drive]')), 'Drive connected banner');
ok(await A.pg.$('[data-gcja-now="J9"]') !== null && await A.pg.$('[data-gcja-now="J5"]') === null, '"Archive this job now" only past 3 months');
ok(/GrayCo Job Archives\/2026\/Fake Kitchen – PO-1/.test(await A.pg.textContent('[data-gcja-sec="archived"]')) && /punch/.test(await A.pg.textContent('[data-gcja-sec="skipped"]')), 'archived (Drive folder) + skipped (with reason)');
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_archive_page.png'), fullPage: true });
const mk2 = await A.pg.evaluate(() => window.__docs.map(d => [d.id, !!d.fileArchive, !!(d.fileArchive && d.fileArchive.kept), d.data || '']));
ok(mk2.every(x => x[1]) && mk2.find(x => x[0] === 'D2')[2] && !mk2.find(x => x[0] === 'D1')[2] && mk2.find(x => x[0] === 'D9')[3] === '', 'records marked "Archived … — Google Drive"; portal paper kept; inline bytes cleared');
await A.pg.evaluate(() => window._gcJobArchive.close());
await A.pg.waitForSelector('#gcja-bar [data-gcja-restore]', { timeout: 8000 });
ok(/Archived 2026-12-14 — Google Drive/.test(await A.pg.textContent('#gcja-bar')) && await A.pg.$('#gcja-bar a[href*="drive.example"]') !== null, 'job page: archived line + 📁 Drive folder');
await A.pg.waitForSelector('.gcfdl-arc', { timeout: 5000 }).catch(() => {});
const rowsArc = await A.pg.$$eval('.gcfdl-arc', a => a.map(x => x.getAttribute('data-gcfdl-arc')));
ok(rowsArc.includes('D1') && !rowsArc.includes('D2'), 'archived row shows "🗄 Archived …"; the portal paper still opens: ' + rowsArc);
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_job_archived.png') });
/* restore: pull from Drive */
await A.pg.evaluate(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); window.__zipBlob = new Blob([u], { type: 'application/zip' }); }, zbuf.toString('base64'));
await A.pg.click('[data-gcja-restore]');
await A.pg.waitForSelector('[data-gcja-pull]', { timeout: 8000 });
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_restore.png') });
await A.pg.click('[data-gcja-pull]');
await A.pg.waitForFunction(() => /✅|Could not|Nothing/.test((document.querySelector('[data-gcja-msg]') || {}).textContent || ''), null, { timeout: 15000 });
const rmsg = await A.pg.textContent('[data-gcja-msg]');
ok(/✅ 3 file\(s\) back/.test(rmsg), 'restore pulled from Drive: ' + rmsg);
const st = await A.pg.evaluate(() => ({ marks: window.__docs.filter(d => d.fileArchive && !d.fileArchive.kept).length, stored: window.__stored.length, calls: window.__calls }));
ok(st.marks === 0 && st.stored === 3 && st.calls.includes('restore-pull') && st.calls.includes('restored'), 'restore cleared the marks and stored every file: ' + JSON.stringify(st));
/* single file back into its record */
await A.pg.evaluate(() => { window.__docs = window.__docs.map(d => d.id === 'D1' ? Object.assign({}, d, { fileArchive: { note: 'Archived' } }) : d); });
await A.pg.evaluate(() => window._gcJobArchive.putOne('J1', { id: 'D1', kind: 'doc', name: 'Plans.pdf', sha256: 'x' }, document.createElement('button'), function(t){ window.__one = t; }, new File(['new plans'], 'Plans.pdf', { type: 'application/pdf' })));
const one = await A.pg.evaluate(() => ({ msg: window.__one, d1: window.__docs.find(d => d.id === 'D1') }));
ok(/✅ Plans\.pdf is back \(a different file/.test(one.msg) && !one.d1.fileArchive && /^sb:crm-files\//.test(one.d1.ref), 'single file put back into its record: ' + one.msg);
ok(!A.errs.length, 'no page errors (desktop): ' + A.errs.join(' | '));
/* Drive not connected */
const B = await pageAt(1440, 900, offResp);
await B.pg.evaluate(() => window._gcJobArchive.open());
await B.pg.waitForSelector('[data-gcja-drvon]', { timeout: 8000 });
ok(/Connect Google Drive/.test(await B.pg.textContent('[data-gcja-drive]')) && await B.pg.$eval('[data-gcja-approve]', b => b.disabled), '"Connect Google Drive"; approve disabled');
await B.pg.screenshot({ path: path.join(SHOTS, 'desktop_connect_drive.png') });
const P = await pageAt(390, 844, listResp);
await P.pg.waitForSelector('#gcja-bar', { timeout: 8000 });
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_job_archived.png') });
await P.pg.evaluate(() => window._gcJobArchive.open());
await P.pg.waitForSelector('[data-gcja-card]', { timeout: 8000 });
ok(await P.pg.evaluate(() => document.getElementById('gcja-page').scrollWidth <= 390), 'phone: no sideways scroll');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_archive_page.png'), fullPage: true });
ok(!P.errs.length && !B.errs.length, 'no page errors (phone / not connected): ' + P.errs.concat(B.errs).join(' | '));
await browser.close();

console.log((fail ? 'FAIL' : 'PASS') + ' test_JOBARCHIVE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
