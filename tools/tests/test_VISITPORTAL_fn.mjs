/* patch VISITPORTAL — the server half: node tools/tests/test_VISITPORTAL_fn.mjs
   Offline (custportal_world.mjs fakes + visitportal_seed.mjs): the made-up SAMPLE job came from the lead LSAMPLE1; its first visit
   happened on the lead. The REAL portal.js answers as the customer (the e-mailed link), with no staff action in between.
     1 the lib: the job's leads, every CompanyCam project, 🔒 staff only, the visit's reports, the visit card, the text cleaner
     2 photos on first open: the lead's GrayCo Photos + the lead's CompanyCam project + the job's second project (ccMoreIds)
     3 never: 🔒 hidden / staff-only / internal photos, a CompanyCam "Internal" tag, a sub's photo, another job's or customer's photos
     4 the visit card: date, who came (first name + role), what we found, the scope lines — never the raw note, the AI summary,
       access, materials, prices, phones, a sub, a private / sub / meeting / future row, a staff-only note, another customer's note
     5 the reports: the lead's + the job's show at once (no approval); internal / staff-only / supplier / rejected / another job's never
     6 later additions show on the next open; nothing is e-mailed or texted (view, photos, the "new in your portal" run) */
import assert from 'assert';
import { createRequire } from 'module';
import * as W from './custportal_world.mjs';
import { seedVisit, V, leaks } from './visitportal_seed.mjs';
const require = createRequire(import.meta.url);
const S = W.S, L = () => ({ 'x-portal-token': S.link });
const call = W.handlerCall;
const VP = require(W.FNDIR + '/_lib/visitportal.js');
const C = require(W.FNDIR + '/portal.js')._core;
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const noSend = () => { assert.strictEqual(W.RESEND.length, 0, 'no e-mail: ' + JSON.stringify(W.RESEND.map(m => m.subject))); assert.ok(!W.CALLS.some(c => /twilio|telnyx|sms|textbelt|messag/i.test(c)), 'no text: ' + W.CALLS.filter(c => /twilio|telnyx|sms|messag/i.test(c)).join(', ')); };

/* ── 1. the lib ── */
await t('1 the job\'s leads: its own fromLeadId + a lead naming the job; never another job\'s lead', async () => {
  const data = { leads: [{ id: 'L1' }, { id: 'L2', projectId: 'J1' }, { id: 'L3', projectId: 'J2' }, { id: 'L4', convertedTo: 'J1', deleted: true }] };
  assert.deepStrictEqual(VP.leadIdsOf(data, { id: 'J1', fromLeadId: 'L1' }), ['L1', 'L2']);
  assert.deepStrictEqual(VP.leadIdsOf(data, { id: 'J2' }), ['L3']);
  assert.deepStrictEqual(VP.leadIdsOf(data, { id: 'J3' }), []);
});
await t('1 every CompanyCam project: the job\'s link + ccMoreIds + its lead\'s; the job\'s own first', async () => {
  const data = { leads: [{ id: 'L1', ccamId: '7001', companyCamUrl: 'https://app.companycam.com/projects/7002' }] };
  const l = VP.ccIdsFor(data, { id: 'J1', fromLeadId: 'L1', ccProjectId: '5001', ccMoreIds: ['5002', '5001'] });
  assert.deepStrictEqual(l.map(x => x.ccId + ':' + x.from), ['5001:job', '5002:job', '7001:lead', '7002:lead']);
});
await t('1 🔒 staff only: a flag, a staff-only / internal / private tag or label, a note that says internal; plain notes never trip it', async () => {
  assert.ok(VP.staffOnly({ internal: true }) && VP.staffOnly({ staffOnly: true }) && VP.staffOnly({ private: true }));
  assert.ok(VP.staffOnly({ labels: ['🔒 Staff only'] }) && VP.staffOnly({ tag: 'Internal' }) && VP.staffOnly({ tags: [{ display_value: 'private' }] }) && VP.staffOnly({ note: 'INTERNAL ONLY — adjuster' }));
  assert.ok(!VP.staffOnly({ tag: 'Before', note: 'private fence line on the left' }) && !VP.staffOnly({ tag: 'During', note: 'interior wall' }));
});
await t('1 the visit\'s reports: inspection / moisture / damage / photo / drying; never internal, supplier, cost, insurance-company, final inspection, an estimate', async () => {
  const r = 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', y = n => VP.visitReport({ name: n, ref: r });
  ['Roof inspection report.pdf', 'Moisture map — kitchen.pdf', 'Damage assessment.pdf', 'Photo report — Oct 3.pdf', 'Drying log — day 2.pdf'].forEach(n => assert.ok(y(n), n));
  ['Inspection report — internal.pdf', 'Supplier invoice.pdf', 'Job costing — budget.pdf', 'Adjuster report.pdf', 'Final inspection report.pdf', 'Estimate #12.pdf', 'Sub inspection report.pdf'].forEach(n => assert.ok(!y(n), n));
  assert.ok(!VP.visitReport({ name: 'Roof inspection report.pdf', ref: r, portalShare: false }), '"Hidden" keeps it out');
  assert.ok(!VP.visitReport({ name: 'Roof inspection report.pdf', ref: r, staffOnly: true }), '🔒 staff only keeps it out');
});
await t('1 the text cleaner: no price, phone, e-mail, link or sub name', async () => {
  const c = VP.cleaner({ subs: [{ name: 'Ridgeline Framing LLC' }] });
  const o = c('Call 901-555-7777 or a@b.com about the $4,500 quote; Ridgeline Framing LLC reframes; see https://portal.grayco-cs.com/#t=abc', 400);
  assert.ok(!/901|@|\$|4,500|Ridgeline|https|portal\./.test(o), o); assert.ok(/our trade partner/.test(o), o);
});

await t('1 the CRM (tools/patch_VISITPORTAL.py): a job in GrayCo Photos carries its lead\'s photos + CompanyCam projects; 📝 Visit notes has 🔒 Staff only', async () => {
  const fs = require('fs'), html = fs.readFileSync(W.ROOT + '/index.html', 'utf8');
  const grab = name => { const m = new RegExp('\\nfunction ' + name + '\\([^\\n]*\\n').exec(html); assert.ok(m, name); return m[0]; };
  const env = new Function('arr', 's', grab('vpIndex') + grab('vpLeadIds') + 'return { vpIndex: vpIndex, vpLeadIds: vpLeadIds };')(v => Array.isArray(v) ? v : [], v => v == null ? '' : String(v).trim());
  const ix = env.vpIndex([{ id: 'L1' }, { id: 'L2', projectId: 'J1' }, { id: 'L3', projectId: 'J2' }]);
  assert.deepStrictEqual(env.vpLeadIds({ id: 'J1', fromLeadId: 'L1' }, ix), ['L1', 'L2']); assert.deepStrictEqual(env.vpLeadIds({ id: 'J3' }, ix), []);
  assert.ok(/leadIds: vlid/.test(html) && /vIds\[String\(r\.jobId\)\] === 1/.test(html), 'the job lists its lead\'s photos');
  assert.ok(/data-staffonly/.test(html) && /staffOnly: !!\(box\.querySelector\('\[data-staffonly\]'\)/.test(html), '🔒 Staff only on the visit note');
  const ph = fs.readFileSync(W.ROOT + '/portal.html', 'utf8'); assert.ok(/function visitCard\(\)/.test(ph) && /var vcd = visitCard\(\)/.test(ph), 'the portal page draws the card');
});

/* ── 2–6. the portal as the customer ── */
console.log('PORTAL');
seedVisit();
let PH = [];
await t('2 photos on first open (no staff action): the lead\'s GrayCo Photos, the lead\'s CompanyCam project and the job\'s second project', async () => {
  const r = await call('portal', { action: 'photos' }, L()); assert.ok(r.data.ok, JSON.stringify(r.data).slice(0, 200));
  PH = r.data.photos; const ids = PH.map(x => x.id);
  ['ph_visit_0', 'ph_visit_1', 'cc_888001', 'cc_888002', 'cc_555001'].forEach(id => assert.ok(ids.includes(id), id + ' shown'));
  ['ph_sample_0', 'cc_770000'].forEach(id => assert.ok(ids.includes(id), id + ' (the job\'s own, as before)'));
  assert.ok(PH.every(x => /^https:\/\//.test(x.f) && /^https:\/\//.test(x.t)), 'https links only');
  assert.ok(PH.filter(x => /^ph_visit/.test(x.id)).every(x => /\/storage\/v1\/object\/sign\/crm-files\//.test(x.f) && /token=/.test(x.f)), 'GrayCo pictures: short-lived signed links (the bucket stays private)');
});
await t('3 never: 🔒 hidden, a staff-only label, internal, a CompanyCam "Internal" tag, a sub\'s photo, another job\'s / customer\'s photos', async () => {
  const ids = PH.map(x => x.id);
  ['ph_visit_hidden', 'ph_visit_staff', 'ph_visit_internal', 'cc_888003', 'ph_visit_sub', 'ph_other_job', 'ph_other_lead', 'cc_999001', 'ph_sample_10'].forEach(id => assert.ok(!ids.includes(id), id + ' never'));
  const o = (await call('portal', { action: 'photos' }, { 'x-portal-token': S.otherLink })).data.photos.map(x => x.id);
  assert.ok(o.includes('cc_999001') && o.includes('ph_other_job') && o.includes('ph_other_lead'), 'the other customer sees their own');
  assert.ok(!o.some(id => /^ph_visit|^cc_888|^cc_555|^ph_sample/.test(id)), 'and none of this customer\'s');
});
let VIEW = null;
await t('4 the visit card: the Estimate visit on the lead, who came (first name + role, staff only), what we found, the scope lines', async () => {
  const r = await call('portal', { action: 'view' }, L()); assert.ok(r.data.ok); VIEW = r.data;
  const X = VIEW.visit; assert.ok(X, 'view.visit');
  assert.strictEqual(X.first.date, '2026-10-03'); assert.strictEqual(X.first.kind, 'Estimate visit');
  assert.deepStrictEqual(X.first.who, [{ name: 'Dana', role: 'Project Manager' }, { name: 'Carl', role: 'Field team' }]);
  assert.deepStrictEqual(X.visits.map(v => v.date + ' ' + v.kind), ['2026-10-03 Estimate visit'], 'never a private row, a sub\'s visit, a meeting, a future visit, another job\'s');
  assert.strictEqual(X.notes.length, 1, 'the staff-only note is not sent'); const n = X.notes[0];
  assert.ok(/Hail hits on the front slope; two cracked shingles by the chimney/.test(n.found), n.found);
  assert.deepStrictEqual(n.scope.map(x => x.work + '|' + x.qty + '|' + x.unit), ['Replace cracked shingles|2|ea', 'Our trade partner to reframe the soffit|1|ls']);
  assert.deepStrictEqual(n.by, { name: 'Dana', role: 'Project Manager' });
});
await t('4 the visit card carries nothing internal: no raw note, AI summary, access, materials, request, price, phone, sub, e-mail, other customer', async () => {
  assert.deepStrictEqual(leaks(VIEW.visit), []);
  assert.deepStrictEqual(leaks(PH), []);
  const keys = JSON.stringify(VIEW.visit); ['"text"', '"summary"', '"access"', '"materials"', '"measurements"', '"customerRequests"', '"email"', '"phone"'].forEach(k => assert.ok(!keys.includes(k), k));
});
await t('5 the reports: the lead\'s inspection report and the job\'s moisture map show at once (no approval); never internal / staff-only / supplier / rejected / another job\'s', async () => {
  const names = VIEW.docs.map(d => d.title + ' ' + (d.file || ''));
  assert.ok(names.some(n => /Roof inspection report — Oct 3/.test(n)), 'the lead\'s report: ' + names.join(' ; '));
  assert.ok(names.some(n => /Moisture map — kitchen/.test(n)), 'the job\'s moisture map');
  ['internal notes', 'Damage report', 'Supplier invoice', 'Drying log', 'Other'].forEach(w => assert.ok(!names.some(n => n.includes(w)), w + ' never'));
  const gate = W.get('gc_portal_gate') || []; assert.ok(!gate.some(x => /DV_LEADINSP|DV_MOIST/.test(x.id)), 'nothing waits on ✅ Approvals for them');
  const ap = W.get('gc_approvals') || []; assert.ok(!JSON.stringify(ap).includes('DV_'), 'no approval item');
});
await t('6 nothing is e-mailed or texted: opening, photos, and the "new in your portal" run never announce the visit (reports skipped)', async () => {
  noSend();
  const items = C.noticeItems ? C.noticeItems(await C.crmData(true), W.get('projects').find(p => p.id === S.pid)) : null;
  if (items) assert.ok(!items.some(x => /DV_/.test(x.key)), 'the notice list skips the visit\'s reports');
  W.RESEND.length = 0;
  try { await C.notifyDocs(S.pid, null, { force: true }); } catch (e) {}
  const notice = (W.TABLES.gc_portal_notice || []).filter(x => /DV_/.test(x.doc_key)); assert.deepStrictEqual(notice, [], 'no notice rows for the visit\'s reports');
  assert.ok(!W.RESEND.some(m => /inspection report|moisture|first visit|photo/i.test(JSON.stringify(m))), 'no e-mail names the visit');
});
await t('6 later: a photo added to the lead, a new visit note and a 🔒 on one photo show on the next open — still no e-mail', async () => {
  W.RESEND.length = 0; W.CALLS.length = 0;
  const recs = W.get('gc_photos'); const p0 = recs.find(r => r.id === 'ph_visit_1'); p0.shared = false; p0.shareSet = true;
  recs.push({ id: 'ph_visit_late', jobId: V.lead, ref: W.storeFile(Buffer.from('late-photo'), 'jpg', 'image/jpeg'), tag: 'Before', by: S.pm.name, at: '2026-10-05T15:00:00.000Z', source: 'grayco', hash: W.sha('late') });
  W.put('gc_photos', recs);
  const P = W.get('projects'), job = P.find(p => p.id === S.pid); job.visitNotes = [{ id: 'VN3', at: '2026-10-05T16:00:00.000Z', by: S.pm.name, damage: 'Second look: soft decking by the vent.', scope: [] }]; W.put('projects', P);
  W.resetCaches();
  const ids = (await call('portal', { action: 'photos' }, L())).data.photos.map(x => x.id);
  assert.ok(ids.includes('ph_visit_late') && !ids.includes('ph_visit_1'), 'the new photo shows; the one a PM hid is gone');
  const X = (await call('portal', { action: 'view' }, L())).data.visit;
  assert.ok(X.notes.some(n => /soft decking/.test(n.found)) && X.visits.some(v => v.date === '2026-10-05'), JSON.stringify(X).slice(0, 300));
  noSend();
});
await t('6 a job with no lead and no visit: no visit card (nothing made up)', async () => {
  const r = await call('portal', { action: 'view' }, { 'x-portal-token': S.otherLink });
  assert.ok(r.data.ok); assert.ok(!r.data.visit || r.data.visit.visits.every(v => v.date === '2026-10-02'), 'the other job: only its own Estimate visit');
  assert.ok(!JSON.stringify(r.data.visit || {}).includes('Hail'), 'never this customer\'s findings');
});

console.log(failed ? 'FAILED ' + passed + '/' + (passed + failed) : 'PASSED ' + passed + '/' + passed);
process.exit(failed ? 1 : 0);
