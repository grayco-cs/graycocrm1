// tools/tests/test_JOBARCHIVE.mjs — patch JOBARCHIVE: the quarterly archive of finished jobs' files. Local fixtures only (fake jobs,
// in-memory gc_kv / storage / mail); nothing reaches the network or the live database.
//   node tools/tests/test_JOBARCHIVE.mjs [screenshotDir]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || '/tmp/claude-0/s/056645135592/scratchpad/jobarchive';
fs.mkdirSync(SHOTS, { recursive: true });
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
const CORE = require(path.join(ROOT, 'jobarchive-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/jobarchive.js'));
const crypto = require('crypto');

let pass = 0, fail = 0;
function ok(c, m){ if (c) { pass++; } else { fail++; console.log('  ✗ ' + m); } }
function eq(a, b, m){ ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }

/* ── 1 · quarter rounding ── */
eq(CORE.schedule('2026-06-10').runOn, '2026-10-05', 'Jun 10 → +3 mo Sep 10 → Sep 30 → Oct 5');
eq(CORE.schedule('2026-03-31').runOn, '2026-07-05', 'Mar 31 → Jun 30 exactly (already a quarter end) → Jul 5');
eq(CORE.schedule('2026-04-01').runOn, '2026-10-05', 'Apr 1 → Jul 1 → Sep 30 → Oct 5');
eq(CORE.schedule('2026-04-01').quarterEnd, '2026-09-30', 'Apr 1 → Jul 1 rounds up to Sep 30');
eq(CORE.schedule('2026-11-30').threeMonths, '2027-02-28', 'Nov 30 + 3 months clamps to Feb 28');
eq(CORE.schedule('2026-11-30').runOn, '2027-04-05', 'Nov 30 → Mar 31 → Apr 5');
eq(CORE.schedule('2026-12-31').runOn, '2027-04-05', 'Dec 31 → Mar 31 → Apr 5 (never sooner than 3 months + grace)');
for (const f of ['2026-01-01', '2026-02-14', '2026-06-30', '2026-09-30', '2026-10-01', '2026-12-31']) {
  const sc = CORE.schedule(f), d = CORE.daysBetween(f, sc.runOn);
  ok(sc.runOn > sc.threeMonths && d >= 89 + 5 && d <= 184 + 5, f + ': between ~3 and ~6 months (+5 days): ' + d + ' days');
}
eq(CORE.currentRun('2026-12-14').quarter, '2026-Q3', 'run due on Dec 14 = the Q3 run');
eq(CORE.currentRun('2027-01-04').due, false, 'Jan 4: Q4 run not yet due (5th day after Dec 31 = Jan 5)');
eq(CORE.currentRun('2027-01-05').quarter, '2026-Q4', 'Jan 5: the Q4 run');

/* ── 2 · fake CRM ── */
const users = [
  { id: 'u1', name: 'Test Admin', email: 'admin.test@grayco-cs.com', role: 'Admin' },
  { id: 'u2', name: 'Test PM', email: 'pm.test@grayco-cs.com', role: 'Project Manager' },
  { id: 'u3', name: 'Gone PM', email: 'gone.test@grayco-cs.com', role: 'Project Manager', active: false, status: 'Terminated' }
];
const H = (t) => crypto.createHash('sha256').update(t).digest('hex');
const BYTES = { a: Buffer.from('%PDF-1.4 plan set A ' + 'x'.repeat(400)), b: Buffer.from('contract B'), c: Buffer.from('photo C bytes'), d: Buffer.from('gone pm permit'), s: Buffer.from('shared spec') };
const REF = {}; Object.keys(BYTES).forEach(k => { REF[k] = 'sb:crm-files/' + H(BYTES[k]) + (k === 'c' ? '.jpg' : '.pdf'); });
const STORE = new Map(); Object.keys(BYTES).forEach(k => STORE.set('crm-files/' + REF[k].split('/')[1], BYTES[k]));
const data = {
  users,
  projects: [
    { id: 'J1', name: 'Fake Kitchen', autoPO: 'PO-1', status: 'Completed', pm: 'Test PM', closeout: { at: '2026-05-20', by: 'Test PM' } },
    { id: 'J2', name: 'Fake Roof (punch open)', autoPO: 'PO-2', status: 'Completed', pm: 'Test PM', closeout: { at: '2026-04-02' } },
    { id: 'J3', name: 'Fake Bath (no closeout)', autoPO: 'PO-3', status: 'Completed', pm: 'Test PM' },
    { id: 'J4', name: 'Fake Deck (PM gone)', autoPO: 'PO-4', status: 'Closed', pm: 'Gone PM', closedOutAt: '2026-03-15' },
    { id: 'J5', name: 'Fake Porch (recent)', autoPO: 'PO-5', status: 'Completed', pm: 'Test PM', closeout: { at: '2026-10-01' } },
    { id: 'J6', name: 'Other job using the shared spec', status: 'In Progress' }
  ],
  projectPayments: [{ id: 'P1', pid: 'J1', date: '2026-06-10', amount: 1 }],
  invs: [{ id: 'I1', pid: 'J1', number: '1001', status: 'Paid', total: 10, paid: 10, balance: 0, lines: [{ desc: 'Work', amt: 10 }] }],
  punch: [{ id: 'PU1', pid: 'J2', status: 'open' }],
  projectDocs: [
    { id: 'D1', pid: 'J1', cat: 'Plans/Drawings', name: 'Plans.pdf', ref: REF.a, size: BYTES.a.length, by: 'Test PM', uploaded: '2026-01-05' },
    { id: 'D2', pid: 'J1', cat: 'Contracts', name: 'Contract.pdf', ref: REF.b, size: BYTES.b.length, by: 'Test Admin', uploaded: '2026-01-06' },
    { id: 'D3', pid: 'J1', cat: 'Specs', name: 'Spec.pdf', ref: REF.s, size: BYTES.s.length },
    { id: 'D9', pid: 'J1', cat: 'Receipts', name: 'Old receipt.txt', data: 'data:text/plain;base64,' + Buffer.from('inline receipt').toString('base64') },
    { id: 'D4', pid: 'J4', cat: 'Permits', name: 'Permit.pdf', ref: REF.d, size: BYTES.d.length },
    { id: 'D6', pid: 'J6', cat: 'Specs', name: 'Spec.pdf', ref: REF.s }
  ],
  gc_photos: [{ id: 'PH1', pid: 'J1', name: 'Before.jpg', ref: REF.c, type: 'image/jpeg' }]
};
const today = '2026-12-14';
const ev = id => CORE.evaluate(data.projects.find(p => p.id === id), data, today);
eq(ev('J1').finished, '2026-06-10', 'finished = later of closeout (May 20) and last payment (Jun 10)');
ok(ev('J1').eligible && !ev('J1').blockers.length, 'J1 eligible');
ok(!ev('J2').eligible && ev('J2').blockers.some(b => /punch/.test(b)), 'J2 skipped: open punch item');
ok(!ev('J3').eligible && ev('J3').blockers.some(b => /closed out/.test(b)) && !ev('J3').sched, 'J3 not closed out by the PM → never eligible');
ok(!ev('J5').eligible && !ev('J5').nowOk, 'J5 finished Oct 1: not eligible, not even "now" (3 months = Jan 1)');
eq(CORE.recipients(data.projects[3], users).pmGone, true, 'J4 PM gone → fallback');
eq(CORE.recipients(data.projects[3], users).to.map(x => x.email), ['admin.test@grayco-cs.com'], 'J4 link goes to the Admin');
eq(CORE.recipients(data.projects[0], users).to.map(x => x.email), ['pm.test@grayco-cs.com'], 'J1 link goes to the PM');
const blk = CORE.blockers(Object.assign({}, data.projects[0]), Object.assign({}, data, { invoices: [{ pid: 'J1', status: 'pending' }], changeOrders: [{ pid: 'J1', status: 'sent' }], schedule: [{ pid: 'J1', date: '2027-01-10' }], gc_warranty_tickets: [{ pid: 'J1', status: 'open' }], gc_approval_queue: [{ projectId: 'J1', status: 'waiting' }], rfis: [{ pid: 'J1', status: 'open' }], gc_sign_requests: [{ projectId: 'J1', status: 'sent' }], gc_submittals_index: { rows: { 'J1|s1': { pid: 'J1', status: 'submitted' } } } }), today);
eq(blk.length, 8, 'every open-item kind blocks (sub bill, CO, schedule, warranty, approval, signature, RFI, submittal): ' + blk.join(' | '));

/* ── 3 · the server flow with fake connections ── */
let NOW = Date.parse('2026-12-14T15:00:00Z');
const KV = new Map(), MAIL = [], KICKS = [];
const D = {
  now: () => NOW,
  data: async () => JSON.parse(JSON.stringify(data)),
  kvGet: async k => JSON.parse(JSON.stringify(KV.get(k) || {})),
  kvCas: async (k, fn) => { const n = fn(JSON.parse(JSON.stringify(KV.get(k) || {}))); if (n != null) KV.set(k, n); return n; },
  photosMark: async (ids, mark) => { data.gc_photos.forEach(p => { if (ids.includes(p.id)) p.fileArchive = mark; }); return { ok: true }; },
  storage: {
    get: async (b, p) => STORE.get(b + '/' + p) || null,
    put: async (b, p, buf) => { STORE.set(b + '/' + p, Buffer.from(buf)); return true; },
    del: async (b, paths) => { let n = 0; paths.forEach(p => { if (STORE.delete(b + '/' + p)) n++; }); return n; },
    sign: async (b, p) => 'https://example.invalid/signed/' + p
  },
  mail: async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; },
  todo: async () => true,
  invoicePdf: doc => require(path.join(ROOT, 'netlify/functions/_lib/invoice-pdf.js')).build(doc),
  base: () => 'https://crm.example.invalid',
  kick: async (op, pids) => { KICKS.push({ op, pids }); return true; }
};
const ADMIN = { ok: true, email: 'admin.test@grayco-cs.com', name: 'Test Admin', role: 'Admin' };
const OFFICE = { ok: true, email: 'office.test@grayco-cs.com', name: 'Test Office', role: 'Office' };
const t1 = await LIB.tick(D);
eq(t1.batch, { waiting: 2, skipped: 1 }, 'quarterly batch: J1 + J4 waiting, J2 skipped');
let L = KV.get(LIB.KEY);
eq(L.jobs.J2.state, 'skipped', 'J2 skipped'); ok(/punch/.test(L.jobs.J2.why.join()), 'J2 reason listed');
ok(!L.jobs.J3 && !L.jobs.J5, 'J3 / J5 not in the batch');
ok(MAIL.some(m => /waiting for approval/.test(m.subject)), 'Admins told: approval waiting');
const t1b = await LIB.tick(D); eq(t1b.batch, null, 'the batch is made once per quarter');
eq((await LIB.act(D, OFFICE, { action: 'approve', batch: '2026-Q3' })).code, 403, 'office cannot approve (Admin only)');
ok(!Object.values(KV.get(LIB.KEY).jobs).some(j => j.state === 'approved'), 'nothing approved / removed without Admin approval');
const ap = await LIB.act(D, ADMIN, { action: 'approve', batch: '2026-Q3' });
eq(ap.approved.sort(), ['J1', 'J4'], 'Admin approved the batch'); eq(KICKS.pop(), { op: 'build', pids: ap.approved }, 'build started in the background');
MAIL.length = 0;
const b = await LIB.build(D, ['J1', 'J4'], ADMIN);
ok(b.every(x => x.ok), 'ZIPs built: ' + JSON.stringify(b));
L = KV.get(LIB.KEY);
eq(L.jobs.J1.state, 'sent', 'J1 sent'); eq(L.jobs.J1.toList.map(x => x.email), ['pm.test@grayco-cs.com'], 'J1 link to the PM');
ok(L.jobs.J4.pmGone && L.jobs.J4.toList[0].email === 'admin.test@grayco-cs.com', 'J4 (PM gone) link to the Admin');
const mJ1 = MAIL.find(m => m.to.includes('pm.test@grayco-cs.com')), mJ4 = MAIL.find(m => /Fake Deck/.test(m.subject));
ok(mJ1 && /jobarchive\?dl=/.test(mJ1.html) && /30 days/.test(mJ1.html), 'PM e-mail carries the private link (30 days)');
ok(mJ4 && mJ4.to.includes('admin.test@grayco-cs.com') && /no longer an active employee/.test(mJ4.html), 'PM-gone e-mail goes to the Admin and says why');
/* the ZIP: folders + manifest */
const zbuf = STORE.get('crm-archive/' + L.jobs.J1.parts[0].path), ents = LIB._t.zipList(zbuf), names = ents.map(e => e.path).sort();
ok(names.includes('Plans/Plans.pdf') && names.includes('Contracts/Contract.pdf') && names.includes('Photos/Before.jpg') && names.includes('Receipts/Old receipt.txt') && names.includes('manifest.csv'), 'ZIP organized by folder: ' + names.join(', '));
ok(names.some(n => /^Invoices\/Invoice 1001/.test(n)), 'generated invoice PDF in Invoices/');
const man = CORE.parseManifest(LIB._t.zipRead(zbuf, ents.find(e => e.path === 'manifest.csv')).toString('utf8'));
ok(man.length === names.length - 1 && man.every(r => r.name && r.folder && r.sha256), 'manifest.csv lists every file (name, folder, by/date, size)');
eq(LIB._t.zipRead(zbuf, ents.find(e => e.path === 'Plans/Plans.pdf')).equals(BYTES.a), true, 'ZIP content round-trips (deflate)');
/* no delete before download */
await LIB.tick(D);
ok(STORE.has('crm-files/' + REF.a.split('/')[1]) && STORE.has('crm-files/' + REF.d.split('/')[1]), 'no file removed before a download');
const tok = mJ1.html.match(/dl=([A-Za-z0-9_.-]+)/)[1];
eq((await LIB.download(D, tok.slice(0, -3) + 'AAA', '', '')).code, 403, 'a tampered link is refused');
const dl = await LIB.download(D, tok, '', 'test');
ok(dl.code === 302 && /example\.invalid\/signed/.test(dl.location), 'the link hands over a short-lived signed address');
eq(KV.get(LIB.KEY).jobs.J1.downloads.length, 1, 'download tracked');
/* J4: corrupt its ZIP → never removed */
const p4 = 'crm-archive/' + KV.get(LIB.KEY).jobs.J4.parts[0].path; const bad = Buffer.from(STORE.get(p4)); bad[40] ^= 0xff; STORE.set(p4, bad);
const tok4 = mJ4.html.match(/dl=([A-Za-z0-9_.-]+)/)[1]; await LIB.download(D, tok4, '', 'test');
const t2 = await LIB.tick(D);
L = KV.get(LIB.KEY);
eq(L.jobs.J1.state, 'archived', 'J1 archived after download + checksum check');
ok(!STORE.has('crm-files/' + REF.a.split('/')[1]) && !STORE.has('crm-files/' + REF.b.split('/')[1]) && !STORE.has('crm-files/' + REF.c.split('/')[1]), 'J1 file objects removed from storage');
ok(STORE.has('crm-files/' + REF.s.split('/')[1]), 'a file another job still uses is kept');
ok(data.projectDocs.filter(d => d.pid === 'J1').length === 4, 'every J1 file RECORD is still in the CRM');
ok(/^Archived 2026-12-14 — in Test PM’s job ZIP$/.test(L.jobs.J1.note), 'note: ' + L.jobs.J1.note);
ok(data.gc_photos[0].fileArchive && /Archived/.test(data.gc_photos[0].fileArchive.note), 'photo record marked archived');
ok(L.jobs.J4.state !== 'archived' && STORE.has('crm-files/' + REF.d.split('/')[1]) && /checksum/.test(L.jobs.J4.error), 'J4 ZIP damaged → checksum fails → nothing removed');
const lst = await LIB.act(D, OFFICE, { action: 'list' });
ok(lst.ok && lst.marks.J1 && lst.marks.J1.ids.includes('D1') && lst.archived.some(x => x.pid === 'J1') && lst.skipped.some(x => x.pid === 'J2'), 'Archive page lists archived / skipped + marks for the records');
/* reminder at 14 days (J5 → archive now is refused; make a fresh sent entry for reminder) */
eq((await LIB.act(D, ADMIN, { action: 'now', pid: 'J5' })).ok, false, '"Archive this job now" refused before 3 months');
const L3 = KV.get(LIB.KEY); L3.jobs.J4.state = 'sent'; L3.jobs.J4.downloads = []; L3.jobs.J4.error = ''; KV.set(LIB.KEY, L3);
NOW += 15 * 864e5; MAIL.length = 0;
await LIB.tick(D);
const rm = MAIL.find(m => /Reminder/.test(m.subject));
ok(rm && rm.to.includes('admin.test@grayco-cs.com'), 'reminder at 14 days (to the PM / Admin, cc Admin)');
NOW += 16 * 864e5; await LIB.tick(D);
L = KV.get(LIB.KEY);
eq(L.jobs.J4.state, 'expired', 'J4 never downloaded: link expired, ZIP deleted, nothing removed');
ok(STORE.has('crm-files/' + REF.d.split('/')[1]) && !STORE.has(p4), 'J4 files still in storage; its temporary ZIP is gone');
ok(L.jobs.J1.zipDeletedAt && !STORE.has('crm-archive/' + L.jobs.J1.parts[0].path), 'J1 temporary ZIP deleted after 30 days');
/* restore (server side of the match): the ZIP's manifest matches every archived record */
const rl = await LIB.act(D, OFFICE, { action: 'restore-list', pid: 'J1' });
const mr = CORE.matchRestore(man, names, rl.files);
eq(mr.missing.length, 0, 'restore: every archived record matched through manifest.csv');
ok(mr.matched.every(m => m.folder === CORE.folderOf(data.projectDocs.find(d => d.id === m.rec.id) || {}, m.kind)), 'restore: each file goes back to its folder');
const rs = await LIB.act(D, OFFICE, { action: 'restored', pid: 'J1', ids: rl.files.map(f => f.id) });
eq([rs.left, KV.get(LIB.KEY).jobs.J1.state], [0, 'restored'], 'restored → job state restored');
const t9 = await LIB.tick(D); ok(KV.get(LIB.KEY).jobs.J1.state === 'restored', 'a restored job is not archived again');

/* ── 4 · the page: 📦 Archive + job line + Restore from ZIP (Playwright) ── */
const { chromium } = require('playwright');
const listResp = await LIB.act(D, ADMIN, { action: 'list' });
/* show a fresh batch waiting so the approval card is in the screenshot */
listResp.waiting = [{ pid: 'J7', name: 'Fake Garage', po: 'PO-7', pm: 'Test PM', finished: '2026-06-02', entry: { state: 'waiting', batch: '2026-Q3', files: 42, bytes: 31457280 } }, { pid: 'J8', name: 'Fake Fence', po: 'PO-8', pm: 'Test PM', finished: '2026-05-11', entry: { state: 'waiting', batch: '2026-Q3', files: 9, bytes: 2097152 } }];
listResp.upcoming = [{ pid: 'J5', name: 'Fake Porch (recent)', po: 'PO-5', pm: 'Test PM', finished: '2026-10-01', runOn: '2027-04-05', threeMonths: '2027-01-01', blockers: [], nowOk: false }, { pid: 'J9', name: 'Fake Siding', po: 'PO-9', pm: 'Test PM', finished: '2026-08-20', runOn: '2027-01-05', threeMonths: '2026-11-20', blockers: [], nowOk: true }];
const restoreZip = zbuf.toString('base64');
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial;background:#fff">' +
  '<main id="root"><h2 style="margin:12px 16px">Fake Kitchen</h2><div style="margin:0 16px"><button>Files &amp; Docs (5)</button></div><div style="margin:0 16px"><div data-row><b data-gc-fdl-open="D1">Plans.pdf</b> <button title="Download">📥</button></div></div></main>' +
  '<script>window.__GC_AUTH__={isAdmin:function(){return true},session:function(){return{access_token:"t"}}};window._gcOpenProject={id:"J1",name:"Fake Kitchen"};' +
  'window.__docs=' + JSON.stringify(data.projectDocs.filter(d => d.pid === 'J1').map(d => Object.assign({}, d, { fileArchive: { at: '2026-12-14', note: 'Archived 2026-12-14 — in Test PM’s job ZIP' } }))) + ';window._crm={projectDocs:window.__docs,users:[]};' +
  'window._setProjectDocs=function(f){window.__docs=f(window.__docs);window._crm.projectDocs=window.__docs};window.__stored=[];window._gcStoreFile=function(f){return f.arrayBuffer().then(function(ab){return crypto.subtle.digest("SHA-256",ab)}).then(function(h){var x=Array.from(new Uint8Array(h)).map(function(b){return("0"+b.toString(16)).slice(-2)}).join("");window.__stored.push(x);return{ref:"sb:crm-files/"+x+"."+f.name.split(".").pop().toLowerCase(),size:f.size}})};' +
  'window.__calls=[];var LIST=' + JSON.stringify(listResp) + ',RL=' + JSON.stringify(rl) + ';window.fetch=function(u,o){var b=JSON.parse(o&&o.body||"{}");window.__calls.push(b.action);var r={ok:true};' +
  'if(b.action==="list")r=LIST;else if(b.action==="job")r={ok:true,admin:true,entry:{state:"archived",note:"Archived 2026-12-14 — in Test PM’s job ZIP"}};else if(b.action==="restore-list")r=RL;else if(b.action==="restored")r={ok:true,left:0};return Promise.resolve({json:function(){return Promise.resolve(r)}})};</script>' +
  '<script src="/jobarchive-core.js"></script><script src="/filedl.js"></script><script src="/jobarchive-ui.js"></script></body></html>';
const browser = await chromium.launch();
async function pageAt(width, height){
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'cdnjs.cloudflare.com' && /jszip/.test(u.pathname)) return r.fulfill({ path: '/opt/node-tools/node_modules/jszip/dist/jszip.min.js', contentType: 'text/javascript' });
    if (u.hostname === 'localhost') { if (u.pathname === '/') return r.fulfill({ body: html, contentType: 'text/html' }); const f = path.join(ROOT, u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f, contentType: 'text/javascript' }); } return r.abort(); });
  await pg.goto('http://localhost/');
  return { ctx, pg, errs };
}
const A = await pageAt(1440, 900);
await A.pg.waitForSelector('#gcja-bar [data-gcja-restore]', { timeout: 8000 });
ok(/Archived 2026-12-14 — in Test PM’s job ZIP/.test(await A.pg.textContent('#gcja-bar')), 'job page shows the archived line');
await A.pg.waitForSelector('.gcfdl-arc', { timeout: 5000 }).catch(() => {});
ok(await A.pg.$('.gcfdl-arc') !== null, 'archived file row shows "🗄 Archived …" instead of a broken download');
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_job_archived.png') });
/* restore from the ZIP */
await A.pg.click('[data-gcja-restore]');
await A.pg.setInputFiles('[data-gcja-zipin]', { name: 'Fake Kitchen — files.zip', mimeType: 'application/zip', buffer: Buffer.from(restoreZip, 'base64') });
await A.pg.waitForFunction(() => /✅|Could not|Nothing/.test((document.querySelector('[data-gcja-msg]') || {}).textContent || ''), null, { timeout: 15000 });
const rmsg = await A.pg.textContent('[data-gcja-msg]');
ok(/✅ 5 file\(s\) back/.test(rmsg), 'restore in the page: ' + rmsg);
const st = await A.pg.evaluate(() => ({ marks: window.__docs.filter(d => d.fileArchive).length, stored: window.__stored.length, calls: window.__calls }));
ok(st.marks === 0 && st.stored === 5 && st.calls.includes('restored'), 'restore cleared the marks and stored every file: ' + JSON.stringify(st));
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_restore.png') });
await A.pg.evaluate(() => { var m = document.getElementById('gcja-modal'); if (m) m.remove(); window._gcJobArchive.open(); });
await A.pg.waitForSelector('[data-gcja-card]', { timeout: 8000 });
ok(/2 job\(s\) · 51 files · 32\.0 MB/.test(await A.pg.textContent('[data-gcja-card]')), 'approval card lists the batch (jobs, files, sizes)');
ok(await A.pg.$('[data-gcja-now="J9"]') !== null && await A.pg.$('[data-gcja-now="J5"]') === null, '"Archive this job now" only past 3 months');
ok(/Restored from ZIP|Archived/.test(await A.pg.textContent('[data-gcja-sec="archived"]')) && /punch/.test(await A.pg.textContent('[data-gcja-sec="skipped"]')), 'archived + skipped (with reason) sections');
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_archive_page.png'), fullPage: true });
ok(!A.errs.length, 'no page errors (desktop): ' + A.errs.join(' | '));
const P = await pageAt(390, 844);
await P.pg.waitForSelector('#gcja-bar', { timeout: 8000 });
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_job_archived.png') });
await P.pg.evaluate(() => window._gcJobArchive.open());
await P.pg.waitForSelector('[data-gcja-card]', { timeout: 8000 });
const ov = await P.pg.evaluate(() => document.getElementById('gcja-page').scrollWidth <= 390);
ok(ov, 'phone: no sideways scroll');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_archive_page.png'), fullPage: true });
ok(!P.errs.length, 'no page errors (phone): ' + P.errs.join(' | '));
await browser.close();

console.log((fail ? 'FAIL' : 'PASS') + ' test_JOBARCHIVE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
