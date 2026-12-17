// tools/tests/test_ARCH90_fn.mjs — patch ARCH90: 📦 90-day archive file, then delete — the rules and the server (no browser).
// Proves: only items archived 90+ days go in; the ZIP verifies (SHA-256, counts); nothing is deleted before ✅ confirm + 30 days;
// ↩ Cancel works; a record JSON or a lone file from the ZIP is matched by SHA-256 to its stub and restored (still archived);
// excluded kinds (not archived, < 90 days, open money, ⭐ Keep for marketing, open warranty claim) are never touched; Owner only.
// Made-up data only (fake jobs, in-memory gc_kv / storage / To-Do); nothing reaches the network or the live database.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_ARCH90_fn.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
delete process.env.OWNER_EMAILS;
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const A = require(path.join(ROOT, 'arch90-core.js'));
const QA = require(path.join(ROOT, 'qarchive-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/arch90.js'));
const crypto = require('crypto');

let pass = 0, fail = 0;
function ok(c, m){ if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
function eq(a, b, m){ ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }
const H = b => crypto.createHash('sha256').update(b).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x));
const day = ms => LIB.centralDay(ms);

/* ── a fake CRM ── */
const BYTES = { d1: Buffer.from('%PDF-1.4 fake plans for the old kitchen'), ph1: Buffer.from('JPEG-old-kitchen-photo'), d7: Buffer.from('%PDF-1.4 fake shared permit'), ld1: Buffer.from('%PDF-1.4 fake lead sketch'), d4: Buffer.from('%PDF-1.4 fake doc on unpaid job') };
const STORE = new Map(), REF = {};
Object.keys(BYTES).forEach(k => { REF[k] = 'sb:crm-files/' + H(BYTES[k]) + (k === 'ph1' ? '.jpg' : '.pdf'); STORE.set(REF[k].slice(13), BYTES[k]); });
const inStore = k => STORE.has(REF[k].slice(13));
const OWNER = { ok: true, email: 'owner.one@grayco-cs.com', name: 'Test Owner', role: 'Admin' };
const ADMIN2 = { ok: true, email: 'admin.two@grayco-cs.com', name: 'Test Admin', role: 'Admin' };
const EST = { ok: true, email: 'est.test@grayco-cs.com', name: 'Test Estimator', role: 'Estimator' };
const arch = at => ({ portalOff: { at, by: 'Test Owner', why: 'archived' } });
function fresh(){ return {
  users: [{ id: 'u1', name: 'Test Owner', email: OWNER.email, role: 'Admin' }, { id: 'u2', name: 'Test Admin', email: ADMIN2.email, role: 'Admin' }, { id: 'u3', name: 'Test Estimator', email: EST.email, role: 'Estimator' }, { id: 'u4', name: 'Test Partner', email: 'owner.two@grayco-cs.com', role: 'Admin' }],
  gc_owner_roles: { owner1: 'u1', owner2: 'u4' }, gc_staff: [],
  projects: [
    Object.assign({ id: 'J1', name: 'Old Kitchen', customerId: 'C9' }, arch('2026-11-01T10:00:00Z')),     /* 134 days → in */
    Object.assign({ id: 'J2', name: 'Recent Bath' }, arch('2027-02-01T10:00:00Z')),                     /* 42 days → out */
    { id: 'J3', name: 'Live Deck', status: 'In Progress', customerId: 'C1' },                             /* not archived → out */
    Object.assign({ id: 'J4', name: 'Unpaid Fence' }, arch('2026-10-01T10:00:00Z')),                    /* unpaid invoice → kept */
    Object.assign({ id: 'J5', name: 'Starred Porch' }, arch('2026-10-01T10:00:00Z')),                   /* ⭐ photo → kept */
    Object.assign({ id: 'J6', name: 'Claim Roof' }, arch('2026-10-01T10:00:00Z'))                       /* open warranty claim → kept */
  ],
  projectDocs: [
    { id: 'D1', pid: 'J1', name: 'Plans.pdf', ref: REF.d1, size: BYTES.d1.length, cat: 'Plans' },
    { id: 'D4', pid: 'J4', name: 'Fence.pdf', ref: REF.d4, size: BYTES.d4.length },
    { id: 'D7', pid: 'J3', name: 'Old permit.pdf', ref: REF.d7, size: BYTES.d7.length, docArchived: true, docArchivedAt: '2026-10-01T10:00:00Z' },   /* archived doc on a live job → in */
    { id: 'D8', pid: 'J3', name: 'Permit copy.pdf', ref: REF.d7, size: BYTES.d7.length },                                                          /* live, same stored file */
    { id: 'D9', pid: 'J3', name: 'Hero shot.pdf', docArchived: true, docArchivedAt: '2026-08-01', mktKeep: true },                                 /* ⭐ → kept */
    { id: 'LD1', leadId: 'L1', name: 'Sketch.pdf', ref: REF.ld1, size: BYTES.ld1.length }
  ],
  gc_photos: [{ id: 'PH1', jobId: 'J1', name: 'before.jpg', ref: REF.ph1, size: BYTES.ph1.length }, { id: 'PH5', jobId: 'J5', name: 'porch.jpg', mktKeep: true }],
  leads: [{ id: 'L1', name: 'Lost Lead', status: 'Archived', archivedAt: '2026-09-01' }, { id: 'L2', name: 'Undated Lead', archived: true }],
  customers: [{ id: 'C1', name: 'Live Customer', archived: true, archivedAt: '2026-06-01' }, { id: 'C2', name: 'Gone Customer', archived: true, archivedAt: '2026-06-01' }],
  schedule: [{ id: 'S1', pid: 'J3', title: 'Old walk-through', archived: true, archivedAt: '2026-09-15' }],
  invs: [{ id: 'I1', pid: 'J3', number: '9001', total: 500, paid: 500, status: 'Paid', archived: true, archivedAt: '2026-09-01' },
    { id: 'I2', pid: 'J3', number: '9002', total: 700, paid: 0, status: 'Sent', archived: true, archivedAt: '2026-09-01' },
    { id: 'I4', pid: 'J4', number: '9004', total: 300, paid: 100, status: 'Partial' }],
  expenses: [{ id: 'E1', vendor: 'Fake Lumber', amount: 40, status: 'Pending', archived: true, archivedAt: '2026-09-01' }, { id: 'E2', vendor: 'Fake Paint', amount: 25, status: 'Paid', archived: true, archivedAt: '2027-01-10' }],
  gc_warranty_tickets: [{ id: 'W1', pid: 'J6', status: 'Open' }]
}; }
let data = fresh();

let NOW = Date.parse('2027-03-15T15:00:00Z');
const KV = new Map(), TODOS = [];
function makeD(){ return {
  now: () => NOW, data: async () => clone(data),
  kvGet: async k => clone(KV.get(k) || {}), kvCas: async (k, fn) => { const n = fn(clone(KV.get(k) || {})); if (n != null) KV.set(k, n); return n; },
  listUpdate: async (k, fn) => { const m = fn(clone(data[k] || [])); if (m && m.list) data[k] = m.list; return { ok: true }; },
  storage: { get: async (b, p) => STORE.get(p) || null, del: async (b, paths) => { paths.forEach(p => STORE.delete(p)); return paths.length; }, signUpload: async (b, p) => 'https://store.invalid/upload/' + b + '/' + p },
  todo: { add: async t => { if (TODOS.some(x => x.id === t.id)) return false; TODOS.push(clone(t)); return true; }, done: async (id, why, by) => { TODOS.filter(t => t.id === id).forEach(t => { t.done = true; t.doneBy = by; t.doneNote = why; }); } },
  bell: async () => ({}), origin: () => 'https://crm.grayco-cs.com'
}; }
const D = makeD();
const act = (who, body) => LIB.act(D, who, body);

/* the ZIP, the way the page builds it (stored entries; every record as canonical JSON) */
function buildZip(sc, tamper){
  const plan = QA.zipPlan(), chunks = [], files = [], items = [];
  const add = (p, u8, kind, extra) => { const b = Buffer.from(u8); chunks.push(Buffer.from(plan.header(p, b.length, QA.crc32(b))), b); files.push(Object.assign({ path: p, sha256: H(b), size: b.length, kind }, extra || {})); return H(b); };
  sc.items.forEach(it => {
    let text = A.canon(it.rec); if (tamper && it.id === tamper) text = text.replace('}', ',"x":1}');
    const recSha = add(it.recPath, text, 'generated', { src: it.key, id: it.id });
    let fileSha = '', fileMissing = false;
    if (it.ref) { const b = STORE.get(it.ref.slice(13)); if (b) fileSha = add(it.path, b, 'file', { src: it.key, id: it.id, ref: it.ref }); else fileMissing = true; }
    items.push({ key: it.key, id: it.id, recSha, fileSha, fileMissing });
  });
  const its = sc.items.map(it => Object.assign({}, it, items.find(x => x.key === it.key && x.id === it.id)));
  add('records.json', JSON.stringify(its.map(it => Object.assign({}, it))), 'generated');
  add('records.csv', A.recordsCsv(its), 'generated');
  add('index.html', A.indexHtml({ name: sc.zip, items: its, builtAt: sc.builtAt }), 'generated');
  const M = QA.manifest({ name: sc.zip, kind: 'arch90', qid: sc.runId, builtAt: sc.builtAt, files });
  M.items = its.map(it => ({ key: it.key, id: it.id, name: it.name, kind: it.kind, path: it.path || '', recPath: it.recPath, recSha: it.recSha, fileSha: it.fileSha }));
  const mt = Buffer.from(JSON.stringify(M)); chunks.push(Buffer.from(plan.header('manifest.json', mt.length, QA.crc32(mt))), mt);
  plan.finish().forEach(c => chunks.push(Buffer.from(c)));
  return { zip: Buffer.concat(chunks), M, items };
}
function reader(buf){
  const u8 = new Uint8Array(buf), end = QA.readEnd(u8.subarray(Math.max(0, u8.length - 65557))), ents = QA.readCentral(u8.subarray(end.cdOff, end.cdOff + end.cdSize)), map = {};
  ents.forEach(e => { map[e.path] = e; });
  return { entries: async () => ents.map(e => ({ path: e.path, size: e.size })), read: async p => { const e = map[p]; const st = e.off + QA.dataStart(u8.subarray(e.off, e.off + 30)); return u8.slice(st, st + e.size); }, has: async p => !!map[p] };
}
const shaAsync = async u8 => H(Buffer.from(u8));

/* ── A · archived? since when? ── */
ok(A.isArchived({ archived: true }) && A.isArchived({ docArchived: true }) && A.isArchived({ portalOff: { at: '2026-01-01', why: 'archived' } }) && A.isArchived({ status: 'Archived' }), 'A1 the four ways a record is archived');
ok(!A.isArchived({ status: 'Completed' }) && !A.isArchived({ portalOff: { at: '2026-01-01', why: 'portal paused' } }), 'A2 completed / portal paused is not archived');
eq(A.since({ archivedAt: '2026-10-01T05:00:00Z', restoredAt: '2027-01-02T10:00:00Z' }, ''), '2027-01-02', 'A3 a restore restarts the 90 days');
ok(A.oldEnough({ archivedAt: '2026-12-15' }, '', '2027-03-15') && !A.oldEnough({ archivedAt: '2026-12-16' }, '', '2027-03-15'), 'A4 exactly 90 days counts; 89 does not');
eq(A.canon({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}', 'A5 stable JSON');

/* ── B · the scope ── */
const today = day(NOW);
const sc0 = A.scope(clone(data), today, {});
const inKeys = sc0.items.map(i => i.key + ':' + i.id).sort();
eq(inKeys, ['customers:C2', 'gc_photos:PH1', 'invs:I1', 'leads:L1', 'projectDocs:D1', 'projectDocs:D7', 'projectDocs:LD1', 'projects:J1', 'schedule:S1'].sort(), 'B1 only items archived 90+ days (and their job/lead files) go in');
const why = {}; sc0.skipped.forEach(x => { why[x.key + ':' + x.id] = x.why; });
ok(/unpaid invoices/.test(why['projects:J4']), 'B2 a job with unpaid invoices is kept');
ok(/Keep for marketing/.test(why['projects:J5']), 'B3 a job with a ⭐ photo is kept');
ok(/warranty claim/.test(why['projects:J6']), 'B4 a job with an open warranty claim is kept');
ok(/Keep for marketing/.test(why['projectDocs:D9']), 'B5 a ⭐ document is kept');
ok(/open \/ unpaid money/.test(why['invs:I2']) && /open \/ unpaid money/.test(why['expenses:E1']), 'B6 unpaid invoice / pending expense are kept');
ok(/still has a job/.test(why['customers:C1']), 'B7 a customer with a live job is kept');
ok(!inKeys.includes('projects:J2') && !inKeys.includes('expenses:E2') && !inKeys.includes('projects:J3'), 'B8 < 90 days and not archived are never in');
ok(!inKeys.includes('leads:L2') && sc0.seen['leads:L2'] === today, 'B9 an undated archived record starts counting the day it is first seen');
const J1 = sc0.items.find(i => i.id === 'J1'), D1 = sc0.items.find(i => i.id === 'D1');
ok(D1.parent === 'projects:J1' && D1.ref === REF.d1 && /^Files\/Documents\/D1 - Plans\.pdf$/.test(D1.path), 'B10 the job takes its document (with its stored file)');
ok(J1.recPath === 'Records/projects/J1.json', 'B11 each record has its own JSON file');
eq(A.zipName('A2027-03-15'), 'GrayCo-Archived-2027-03-15.zip', 'B12 the ZIP name');

/* ── C · Owner only (by role) ── */
const deny1 = await act(EST, { action: 'state' }), deny2 = await act(ADMIN2, { action: 'state' });
ok(deny1.code === 403 && deny2.code === 403, 'C1 an estimator and an admin who is not Owner 1/2 are refused');
const st0 = await act(OWNER, { action: 'state' });
ok(st0.ok && st0.ready === 9 && !st0.run, 'C2 the Owner sees 9 items ready, no run yet — got ' + JSON.stringify([st0.ok, st0.ready, !!st0.run]));
data.gc_owner_roles = {};   /* no Owner slot set → every active admin is an owner for this */
ok((await act(ADMIN2, { action: 'state' })).ok === true, 'C3 while no Owner slot is set, every active admin counts');
data.gc_owner_roles = { owner1: 'u1', owner2: 'u4' };
const srcCode = ['arch90-core.js', 'netlify/functions/_lib/arch90.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
ok(!/owner\.(one|two)@|Test (Owner|Partner)/.test(srcCode), 'C4 no person is named in the code');

/* ── D · make → To-Do ── */
const mk = await act(OWNER, { action: 'make' });
ok(mk.ok && mk.runId === 'A2027-03-15' && mk.zip === 'GrayCo-Archived-2027-03-15.zip', 'D1 Make it now → a run');
const td = TODOS.find(t => t.id === 'ARCH90_A2027-03-15');
ok(td && td.label === '📦 Archive file ready — download, then confirm' && td.shared && td.link === '#gcadm=arch90', 'D2 the Owner To-Do');
eq(td && td.assignees, ['owner.one@grayco-cs.com', 'owner.two@grayco-cs.com'], 'D3 assigned to Owner 1 and Owner 2 only');
const mk2 = await act(OWNER, { action: 'make' });
ok(mk2.already && mk2.runId === mk.runId && TODOS.length === 1, 'D4 one open run at a time; no second To-Do');

/* ── E · build → verify ── */
const runId = mk.runId;
let sc = await act(OWNER, { action: 'scope', runId });
ok(sc.ok && sc.items.length === 9 && sc.items.every(i => i.rec && /^[0-9a-f]{64}$/.test(i.recSha)), 'E1 scope gives each record and the SHA-256 the server took');
let Z = buildZip(sc, 'S1');   /* a record changed on the way → refused */
let v = await QA.verify(Z.M, reader(Z.zip), shaAsync, null);
ok(v.ok, 'E2 the ZIP itself reads back (every entry SHA-256)');
let rp = await act(OWNER, { action: 'report', runId, report: { ok: v.ok, files: v.files, problems: v.problems }, items: Z.items, size: Z.zip.length, zipSha: H(Z.zip) });
ok(rp.ok && rp.verified === false && rp.problems.some(p => /SHA-256 differs/.test(p.what)), 'E3 a record that is not the CRM’s record fails verification');
const conf0 = await act(OWNER, { action: 'confirm', runId });
ok(!conf0.ok, 'E4 a failed file cannot be confirmed');
sc = await act(OWNER, { action: 'scope', runId });
Z = buildZip(sc);
v = await QA.verify(Z.M, reader(Z.zip), shaAsync, null);
rp = await act(OWNER, { action: 'report', runId, report: { ok: v.ok, files: v.files, problems: v.problems }, items: Z.items, size: Z.zip.length, zipSha: H(Z.zip) });
ok(rp.verified === true, 'E5 rebuilt → verified 100%');
const zr = reader(Z.zip);
ok((await zr.has('index.html')) && (await zr.has('records.json')) && (await zr.has('records.csv')) && (await zr.has('Files/Documents/D1 - Plans.pdf')), 'E6 the ZIP has index.html, records.json, records.csv and the files');
ok(Buffer.from(await zr.read('Files/Documents/D1 - Plans.pdf')).equals(BYTES.d1), 'E7 the file in the ZIP is byte-identical');
const csv = Buffer.from(await zr.read('records.csv')).toString();
ok(csv.split('\r\n').length === 11 && /Old Kitchen/.test(csv), 'E8 records.csv lists every item');
fs.mkdirSync('/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/priceupd', { recursive: true });

/* ── F · nothing is deleted before confirm + 30 days ── */
const conf1 = await act(OWNER, { action: 'confirm', runId });
ok(!conf1.ok && /Download/.test(conf1.error), 'F1 confirm needs the download first');
ok((await act(OWNER, { action: 'downloaded', runId })).ok, 'F2 downloaded');
await LIB.tick(D);
ok(inStore('d1') && data.projects.some(p => p.id === 'J1'), 'F3 the sweep deletes nothing before ✅ confirm');
const conf = await act(OWNER, { action: 'confirm', runId });
ok(conf.ok && conf.removeOn === '2027-04-14', 'F4 confirm → deleted on 2027-04-14 (30 days)');
ok(TODOS[0].done && TODOS[0].doneBy === 'Test Owner', 'F5 the To-Do is done (for everyone)');
NOW = Date.parse('2027-04-13T15:00:00Z');
await LIB.tick(D);
ok(inStore('d1') && inStore('ph1') && data.projects.some(p => p.id === 'J1') && data.leads.some(l => l.id === 'L1'), 'F6 day 29: still nothing deleted');
const before = clone(data);
/* the April sweep must not make a second file while this one is waiting */
ok(!Object.keys(KV.get('gc_arch90').runs).some(k => k !== runId && KV.get('gc_arch90').runs[k].state === 'due'), 'F7 no second file while one is waiting');

/* ── G · day 30: deleted, stubs stay, excluded untouched ── */
data.schedule[0].title = 'Old walk-through (edited)';   /* changed after the ZIP → kept */
NOW = Date.parse('2027-04-14T15:00:00Z');
const tk = await LIB.tick(D);
ok(tk.removed === 8 && tk.kept === 1, 'G1 8 deleted, 1 kept (changed after the ZIP) — got ' + tk.removed + '/' + tk.kept);
ok(!inStore('d1') && !inStore('ph1') && !inStore('ld1'), 'G2 the stored files are deleted');
ok(inStore('d7'), 'G3 a file another live record uses stays in storage');
ok(!data.projects.some(p => p.id === 'J1') && !data.projectDocs.some(d => d.id === 'D1' || d.id === 'D7' || d.id === 'LD1') && !data.gc_photos.some(p => p.id === 'PH1') && !data.leads.some(l => l.id === 'L1') && !data.customers.some(c => c.id === 'C2') && !data.invs.some(i => i.id === 'I1'), 'G4 the records are out of the live lists');
ok(data.schedule.some(s => s.id === 'S1'), 'G5 the edited schedule item stays');
const tomb = KV.get('gc_tombstones');
ok(tomb['projects:J1'] && tomb['projectDocs:D1'] && tomb['gc_photos:PH1'] && !tomb['schedule:S1'], 'G6 each deleted record has a delete mark');
const keepIds = ['J2', 'J3', 'J4', 'J5', 'J6'], same = (k, ids) => JSON.stringify(data[k].filter(r => ids.includes(r.id))) === JSON.stringify(before[k].filter(r => ids.includes(r.id)));
ok(same('projects', keepIds) && same('projectDocs', ['D4', 'D8', 'D9']) && same('gc_photos', ['PH5']) && same('invs', ['I2', 'I4']) && same('expenses', ['E1', 'E2']) && same('customers', ['C1']) && same('leads', ['L2']), 'G7 excluded records are untouched');
ok(inStore('d4'), 'G8 the unpaid job’s file is untouched');
const stubs = KV.get('gc_arch90__' + runId).items.filter(i => i.removed);
ok(stubs.length === 8 && stubs.every(s => s.id && s.name && s.day && s.zip === 'GrayCo-Archived-2027-03-15.zip' && /^[0-9a-f]{64}$/.test(s.recSha) && !s.rec), 'G9 a tiny stub per item (id, name, date, ZIP, SHA-256)');
ok(stubs.find(s => s.id === 'D1').fileSha === H(BYTES.d1), 'G10 a file’s stub keeps its SHA-256');
eq(KV.get('gc_arch90').runs[runId].state, 'removed', 'G11 the run is done');

/* ── H · restore ── */
const recText = Buffer.from(await zr.read('Records/projects/J1.json')).toString();
const f1 = await act(OWNER, { action: 'find', sha: [H(recText)] });
ok(f1.hits.length === 1 && f1.hits[0].id === 'J1' && f1.hits[0].key === 'projects', 'H1 a record JSON is matched to its stub by SHA-256');
const bad = await act(OWNER, { action: 'restore-rec', runId, key: 'projects', id: 'J1', text: recText.replace('Old Kitchen', 'New Kitchen') });
ok(bad.refused && !data.projects.some(p => p.id === 'J1'), 'H2 a changed record is refused');
const rr = await act(OWNER, { action: 'restore-rec', runId, key: 'projects', id: 'J1', text: recText });
const j1 = data.projects.find(p => p.id === 'J1');
ok(rr.ok && j1 && A.isArchived(j1) && j1.restoredAt && j1.name === 'Old Kitchen', 'H3 the job is back — still archived');
ok(!KV.get('gc_tombstones')['projects:J1'], 'H4 its delete mark is cleared');
/* a lone file: D1's PDF picked from the computer */
const f2 = await act(OWNER, { action: 'find', sha: [H(BYTES.d1)] });
ok(f2.hits.length === 1 && f2.hits[0].id === 'D1' && f2.hits[0].hasFile, 'H5 a lone file is matched to its stub by SHA-256');
const wrong = await act(OWNER, { action: 'restore-sign', runId, key: 'projectDocs', id: 'D1', sha256: H(Buffer.from('other')) });
ok(wrong.refused, 'H6 another file is refused');
const sg = await act(OWNER, { action: 'restore-sign', runId, key: 'projectDocs', id: 'D1', sha256: H(BYTES.d1) });
ok(sg.ok && /store\.invalid/.test(sg.url), 'H7 the upload opens for the matching file');
STORE.set(REF.d1.slice(13), Buffer.from('tampered upload'));
const dn0 = await act(OWNER, { action: 'restore-done', runId, key: 'projectDocs', id: 'D1' });
ok(dn0.refused && !inStore('d1'), 'H8 an upload that does not match is thrown away');
STORE.set(REF.d1.slice(13), BYTES.d1);
const dn = await act(OWNER, { action: 'restore-done', runId, key: 'projectDocs', id: 'D1' });
const d1 = data.projectDocs.find(d => d.id === 'D1');
ok(dn.ok && d1 && d1.pid === 'J1' && d1.ref === REF.d1 && A.isArchived(d1) && d1.restoredAt, 'H9 the document is back on its job (archived) with its file');
ok(!KV.get('gc_tombstones')['projectDocs:D1'], 'H10 its delete mark is cleared');
const sc2 = A.scope(clone(data), day(NOW), {});
ok(!sc2.items.some(i => i.id === 'J1' || i.id === 'D1'), 'H11 a restored record is not offered again (the 90 days restart)');

/* ── I · ↩ Cancel (a second, separate store) ── */
KV.clear(); TODOS.length = 0; data = fresh(); NOW = Date.parse('2027-03-15T15:00:00Z');
Object.keys(BYTES).forEach(k => STORE.set(REF[k].slice(13), BYTES[k]));
const mkC = await act(OWNER, { action: 'make' }); const scC = await act(OWNER, { action: 'scope', runId: mkC.runId }); const ZC = buildZip(scC);
const vC = await QA.verify(ZC.M, reader(ZC.zip), shaAsync, null);
await act(OWNER, { action: 'report', runId: mkC.runId, report: { ok: vC.ok, files: vC.files }, items: ZC.items });
await act(OWNER, { action: 'downloaded', runId: mkC.runId });
await act(OWNER, { action: 'confirm', runId: mkC.runId });
NOW = Date.parse('2027-03-25T15:00:00Z');
const cn = await act(OWNER, { action: 'cancel', runId: mkC.runId });
ok(cn.ok && KV.get('gc_arch90').runs[mkC.runId].state === 'cancelled', 'I1 ↩ Cancel inside the 30 days');
NOW = Date.parse('2027-04-20T15:00:00Z');
await LIB.tick(D);
ok(inStore('d1') && data.projects.some(p => p.id === 'J1') && !KV.get('gc_tombstones'), 'I2 after Cancel nothing is ever deleted');
ok((await act(OWNER, { action: 'cancel', runId: mkC.runId })).ok === false, 'I3 nothing left to cancel');

/* ── J · the monthly sweep ── */
KV.clear(); TODOS.length = 0; data = fresh(); NOW = Date.parse('2027-05-02T15:00:00Z');
const t1 = await LIB.tick(D), t2 = await LIB.tick(D);
ok(t1.made === 'A2027-05-02' && !t2.made && TODOS.length === 1, 'J1 the sweep makes one file a month (and one To-Do)');
KV.clear(); TODOS.length = 0; data = { users: fresh().users, gc_owner_roles: { owner1: 'u1', owner2: 'u4' }, projects: [{ id: 'X', name: 'Live', status: 'In Progress' }] };
const t3 = await LIB.tick(D);
ok(!t3.made && TODOS.length === 0, 'J2 nothing archived 90+ days → no file, no To-Do');
const bg = fs.readFileSync(path.join(ROOT, 'netlify/functions/jobarchive-background.js'), 'utf8');
ok(/_lib\/arch90\.js/.test(bg) && /A\.tick\(/.test(bg), 'J3 the daily sweep runs it');

/* ── K · rules ── */
const ui = fs.existsSync(path.join(ROOT, 'arch90-ui.js')) ? fs.readFileSync(path.join(ROOT, 'arch90-ui.js'), 'utf8') : '';
ok(ui.length > 0, 'K1 arch90-ui.js exists');
ok(!/\balert\s*\(|\bconfirm\s*\(|\bprompt\s*\(/.test(ui.replace(/\/\*[\s\S]*?\*\//g, '')), 'K2 no alert / confirm / prompt');
ok(!/setInterval|setTimeout\([^)]*fetch/.test(ui), 'K3 no timers that call the cloud');
ok(!/#1e3a8a|#1e3a5f|#0b1f3a|#172554|navy/i.test(ui), 'K4 no navy');
ok(!/quickbooks/i.test(ui + srcCode), 'K5 no QuickBooks wording');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(/__GC_PATCH_ARCH90__/.test(html) && /<script src="arch90-core\.js" defer><\/script><script src="arch90-ui\.js" defer><\/script>/.test(html), 'K6 index.html loads arch90 (patch ARCH90)');

console.log('\ntest_ARCH90_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
