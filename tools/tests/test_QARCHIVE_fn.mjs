// tools/tests/test_QARCHIVE_fn.mjs — patch QARCHIVE: 🗄 Quarterly archive, the rules and the server (no browser).
// Made-up data only (fake jobs, in-memory gc_kv / storage / bell); nothing reaches the network or the live database.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_QARCHIVE_fn.mjs
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
const Q = require(path.join(ROOT, 'qarchive-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/qarchive.js'));
const crypto = require('crypto');

let pass = 0, fail = 0;
function ok(c, m){ if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
function eq(a, b, m){ ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }
const H = b => crypto.createHash('sha256').update(b).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x));

/* ── 1 · quarters and the sweep days ── */
eq(Q.quarterOf('2027-02-10'), { id: '2027-Q1', year: 2027, q: 1, start: '2027-01-01', end: '2027-03-31' }, 'Q1 2027');
eq(Q.practiceDays(Q.quarterOf('2027-02-10')), ['2027-01-31', '2027-02-28'], 'practice runs Jan 31 + Feb 28');
eq(Q.practiceDays(Q.quarterOf('2028-02-10')), ['2028-01-31', '2028-02-29'], 'leap year: Feb 29');
eq(Q.due('2026-12-31', {}).length, 0, 'no run for the current quarter (2026-Q4 is too new)');
eq(Q.due('2027-01-31', {}).map(d => d.kind + ':' + d.qid), ['practice:2027-Q1'], 'Jan 31 → practice');
eq(Q.due('2027-02-15', {}).length, 0, 'an ordinary day → nothing');
eq(Q.due('2027-03-31', {}).map(d => d.kind + ':' + d.qid + ':' + d.cutoff), ['real:2027-Q1:2027-03-31'], 'Mar 31 → the real Q1 run');
eq(Q.due('2027-04-03', {}).map(d => d.key), ['real:2027-Q1'], 'a missed sweep catches up');
eq(Q.due('2027-04-03', { 'real:2027-Q1': 1 }).length, 0, 'once per quarter');
eq(Q.zipName('2027-Q1', 'docs', 1, 1), 'GrayCo-Archive-2027-Q1.zip', 'zip name');
eq(Q.zipName('2028-Q1', 'photos', 2, 3), 'GrayCo-Photos-2028-Q1-part2-of-3.zip', 'photo zip part name');

/* ── 2 · fake CRM ── */
const BYTES = {
  plans: Buffer.from('%PDF-1.4 fake plan set ' + 'p'.repeat(300)),
  scan: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),   /* a signed contract scanned as JPG */
  oldprop: Buffer.from('%PDF-1.3 superseded proposal'),
  porch: Buffer.from('%PDF-1.4 porch contract'),
  deck: Buffer.from('%PDF-1.4 deck permit'),
  ph1: Buffer.from('JPEGDATA-kitchen-before'), ph2: Buffer.from('JPEGDATA-kitchen-hero-starred'), ph3: Buffer.from('JPEGDATA-porch'), ph4: Buffer.from('JPEGDATA-deck'),
  inphotos: Buffer.from('JPEGDATA-in-documents-photos-folder'), lead: Buffer.from('%PDF-1.4 lead site visit')
};
const REF = {}, STORE = new Map();
Object.keys(BYTES).forEach(k => { const ext = /^ph|scan|inphotos/.test(k) ? '.jpg' : '.pdf'; REF[k] = 'sb:crm-files/' + H(BYTES[k]) + ext; STORE.set('crm-files/' + REF[k].slice(13), BYTES[k]); });
const inStore = k => STORE.has('crm-files/' + REF[k].slice(13));
const users = [{ id: 'u1', name: 'Test Admin', email: 'admin.test@grayco-cs.com', role: 'Admin' }, { id: 'u2', name: 'Test PM', email: 'pm.test@grayco-cs.com', role: 'Project Manager' }];
const done = (at, extra) => Object.assign({ status: 'Completed', pm: 'Test PM', pmCloseout: { at, by: 'Test PM', how: 'pm' }, completionDate: at }, extra || {});
const data = {
  users, customers: [{ id: 'C1', name: 'Pat Example', phone: '555-0100' }],
  projects: [
    Object.assign({ id: 'J1', name: 'Fake Kitchen', autoPO: 'PO-1', address: '1 Test St', client: 'Pat Example', contractAmount: 1000.1, scope: 'Kitchen remodel' }, done('2025-11-20')),
    Object.assign({ id: 'J2', name: 'Fake Roof', autoPO: 'PO-2', address: '2 Test St' }, done('2025-10-01')),
    Object.assign({ id: 'J3', name: 'Fake Porch', autoPO: 'PO-3', address: '3 Test St' }, done('2027-01-10')),
    Object.assign({ id: 'J4', name: 'Fake Deck', autoPO: 'PO-4', address: '4 Test St' }, done('2025-09-01')),
    { id: 'J5', name: 'Fake Bath', autoPO: 'PO-5', status: 'In Progress', address: '5 Test St' }
  ],
  changeOrders: [{ id: 'CO1', pid: 'J1', status: 'Approved', amount: 200.2, signedAt: '2025-10-01T15:00:00Z', desc: 'Extra cabinets', date: '2025-10-01' }, { id: 'CO2', pid: 'J1', status: 'Declined', amount: 999, date: '2025-10-02' }],
  invs: [{ id: 'I1', pid: 'J1', number: '1001', status: 'Paid', total: 600.15, paid: 600.15, date: '2025-10-05' }, { id: 'I2', pid: 'J1', number: '1002', status: 'Paid', total: 600.15, paid: 600.15, date: '2025-11-10' },
    { id: 'I3', pid: 'J3', number: '1003', status: 'Paid', total: 50, paid: 50, date: '2027-01-05' }],
  projectPayments: [{ id: 'P1', pid: 'J1', amount: 600.15, date: '2025-10-20' }, { id: 'P2', pid: 'J1', amount: 600.15, date: '2025-11-20' }, { id: 'P3', pid: 'J3', amount: 50, date: '2027-01-08' }],
  invoices: [{ id: 'B1', pid: 'J1', sub: 'Fake Cabinets LLC', status: 'Paid', amount: 400, date: '2025-10-10' }],
  schedule: [{ id: 'S1', pid: 'J1', date: '2025-09-15', title: 'Demo', crew: 'Crew A' }],
  logs: [{ id: 'G1', pid: 'J1', date: '2025-09-15', by: 'Test Super', notes: 'Demo done', hours: 8 }, { id: 'G2', pid: 'J5', date: '2027-02-02', by: 'Test Super', notes: 'Framing', hours: 6 }],
  gc_job_messages: [{ id: 'M1', pid: 'J1', at: '2025-09-20', from: 'Pat Example', text: 'Looks great' }],
  punch: [{ id: 'PU1', pid: 'J2', status: 'open' }],
  gc_warranty_tickets: [{ id: 'W1', pid: 'J4', status: 'open' }],
  leads: [{ id: 'L1', name: 'Fake Lost Lead', status: 'Lost', updatedAt: '2026-12-01', address: '9 Lead Ln' }, { id: 'L2', name: 'Open Lead', status: 'New', updatedAt: '2026-12-01' }],
  projectDocs: [
    { id: 'D1', pid: 'J1', cat: 'Plans/Drawings', name: 'Plans.pdf', ref: REF.plans, size: BYTES.plans.length, by: 'Test PM', uploaded: '2025-08-01' },
    { id: 'D2', pid: 'J1', cat: 'Contracts', name: 'Signed contract.jpg', type: 'image/jpeg', ref: REF.scan, size: BYTES.scan.length, uploaded: '2025-08-02' },
    { id: 'D3', pid: 'J1', cat: 'Contracts', name: 'Proposal v1.pdf', ref: REF.oldprop, size: BYTES.oldprop.length, docArchived: true, archivedAt: '2025-08-03', uploaded: '2025-08-01' },
    { id: 'D4', pid: 'J1', cat: 'Specs', name: 'Selections sheet', url: 'https://docs.google.com/spreadsheets/d/fake', type: 'link' },
    { id: 'D5', pid: 'J1', cat: 'Photos', name: 'IMG_0001.jpg', type: 'image/jpeg', ref: REF.inphotos, size: BYTES.inphotos.length, uploaded: '2025-09-01' },
    { id: 'D6', pid: 'J3', cat: 'Contracts', name: 'Porch contract.pdf', ref: REF.porch, size: BYTES.porch.length, uploaded: '2027-01-02' },
    { id: 'D7', pid: 'J4', cat: 'Permits', name: 'Deck permit.pdf', ref: REF.deck, size: BYTES.deck.length },
    { id: 'D8', pid: 'J5', cat: 'Plans/Drawings', name: 'Same plans on an active job.pdf', ref: REF.plans },
    { id: 'D9', leadId: 'L1', cat: 'Other', name: 'Site visit.pdf', ref: REF.lead, size: BYTES.lead.length }
  ],
  gc_photos: [
    { id: 'PH1', jobId: 'J1', name: 'before.jpg', ref: REF.ph1, size: BYTES.ph1.length, at: '2025-09-01T10:00:00Z' },
    { id: 'PH2', jobId: 'J1', name: 'hero.jpg', ref: REF.ph2, size: BYTES.ph2.length, at: '2025-11-01T10:00:00Z', mktKeep: true },
    { id: 'PH3', jobId: 'J3', name: 'porch.jpg', ref: REF.ph3, size: BYTES.ph3.length, at: '2027-01-03T10:00:00Z' },
    { id: 'PH4', jobId: 'J4', name: 'deck.jpg', ref: REF.ph4, size: BYTES.ph4.length, at: '2025-08-03T10:00:00Z' }
  ]
};

/* ── 3 · scope ── */
const R0 = Q.rulesOf({});
const sDocs = Q.scope(data, '2027-01-31', R0, 'docs');
eq(sDocs.jobs.map(j => j.pid), ['J1', 'J3'], 'docs scope (practice Jan 31): closed, paid, nothing open');
const kept = Object.fromEntries(sDocs.kept.map(k => [k.pid, k.why.join('; ')]));
ok(/punch/.test(kept.J2) && /warranty/.test(kept.J4) && !kept.J5, 'kept with reasons: J2 punch, J4 open warranty claim; an active job is not listed: ' + JSON.stringify(kept));
eq(sDocs.leads.map(l => l.id), ['L1'], 'lost lead closed before the quarter is copied');
eq(Q.scope(data, '2027-01-05', R0, 'docs').jobs.map(j => j.pid), ['J1'], 'J3 had activity after Jan 5 → stays');
eq(Q.scope(data, '2027-01-31', Object.assign({}, R0, { docKeepWarranty: true }), 'docs').jobs.map(j => j.pid), ['J1'], 'rule "keep documents through the warranty term" keeps J3 (in its 1-year warranty) — Admin-editable');
eq(Q.classOf(data.projectDocs[1], 'projectDocs'), 'doc', 'a scanned contract JPG filed in Contracts follows the DOCUMENT rules');
eq(Q.classOf(data.projectDocs[4], 'projectDocs'), 'photo', 'an image in the Photos folder is a photo');
eq(Q.classOf({ name: 'IMG_99.jpg', type: 'image/jpeg' }, 'projectDocs'), 'photo', 'an unsure image → photo (the longer keep)');
eq(Q.classOf(data.gc_photos[0], 'gc_photos'), 'photo', 'GrayCo Photos are photos');
const df1 = Q.docFiles('J1', data);
eq(df1.files.map(f => f.id).sort(), ['D1', 'D2', 'D3'], 'J1 documents: plans, the scanned contract, the superseded version (no photos)');
ok(df1.files.find(f => f.id === 'D3').superseded, 'the superseded version is marked');
eq(df1.links.map(l => l.id), ['D4'], 'Google Drive link left alone and listed');
const sPh = Q.scope(data, '2027-01-31', R0, 'photos');
eq(sPh.jobs.map(j => j.pid), ['J1'], 'photos scope: only J1 (completed > 1 year ago, no claim)');
const pk = Object.fromEntries(sPh.kept.map(k => [k.pid, k.why.join('; ')]));
ok(/photos stay until 2028-01-10/.test(pk.J3), 'a photo is kept before 1 year: ' + pk.J3);
ok(/warranty claim/.test(pk.J4), 'a warranty-open job keeps its photos: ' + pk.J4);
const pf1 = Q.photoFiles('J1', data);
eq(pf1.files.map(f => f.id).sort(), ['D5', 'PH1'], 'J1 photos: GrayCo photo + the image in the Photos folder');
eq(pf1.starred.map(f => f.id), ['PH2'], 'a ⭐ Keep for marketing photo stays');
ok(pf1.files.every(f => /^\d{4}-\d{2}-\d{2} /.test(f.zipPath)), 'photo file names start with the date: ' + pf1.files.map(f => f.zipPath));

/* ── 4 · money to the cent ── */
const r1 = Q.reconcile(data.projects[0], data, R0);
eq([r1.contract, r1.cos, r1.expected, r1.invoiced, r1.paid, r1.ok], [100010, 20020, 120030, 120030, 120030, true], 'J1: 1000.10 + 200.20 = 1200.30 invoiced = paid (declined CO ignored)');
const off = clone(data); off.projectPayments[1].amount = 600.14;
const r2 = Q.reconcile(off.projects[0], off, R0);
ok(!r2.ok && /off by \$0\.01/.test(r2.why.join()), 'a $0.01 short payment is caught: ' + r2.why.join(' | '));
const off2 = clone(data); off2.invs[1].total = 600.16; off2.invs[1].paid = 600.16; off2.projectPayments[1].amount = 600.16;
ok(!Q.reconcile(off2.projects[0], off2, R0).ok, 'contract + COs vs invoices off by a cent is caught');
eq(Q.reconcile(off2.projects[0], off2, Object.assign({}, R0, { matchContract: false })).ok, true, 'rule matchContract off → only invoices vs payments');
eq(Q.money(-1), '-$0.01', 'money format');
let sum = 0; for (let i = 0; i < 10; i++) sum += Q.cents(0.1); eq(sum, 100, 'cents: ten × $0.10 = $1.00 exactly (no float drift)');

/* ── 5 · the package, manifest hashing, verification ── */
function bytesOf(f){ const m = /^sb:crm-files\/(.+)$/.exec(f.ref); return m ? STORE.get('crm-files/' + m[1]) : null; }
function build(packs, leadPacks, o){
  const E = Q.packageEntries(packs, leadPacks, o), ents = [];
  E.files.forEach(x => { const b = bytesOf(x.f); ents.push({ path: x.path, bytes: b || Buffer.alloc(0), kind: x.f.kind, src: x.f.src, id: x.f.id, pid: x.f.pid, ref: x.f.ref }); });
  E.generated.forEach(g => ents.push({ path: g.path, bytes: Buffer.from(g.text), kind: 'generated', pid: g.pid }));
  const counts = { jobs: packs.length, files: packs.reduce((t, x) => t + x.files.length, 0) }; packs.forEach(x => { if (x.counts) Object.keys(x.counts).forEach(k => counts[k] = (counts[k] || 0) + x.counts[k]); });
  const name = Q.zipBase(o.qid, o.kind);
  const M = Q.manifest(Object.assign({ name, parts: [name], counts, jobs: E.jobs, leads: E.leads, builtAt: '2027-01-31T12:00:00Z', totals: Q.totalsOf(E.jobs) }, o, { files: ents.map(e => ({ path: e.path, sha256: H(e.bytes), size: e.bytes.length, part: name, kind: e.kind, src: e.src, id: e.id, pid: e.pid, ref: e.ref })) }));
  const plan = Q.zipPlan(), chunks = [];
  ents.concat([{ path: 'manifest.json', bytes: Buffer.from(JSON.stringify(M)) }]).forEach(e => { chunks.push(Buffer.from(plan.header(e.path, e.bytes.length, Q.crc32(e.bytes))), e.bytes); });
  plan.finish().forEach(c => chunks.push(Buffer.from(c)));
  return { buf: Buffer.concat(chunks), M, E };
}
function reader(buf){
  const end = Q.readEnd(buf.subarray(Math.max(0, buf.length - 65557))), cen = Q.readCentral(buf.subarray(end.cdOff, end.cdOff + end.cdSize)), by = {};
  cen.forEach(e => by[e.path] = e);
  return { entries: async () => cen.map(e => ({ path: e.path, size: e.size })), read: async p => { const e = by[p], st = e.off + Q.dataStart(buf.subarray(e.off, e.off + 30)); return buf.subarray(st, st + e.size); } };
}
const sha = async u8 => H(Buffer.from(u8));
const packs = ['J1', 'J3'].map(pid => Q.jobPack(data.projects.find(p => p.id === pid), data, R0, 'docs'));
const leadPacks = [Object.assign(Q.leadPack(data.leads[0], data), { name: 'Fake Lost Lead', status: 'Lost', at: '2026-12-01' })];
const Z = build(packs, leadPacks, { qid: '2027-Q1', kind: 'docs', practice: true, cutoff: '2027-01-31' });
const names = (await reader(Z.buf).entries()).map(e => e.path);
ok(names.includes('Fake Kitchen – PO-1/Plans/Plans.pdf') && names.includes('Fake Kitchen – PO-1/Contracts/Signed contract.jpg') && names.includes('Fake Kitchen – PO-1/job.json') && names.includes('Fake Kitchen – PO-1/job.html'), 'a folder per job: files at their original names + job.json + job.html');
ok(['Accounting/invoices.csv', 'Accounting/payments.csv', 'Accounting/bills.csv', 'Accounting/payroll.csv', 'Accounting/job-totals.csv', 'manifest.json'].every(n => names.includes(n)), 'accounting CSVs + manifest.json');
ok(names.some(n => /^Lost leads\/Fake Lost Lead\/Files\/Site visit\.pdf$/.test(n)), 'lost lead folder with its file');
ok(!names.some(n => /IMG_0001|before\.jpg/.test(n)), 'photos are NOT in the document archive');
ok(Z.M.files.every(f => /^[0-9a-f]{64}$/.test(f.sha256)) && Z.M.files.length === names.length - 1, 'manifest.json: a SHA-256 for every file');
eq(Z.M.files.find(f => f.path.endsWith('Plans/Plans.pdf')).sha256, H(BYTES.plans), 'manifest hash = the stored bytes');
ok(/1200\.30/.test(Z.E.generated.find(g => g.path === 'Accounting/job-totals.csv').text), 'job-totals.csv carries the cents');
const expect = Q.expectOf(packs);
const v0 = await Q.verify(Z.M, reader(Z.buf), sha, expect);
ok(v0.ok, 'verification passes on a good ZIP: ' + JSON.stringify(v0.problems.slice(0, 3)));
ok(/✅ 2 jobs · 5 files · totals match/.test(v0.summary), 'report line: ' + v0.summary);
/* a missing file */
const Zm = clone(Z.M); Zm.files.push({ path: 'Fake Kitchen – PO-1/Plans/Ghost.pdf', sha256: 'a'.repeat(64), size: 5, kind: 'doc', src: 'projectDocs', id: 'DX', pid: 'J1' });
const vm = await Q.verify(Zm, reader(Z.buf), sha, expect);
ok(!vm.ok && vm.problems.some(p => /missing from the ZIP/.test(p.what) && /Ghost/.test(p.path)), 'verification catches a missing file');
const ex2 = clone(expect); ex2.jobs.J1.ids.push('projectDocs:DNEW');
ok((await Q.verify(Z.M, reader(Z.buf), sha, ex2)).problems.some(p => /CRM lists for this job is not in the ZIP/.test(p.what)), 'a document the CRM lists but the ZIP lacks is caught');
/* a changed byte */
const bad = Buffer.from(Z.buf); const at = bad.indexOf(Buffer.from('fake plan set')); bad[at] = bad[at] ^ 1;
const vb = await Q.verify(Z.M, reader(bad), sha, expect);
ok(!vb.ok && vb.problems.some(p => /SHA-256/.test(p.what) && /Plans\.pdf/.test(p.path)), 'verification catches one changed byte');
/* a $0.01 mismatch: the CRM changed after the ZIP was built */
const later = clone(data); later.projectPayments[1].amount = 600.14;
const vc = await Q.verify(Z.M, reader(Z.buf), sha, Q.expectOf(['J1', 'J3'].map(pid => Q.jobPack(later.projects.find(p => p.id === pid), later, R0, 'docs'))));
ok(!vc.ok && vc.problems.some(p => /paid in the ZIP \$1,200\.30 ≠ CRM \$1,200\.29/.test(p.what)) && vc.problems.some(p => /off by \$0\.01/.test(p.what)), 'verification catches a $0.01 mismatch: ' + vc.problems.map(p => p.what).join(' | '));
/* an empty file / not a PDF */
const ghostPdf = Buffer.from('not really a pdf'); STORE.set('crm-files/' + H(ghostPdf) + '.pdf', ghostPdf);
const d2 = clone(data); d2.projectDocs.push({ id: 'DB', pid: 'J3', cat: 'Permits', name: 'Broken.pdf', ref: 'sb:crm-files/' + H(ghostPdf) + '.pdf' });
const pB = [Q.jobPack(d2.projects[2], d2, R0, 'docs')], ZB = build(pB, [], { qid: '2027-Q1', kind: 'docs', practice: true, cutoff: '2027-01-31' });
ok((await Q.verify(ZB.M, reader(ZB.buf), sha, Q.expectOf(pB))).problems.some(p => /does not open as a PDF/.test(p.what)), 'a PDF that does not open is caught');

/* ── 6 · the server: practice sweep, real run, ✅ Saved, 30-day window, cancel, restore ── */
let NOW = Date.parse('2027-01-31T15:00:00Z'), CONNECTED = false;
const KV = new Map(), BELLS = [], UPLOADS = {};
const D = {
  now: () => NOW,
  data: async () => clone(data),
  kvGet: async k => clone(KV.get(k) || {}),
  kvCas: async (k, fn) => { const n = fn(clone(KV.get(k) || {})); if (n != null) KV.set(k, n); return n; },
  photosUpdate: async fn => { const m = fn(clone(data.gc_photos)); if (m && m.list) data.gc_photos = m.list; return { ok: true, result: m && m.result }; },
  storage: { get: async (b, p) => STORE.get(b + '/' + p) || null, del: async (b, paths) => { let n = 0; paths.forEach(p => { if (STORE.delete(b + '/' + p)) n++; }); return n; }, signUpload: async (b, p) => { UPLOADS[p] = 1; return 'https://store.invalid/upload/' + b + '/' + p; } },
  drive: { status: async () => ({ connected: CONNECTED }), folder: async () => ({ id: 'F1', url: 'https://drive.invalid/F1' }), session: async () => 'https://upload.invalid/s1', meta: async id => ({ id, size: '10', webViewLink: 'https://drive.invalid/f/' + id }) },
  bell: async (to, o) => { BELLS.push({ to, o }); return { added: to }; },
  origin: () => 'https://crm.grayco-cs.com'
};
const ADMIN = { ok: true, email: 'admin.test@grayco-cs.com', name: 'Test Admin', role: 'Admin' };
const PM = { ok: true, email: 'pm.test@grayco-cs.com', name: 'Test PM', role: 'Project Manager' };
const MKT = { ok: true, email: 'mkt.test@grayco-cs.com', name: 'Test Marketing', role: 'Marketing Manager' };
eq((await LIB.act(D, PM, { action: 'state' })).code, 403, 'admin only (a PM is refused)');
const snapshot = clone(data);
const t1 = await LIB.tick(D);
eq(t1.runs.map(r => r.kind + ':' + r.qid), ['practice:2027-Q1'], 'Jan 31 sweep: the practice run');
let L = KV.get(LIB.KEY);
ok(L.pending && L.pending.kind === 'practice' && L.runs['2027-Q1'].practice[0].preflight.docs.jobs === 2, 'practice run pending (the next Admin page builds it) + data check stored');
ok(BELLS.some(b => b.to.includes('admin.test@grayco-cs.com') && /Practice archive 2027-Q1/.test(b.o.title)) && !BELLS.some(b => b.to.includes('pm.test@grayco-cs.com')), 'Admins get the bell (not the PM): ' + BELLS.map(b => b.o.title).join(' | '));
eq((await LIB.tick(D)).runs.length, 0, 'the practice sweep runs once per day');
const sc = await LIB.act(D, ADMIN, { action: 'scope', qid: '2027-Q1', kind: 'docs', practice: true });
eq([sc.ok, sc.cutoff, sc.jobs.map(j => j.pid)], [true, '2027-01-31', ['J1', 'J3']], 'scope for the quarter so far');
eq((await LIB.act(D, ADMIN, { action: 'scope', qid: '2027-Q1', kind: 'docs' })).ok, false, 'the real run waits for Mar 31');
const pk1 = await LIB.act(D, ADMIN, { action: 'packs', qid: '2027-Q1', kind: 'docs', practice: true, pids: ['J1', 'J5'], csv: true });
eq(pk1.packs.map(x => x.pid), ['J1'], 'packs only for jobs in scope (J5 refused)');
ok(!/2027-02-02/.test(pk1.payrollCsv) && /^date,person/.test(pk1.payrollCsv), 'payroll CSV: only lines dated in the quarter so far');
const rp = await LIB.act(D, ADMIN, { action: 'report', qid: '2027-Q1', kind: 'docs', practice: true, report: v0, parts: [{ name: 'GrayCo-Archive-2027-Q1.zip', size: Z.buf.length }], jobs: Z.M.jobs });
ok(rp.ok && KV.get(LIB.KEY).runs['2027-Q1'].practice.some(p => p.summary === v0.summary) && !KV.get(LIB.KEY).pending, 'practice report saved; pending cleared');
eq((await LIB.act(D, ADMIN, { action: 'confirm-files', qid: '2027-Q1', kind: 'docs', files: [] })).ok, false, 'a practice run cannot remove anything');
eq(data, snapshot, 'practice: nothing in the CRM changed');
/* the real Q1 run */
NOW = Date.parse('2027-03-31T15:00:00Z');
const t2 = await LIB.tick(D);
eq(t2.runs.map(r => r.kind), ['real'], 'Mar 31: the real Q1 run is ready (build + verify, then wait for the Admin)');
eq(KV.get(LIB.KEY).runs['2027-Q1'].docs.state, 'due', 'docs run due');
const real = ['J1', 'J3'].map(pid => Q.jobPack(data.projects.find(p => p.id === pid), data, R0, 'docs'));
const ZR = build(real, leadPacks, { qid: '2027-Q1', kind: 'docs', practice: false, cutoff: '2027-03-31' });
const vR = await Q.verify(ZR.M, reader(ZR.buf), sha, Q.expectOf(real));
const failRep = Object.assign({}, vR, { ok: false, problems: [{ what: 'x' }] });
await LIB.act(D, ADMIN, { action: 'report', qid: '2027-Q1', kind: 'docs', report: failRep, jobs: ZR.M.jobs });
eq((await LIB.act(D, ADMIN, { action: 'confirm-files', qid: '2027-Q1', kind: 'docs', first: true, files: [] })).ok, false, 'a failed verification cannot be removed');
await LIB.act(D, ADMIN, { action: 'report', qid: '2027-Q1', kind: 'docs', report: vR, removable: 4, jobs: ZR.M.jobs, parts: [{ name: 'GrayCo-Archive-2027-Q1.zip', size: ZR.buf.length }] });
eq(KV.get(LIB.KEY).runs['2027-Q1'].docs.state, 'verified', 'verified 100%');
const stored = ZR.M.files.filter(f => f.kind === 'doc');
const cf = await LIB.act(D, ADMIN, { action: 'confirm-files', qid: '2027-Q1', kind: 'docs', first: true, files: stored.map(f => ({ src: f.src, id: f.id, pid: f.pid, ref: f.ref, sha256: f.sha256, size: f.size, path: f.path })) });
eq(cf.added, 4, 'the verified file list sent (J1 plans, scan, old proposal; J3 contract)');
eq((await LIB.act(D, ADMIN, { action: 'confirm', qid: '2027-Q1', kind: 'docs', total: 3 })).ok, false, 'a file count that does not match the verified ZIP is refused');
const conf = await LIB.act(D, ADMIN, { action: 'confirm', qid: '2027-Q1', kind: 'docs', total: 4 });
eq([conf.ok, conf.removeOn, conf.docStubs.length], [true, '2027-04-30', 4], '✅ Saved → scheduled for removal 30 days later; the page puts the stubs on the 4 records');
/* the page applies the stubs (its own save path) */
conf.docStubs.forEach(x => { const r = data.projectDocs.find(d => d.id === x.id); r.qArchive = x.stub; });
const d1 = data.projectDocs.find(d => d.id === 'D1');
eq(Q.stubLabel(d1, '2027-04-01'), '📦 Scheduled for removal on Apr 30, 2027 — saved in GrayCo-Archive-2027-Q1.zip', 'stub label inside the window');
eq(Q.stubLabel(d1, '2027-05-01'), '📦 In archive GrayCo-Archive-2027-Q1.zip → Fake Kitchen – PO-1/Plans/Plans.pdf', 'stub label after removal');
ok(d1.qArchive.sha256 === H(BYTES.plans) && d1.qArchive.size === BYTES.plans.length && d1.name === 'Plans.pdf', 'stub keeps name, size, SHA-256');
NOW = Date.parse('2027-04-15T15:00:00Z'); await LIB.tick(D);
ok(inStore('plans') && inStore('scan') && inStore('porch') && inStore('oldprop'), 'inside the 30-day window nothing is deleted');
/* J3 reopens before the removal day → its file stays */
data.punch.push({ id: 'PU9', pid: 'J3', status: 'open' });
NOW = Date.parse('2027-04-30T15:00:00Z');
const t3 = await LIB.tick(D);
ok(!inStore('scan') && !inStore('oldprop'), 'after the window: J1 files deleted from storage');
ok(inStore('plans'), 'the plans file another (active) job uses stays in storage');
ok(inStore('porch'), 'J3 reopened (punch) → its file stays');
L = KV.get(LIB.KEY);
eq([L.runs['2027-Q1'].docs.state, L.runs['2027-Q1'].docs.removedFiles], ['removed', 2], 'run removed, 2 files');
ok(L.marks.some(m => m.id === 'D6' && m.op === 'clear') && L.marks.some(m => m.id === 'D1'), 'kept files get their stub cleared on the next Admin page (marks)');
ok(BELLS.some(b => /files removed from storage/.test(b.o.title)), 'Admins told what was removed');
/* data untouched: every record still there; only the stub field differs */
const strip = o => { const c = clone(o); c.projectDocs.forEach(d => delete d.qArchive); c.gc_photos.forEach(p => delete p.qArchive); c.punch = c.punch.filter(p => p.id !== 'PU9'); return c; };
eq(strip(data), strip(snapshot), 'DATA UNTOUCHED: every job, invoice, payment, schedule row, log, message and file record is still in the CRM');
/* restore with the matching hash; a wrong file is refused */
const wrong = await LIB.act(D, ADMIN, { action: 'restore-sign', qid: '2027-Q1', kind: 'docs', src: 'projectDocs', id: 'D2', sha256: H(Buffer.from('some other photo')) });
ok(!wrong.ok && wrong.refused && /SHA-256/.test(wrong.error), 'restore: a wrong file is refused');
const sg = await LIB.act(D, ADMIN, { action: 'restore-sign', qid: '2027-Q1', kind: 'docs', src: 'projectDocs', id: 'D2', sha256: H(BYTES.scan) });
ok(sg.ok && /upload\/crm-files\//.test(sg.url), 'restore: matching SHA-256 → a signed upload to the same place');
STORE.set('crm-files/' + REF.scan.slice(13), Buffer.from('tampered on the way'));
const tamp = await LIB.act(D, ADMIN, { action: 'restore-done', qid: '2027-Q1', kind: 'docs', src: 'projectDocs', id: 'D2' });
ok(!tamp.ok && !inStore('scan'), 'restore: bytes that do not match after upload are refused and not kept');
STORE.set('crm-files/' + REF.scan.slice(13), BYTES.scan);
const rd = await LIB.act(D, ADMIN, { action: 'restore-done', qid: '2027-Q1', kind: 'docs', src: 'projectDocs', id: 'D2' });
ok(rd.ok && inStore('scan') && KV.get(LIB.FKEY('2027-Q1', 'docs')).files.find(f => f.id === 'D2').restored, 'restore with the matching hash works');
const fl = await LIB.act(D, ADMIN, { action: 'files', pid: 'J1' });
ok(fl.files.some(f => f.id === 'D3' && f.removed) && !fl.files.some(f => f.id === 'D2'), 'job file list: archived files, the restored one gone');
const se = await LIB.act(D, ADMIN, { action: 'search', q: '1 test' });
ok(se.hits.some(h => h.pid === 'J1' && h.zip === 'GrayCo-Archive-2027-Q1.zip'), 'Find in archives by address');
/* the photo archive: confirm → photo stubs + thumbnails; cancel inside the window */
const ph = [Q.jobPack(data.projects[0], data, R0, 'photos')];
const ZP = build(ph, [], { qid: '2027-Q1', kind: 'photos', practice: false, cutoff: '2027-03-31' });
const pnames = (await reader(ZP.buf).entries()).map(e => e.path);
ok(pnames.includes('Fake Kitchen — 1 Test St/2025-09-01 before.jpg') && pnames.includes('Fake Kitchen — 1 Test St/index.html') && !pnames.some(n => /hero/.test(n)), 'photo ZIP by job ("<Job> — <address>/"), dated names, contact sheet; starred photo not in it: ' + pnames.join(', '));
const vP = await Q.verify(ZP.M, reader(ZP.buf), sha, Q.expectOf(ph));
ok(vP.ok, 'photo ZIP verifies: ' + JSON.stringify(vP.problems));
await LIB.act(D, ADMIN, { action: 'report', qid: '2027-Q1', kind: 'photos', report: vP, removable: 2, jobs: ZP.M.jobs });
const thumb = 'sb:crm-files/' + H(Buffer.from('tiny thumb')) + '.jpg';
await LIB.act(D, ADMIN, { action: 'confirm-files', qid: '2027-Q1', kind: 'photos', first: true, files: ZP.M.files.filter(f => f.kind === 'photo').map(f => ({ src: f.src, id: f.id, pid: f.pid, ref: f.ref, sha256: f.sha256, size: f.size, path: f.path, thumb })) });
const pc = await LIB.act(D, ADMIN, { action: 'confirm', qid: '2027-Q1', kind: 'photos', total: 2 });
const ph1 = data.gc_photos.find(p => p.id === 'PH1');
ok(pc.ok && ph1.qArchive && ph1.qArchive.thumb === thumb && ph1.thumbRef === thumb && ph1.qArchive.zip === 'GrayCo-Photos-2027-Q1.zip' && !data.gc_photos.find(p => p.id === 'PH2').qArchive, 'photo stubs keep the thumbnail; the starred photo is untouched');
eq(pc.docStubs.map(x => x.id), ['D5'], 'the image in the documents (Photos folder) gets its stub through the page');
const cn = await LIB.act(D, ADMIN, { action: 'cancel', qid: '2027-Q1', kind: 'photos' });
ok(cn.ok && !data.gc_photos.find(p => p.id === 'PH1').qArchive && cn.docIds.includes('D5'), '↩ Cancel inside the window: stubs off');
NOW = Date.parse('2027-06-15T15:00:00Z'); await LIB.tick(D);
ok(inStore('ph1') && inStore('inphotos'), 'cancelled photos are never deleted');
/* a photo archived after 1 year (Q2 run): full file leaves, the thumbnail stays */
NOW = Date.parse('2027-06-30T15:00:00Z'); await LIB.tick(D);
STORE.set('crm-files/' + thumb.slice(13), Buffer.from('tiny thumb'));
const ph2 = [Q.jobPack(data.projects[0], data, R0, 'photos')], ZP2 = build(ph2, [], { qid: '2027-Q2', kind: 'photos', practice: false, cutoff: '2027-06-30' });
const vP2 = await Q.verify(ZP2.M, reader(ZP2.buf), sha, Q.expectOf(ph2));
await LIB.act(D, ADMIN, { action: 'report', qid: '2027-Q2', kind: 'photos', report: vP2, removable: 2, jobs: ZP2.M.jobs });
await LIB.act(D, ADMIN, { action: 'confirm-files', qid: '2027-Q2', kind: 'photos', first: true, files: ZP2.M.files.filter(f => f.kind === 'photo').map(f => ({ src: f.src, id: f.id, pid: f.pid, ref: f.ref, sha256: f.sha256, size: f.size, path: f.path, thumb })) });
const pc2 = await LIB.act(D, ADMIN, { action: 'confirm', qid: '2027-Q2', kind: 'photos', total: 2 });
pc2.docStubs.forEach(x => { const r = data.projectDocs.find(d => d.id === x.id); r.qArchive = x.stub; r.thumbRef = x.stub.thumb; });
NOW = Date.parse('2027-07-30T15:00:00Z'); await LIB.tick(D);
ok(!inStore('ph1') && !inStore('inphotos') && STORE.has('crm-files/' + thumb.slice(13)), 'a photo is archived after 1 year: full size removed, the small thumbnail kept');
ok(data.gc_photos.find(p => p.id === 'PH1').qArchive.zip === 'GrayCo-Photos-2027-Q2.zip' && inStore('ph2'), 'the photo stub stays on the record; the starred photo never left');
const sgp = await LIB.act(D, ADMIN, { action: 'restore-sign', qid: '2027-Q2', kind: 'photos', src: 'gc_photos', id: 'PH1', sha256: H(BYTES.ph1) });
STORE.set('crm-files/' + REF.ph1.slice(13), BYTES.ph1);
const rdp = await LIB.act(D, ADMIN, { action: 'restore-done', qid: '2027-Q2', kind: 'photos', src: 'gc_photos', id: 'PH1' });
ok(sgp.ok && rdp.ok && !data.gc_photos.find(p => p.id === 'PH1').qArchive, 'photo restore by hash: the stub comes off');
/* ⭐ Keep for marketing */
eq((await LIB.act(D, PM, { action: 'mkt-keep', ids: ['PH1'], on: true })).code, 403, '⭐: a PM cannot');
const mk = await LIB.act(D, MKT, { action: 'mkt-keep', ids: ['PH1'], on: true });
ok(mk.ok && data.gc_photos.find(p => p.id === 'PH1').mktKeep === true, '⭐ Keep for marketing by the marketing user');
ok(!Q.photoFiles('J1', data).files.some(f => f.id === 'PH1') && Q.photoFiles('J1', data).starred.some(f => f.id === 'PH1'), 'a starred photo stays out of the photo archive');
/* the portals: a removed file is hidden, a scheduled one still opens */
ok(Q.portalHidden(data.projectDocs.find(d => d.id === 'D3'), '2027-05-01') && !Q.portalHidden(data.projectDocs.find(d => d.id === 'D3'), '2027-04-01') && !Q.portalHidden(data.projectDocs.find(d => d.id === 'D7'), '2027-05-01'), 'portals hide removed stubs only');
/* the Drive copy */
eq((await LIB.act(D, ADMIN, { action: 'drive-start', qid: '2027-Q1', kind: 'docs', name: 'GrayCo-Archive-2027-Q1.zip', size: 10 })).notConnected, true, 'Drive not connected → said so');
CONNECTED = true;
const ds = await LIB.act(D, ADMIN, { action: 'drive-start', qid: '2027-Q1', kind: 'docs', name: 'GrayCo-Archive-2027-Q1.zip', size: 10 });
const dd = await LIB.act(D, ADMIN, { action: 'drive-done', qid: '2027-Q1', kind: 'docs', name: 'GrayCo-Archive-2027-Q1.zip', size: 10, fileId: 'X1' });
ok(ds.ok && ds.url && dd.ok && KV.get(LIB.KEY).runs['2027-Q1'].docs.drive[0].id === 'X1', 'Drive copy: resumable session, then checked by size');
eq((await LIB.act(D, ADMIN, { action: 'drive-start', qid: '2027-Q1', kind: 'docs', name: '../evil.zip', size: 1 })).ok, false, 'a strange file name is refused');
/* the portal's code path */
const portalSrc = require('fs').readFileSync(path.join(ROOT, 'netlify/functions/portal.js'), 'utf8');
ok(/QAR\(\)\.portalHidden\(d, /.test(portalSrc) && /QAR\(\)\.portalHidden\(r, /.test(portalSrc), 'portal.js hides removed documents and photos');

console.log((fail ? 'FAIL' : 'PASS') + ' test_QARCHIVE_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
