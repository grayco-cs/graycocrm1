/* patch AUTOAPPROVE — server tests: node tools/tests/test_AUTOAPPROVE_fn.mjs [build-dir]
   Made-up people, jobs and customers; a mocked clock and a mocked cloud; nothing leaves the machine (Resend is only counted).
   Owner 12/2: "Feb 1 let's start doing automatically after 24 hours with no approval by admin or office".
   · before Feb 1 nothing is sent; after: an item 25 h old on a weekday is sent and logged ("Auto-approved after 24 h (no answer)")
   · patch GOLIVE2 (owner 12/4): only items made on / after Feb 1 go by themselves; the thank-you + review request never does
   · due on a Saturday → Monday 8:00 AM Central; due after 6 PM → the next weekday 8:00 AM
   · a price change, a paid-ads draft and an item on ⏸ Hold are never sent; data-entry mode holds everything
   · the reminder ~4 h before: once per batch ("3 items go out automatically at 2:00 PM unless you stop them"), never twice
   · the scheduled function (approval-escalate.js) runs it; Hold / settings are gated by role */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const KV = {}, SENT = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x]).map(x => KV[x]));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
const set = (k, v) => { KV[k] = { key: k, value: v, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; };
const get = k => { const v = KV[k] && KV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };

const esc8 = require(FN + '/approval-escalate.js');   /* installs the data-entry guard first, like production */
const portal = require(FN + '/portal.js'), C = portal._core;
const AA = require(FN + '/_lib/autoappr.js');
const PZ = require(FN + '/_lib/pause.js'); require(FN + '/_lib/newcust.js')._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */

const DOM = '@grayco-cs.com';
const USERS = [{ id: 'u1', name: 'Demo Owner', email: 'owner.demo' + DOM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office.demo' + DOM, role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm.demo' + DOM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: 'est.demo' + DOM, role: 'Estimator', active: true }];
const ADM = { email: 'owner.demo' + DOM, role: 'admin', name: 'Demo Owner' }, OFF = { email: 'office.demo' + DOM, role: 'office', name: 'Office Demo' }, EST = { email: 'est.demo' + DOM, role: 'staff', name: 'Demo Estimator' };
const CT = (y, mo, d, h, mi) => AA.atCentral(y, mo, d, h, mi || 0);
const iso = ms => new Date(ms).toISOString();
function seed(){
  for (const k of Object.keys(KV)) delete KV[k]; SENT.length = 0;
  set('users', USERS);
  set('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active' }]);
  set('gc_automation_pause', { on: false }); PZ.reset();
  set('gc_approval_queue', '[]');
}
const list = () => get('gc_approval_queue') || [];
const item = id => list().find(x => x.id === id);
async function q(id, made, o){
  /* patch GOLIVE2: a plain customer e-mail (the thank-you is never auto-sent now — checked on its own in 1c)
     STALE (patch APPRINBOX, owner decision 12/13): customer items never go by themselves except apprrisk AUTO_OK_CUSTOMER
     (lead_good_text) — the timing rules are checked on that kind; a customer 'document' is checked to wait (2f). */
  await C.queueApproval(Object.assign({ id, kind: 'lead_good_text', pid: 'P1', jobName: 'Sample Reroof', pm: { name: 'Demo PM', email: 'pm.demo' + DOM }, to: 'pat@sample-customer.test', subject: 'Your papers', html: '<p>Here they are.</p>' }, o || {}));
  const l = list(); const x = l.find(y => y.id === id); x.createdAt = iso(made); x.updatedAt = iso(made); set('gc_approval_queue', JSON.stringify(l));
}
const run = (ms) => C.autoApproveDue({ now: ms });

/* 1. before Feb 1 */
seed();
await q('A0', CT(2027, 1, 28, 9));
let r = await run(CT(2027, 1, 31, 12));
ok('1. before Feb 1 (Sun Jan 31 noon): nothing is auto-sent, it says "not yet"', r.ok && r.notYet && r.sent === 0 && SENT.length === 0 && item('A0').status === 'waiting', r);
r = await run(CT(2027, 2, 1, 9));
ok('1b. a backlog item (made Jan 28) is not sent on Mon Feb 1 and has no due time (patch GOLIVE2: only items made on / after Feb 1)', r.sent === 0 && item('A0').status === 'waiting' && AA.dueAt(item('A0'), AA.cfgOf(null)) === 0, { r, due: AA.dueAt(item('A0'), AA.cfgOf(null)) });
r = await run(CT(2027, 2, 2, 8, 5)); await run(CT(2027, 2, 15, 10));
ok('1c. …nor Tue Feb 2 8 AM, nor two weeks later — it waits for a person', item('A0').status === 'waiting' && !item('A0').autoApproved && SENT.length === 0, { r, a0: item('A0').status });
await q('TY', CT(2027, 2, 2, 10), { kind: 'thank_you', subject: 'Thank you', html: '<p>Thanks!</p>' });
r = await run(CT(2027, 2, 15, 11));
ok('1d. a thank-you + review request made Feb 2 is never sent by itself', item('TY').status === 'waiting' && !item('TY').autoApproved && SENT.length === 0 && AA.excluded(item('TY'), AA.cfgOf(null)) === 'review', { r, ty: item('TY').status });

/* 2. 25 h old on a weekday */
seed();
await q('A1', CT(2027, 2, 2, 10));   /* Tue 10:00 AM Central */
r = await run(CT(2027, 2, 3, 9, 30));
ok('2a. 23.5 h old: not yet', r.sent === 0 && item('A1').status === 'waiting', r);
r = await run(CT(2027, 2, 3, 11));   /* Wed 11:00 — 25 h */
const a1 = item('A1'), ap = (a1.approvals || []).slice(-1)[0] || {};
ok('2b. 25 h old on a Wednesday: sent, exactly as if approved (1 e-mail to the customer)', r.sent === 1 && a1.status === 'sent' && SENT.length === 1 && SENT[0].to.indexOf('pat@sample-customer.test') >= 0, { r, a1 });
ok('2c. recorded on the item: "Auto-approved after 24 h (no answer)" with the time, role auto', ap.by === 'Auto-approved after 24 h (no answer)' && ap.role === 'auto' && ap.at === iso(CT(2027, 2, 3, 11)) && a1.autoApproved && a1.autoApproved.at === ap.at && a1.sentBy === ap.by, { ap, auto: a1.autoApproved });
ok('2d. and in its log', (a1.log || []).some(l => /^Auto-approved after 24 h \(no answer\) — Wed 11:00 AM$/.test(l.what) && l.at === ap.at), a1.log);
r = await run(CT(2027, 2, 3, 11, 15));
ok('2e. the next run does not send it again', r.sent === 0 && SENT.length === 1, r);
await q('D1', CT(2027, 2, 2, 10), { kind: 'document' });
r = await run(CT(2027, 2, 5, 11));
ok('2f. a customer document (not on the AUTO_OK_CUSTOMER list) is never sent by itself (patch APPRINBOX)', r.sent === 0 && item('D1').status === 'waiting' && SENT.length === 1, { r, d1: item('D1').status });

/* 3. due on Saturday → Monday 8:00 */
seed();
await q('S1', CT(2027, 2, 5, 10));   /* Fri 10 AM → Sat 10 AM → Mon 8 AM */
ok('3a. its due time is Mon Feb 8 8:00 AM Central', AA.dueAt(item('S1'), AA.cfgOf(null)) === CT(2027, 2, 8, 8) && AA.whenL(CT(2027, 2, 8, 8), CT(2027, 2, 5, 12)) === 'Mon 8:00 AM');
for (const t of [CT(2027, 2, 6, 10, 15), CT(2027, 2, 7, 15), CT(2027, 2, 8, 7, 45)]) await run(t);
ok('3b. not on Saturday, not on Sunday, not at 7:45 Monday', item('S1').status === 'waiting' && SENT.length === 0, item('S1'));
r = await run(CT(2027, 2, 8, 8, 5));
ok('3c. Monday 8:05 AM: sent', r.sent === 1 && item('S1').status === 'sent' && SENT.length === 1, r);

/* 4. after hours */
seed();
await q('H1', CT(2027, 2, 2, 19, 30));   /* Tue 7:30 PM → Wed 7:30 PM → Thu 8 AM */
await run(CT(2027, 2, 3, 19, 45)); await run(CT(2027, 2, 4, 6));
ok('4a. due after 6 PM: not sent Wednesday evening or Thursday 6 AM', item('H1').status === 'waiting' && SENT.length === 0);
r = await run(CT(2027, 2, 4, 8, 10));
ok('4b. sent Thursday 8:10 AM (the next weekday 8:00)', r.sent === 1 && item('H1').status === 'sent', r);
await q('H2', CT(2027, 2, 9, 6));   /* Tue 6 AM → Wed 6 AM → Wed 8 AM */
ok('4c. due before 8 AM on a weekday → 8:00 that day', AA.dueAt(item('H2'), AA.cfgOf(null)) === CT(2027, 2, 10, 8));

/* 5. never: price change, paid ads, Hold, payments, security, legal, rejected */
seed();
await q('X1', CT(2027, 2, 2, 9), { kind: 'price_change', title: '💲 Price change — shingles' });
await q('X2', CT(2027, 2, 2, 9), { kind: 'mkt_addraft', title: 'Paid ads draft', flags: ['ad-spend'] });
await q('X3', CT(2027, 2, 2, 9));
await q('X4', CT(2027, 2, 2, 9), { kind: 'refund', title: 'Refund' });
await q('X5', CT(2027, 2, 2, 9), { kind: 'portal_post', flags: ['legal'] });
await q('X6', CT(2027, 2, 2, 9), { kind: 'portal_post', meta: { security: true } });
await q('X7', CT(2027, 2, 2, 9));
let h = await C.approvalAction({ op: 'hold', id: 'X3' }, EST);
ok('5a. Hold is gated by role: an estimator (not admin / office / the PM) → 403', h.status === 403 && !item('X3').onHold, h);
h = await C.approvalAction({ op: 'hold', id: 'X3' }, OFF);
ok('5b. the office holds X3: on hold, logged', h.status === 200 && item('X3').onHold && item('X3').onHold.role === 'office' && (item('X3').log || []).some(l => /On hold/.test(l.what)), h);
await C.approvalAction({ op: 'reject', id: 'X7', reason: 'no' }, ADM);
r = await run(CT(2027, 2, 8, 12));
ok('5c. a week later: price change, paid ads, Hold, refund, legal, security and rejected are never auto-sent', r.sent === 0 && SENT.length === 0 && ['X1', 'X2', 'X3', 'X4', 'X5', 'X6'].every(id => item(id).status === 'waiting' && !item(id).autoApproved) && item('X7').status === 'rejected', { r, st: list().map(x => x.id + ':' + x.status) });
ok('5d. each says why it needs a person', ['price', 'ads', 'hold', 'payments', 'legal', 'security'].every((k, i) => AA.excluded(item(['X1', 'X2', 'X3', 'X4', 'X5', 'X6'][i]), AA.cfgOf(null)) === k));
h = await C.approvalAction({ op: 'unhold', id: 'X3' }, ADM);
r = await run(CT(2027, 2, 8, 12, 15));
ok('5e. hold released by an admin → it may go again (sent at the next run)', h.status === 200 && !item('X3').onHold && r.sent === 1 && item('X3').status === 'sent', { h: h.out && h.out.ok, r });

/* 6. data-entry mode */
seed();
await q('D1', CT(2027, 2, 2, 9));
set('gc_automation_pause', { on: true }); PZ.reset();
r = await run(CT(2027, 2, 3, 12));
ok('6a. data-entry mode on: nothing auto-approved, nothing sent', r.paused && item('D1').status === 'waiting' && !item('D1').autoApproved && SENT.length === 0, r);
set('gc_automation_pause', { on: false }); PZ.reset();
r = await run(CT(2027, 2, 3, 12, 15));
ok('6b. data-entry mode off: it goes', r.sent === 1 && item('D1').status === 'sent', r);

/* 7. the reminder, once per batch */
seed();
for (const id of ['B1', 'B2', 'B3']) await q(id, CT(2027, 2, 9, 14));   /* due Wed Feb 10, 2:00 PM */
r = await run(CT(2027, 2, 10, 9, 30));
ok('7a. 4.5 h before: no reminder yet', !(r.remind && r.remind.reminded));
r = await run(CT(2027, 2, 10, 10, 5));
const notes = (get('gc_appr_notices') || []).filter(n => /^autoap_/.test(n.id));
ok('7b. ~4 h before: ONE reminder for the batch — "3 items go out automatically at 2:00 PM unless you stop them" (admins + office)', r.remind && r.remind.batches === 1 && r.remind.texts[0] === '3 items go out automatically at 2:00 PM unless you stop them' && notes.length === 2 && notes.some(n => n.to === 'admins') && notes.some(n => n.to === 'office'), { r, notes });
await run(CT(2027, 2, 10, 10, 20)); await run(CT(2027, 2, 10, 13, 30));
ok('7c. the later runs do not remind again', (get('gc_appr_notices') || []).filter(n => /^autoap_/.test(n.id)).length === 2 && SENT.length === 0);
r = await run(CT(2027, 2, 10, 14, 5));
ok('7d. 2:05 PM: all three go', r.sent === 3 && SENT.length === 3, r);

/* 8. settings: role-gated; hours and exclusions change the rule */
seed();
r = await C.approvalAction({ op: 'auto_cfg_set', cfg: { hours: 48 } }, OFF);
ok('8a. only an admin may change the settings (office → 403)', r.status === 403, r);
r = await C.approvalAction({ op: 'auto_cfg' }, OFF);
ok('8b. anyone on staff reads them: defaults Feb 1 2027, 24 h, every exclusion on', r.status === 200 && r.out.cfg.start === '2027-02-01' && r.out.cfg.hours === 24 && Object.values(r.out.cfg.exclude).every(Boolean), r.out);
r = await C.approvalAction({ op: 'auto_cfg_set', cfg: { hours: 48, start: '2027-03-01' } }, ADM);
ok('8c. an admin sets 48 h / Mar 1', r.status === 200 && r.out.cfg.hours === 48 && r.out.cfg.start === '2027-03-01' && get(AA.KEY).hours === 48, r.out);
await q('C1', CT(2027, 3, 2, 9));
await run(CT(2027, 3, 3, 10));
ok('8d. 25 h is not enough with 48 h', item('C1').status === 'waiting');
await run(CT(2027, 3, 4, 9, 5));
ok('8e. 48 h: sent, the note says 48 h', item('C1').status === 'sent' && /after 48 h/.test(item('C1').approvals.slice(-1)[0].by));
r = await C.approvalAction({ op: 'auto_cfg_set', cfg: { start: 'soon' } }, ADM);
ok('8f. a bad start date is refused', r.status === 400, r);

/* 9. the scheduled function runs it */
seed();
await q('F1', Date.now() - 30 * 3600e3);
const ev = await esc8.handler({ body: JSON.stringify({ next_run: 'x' }) });
const body = JSON.parse(ev.body || '{}');
ok('9. approval-escalate.js (the existing 15-minute sweep) reports autoApprove', body.autoApprove && body.autoApprove.ok === true, body.autoApprove);

const n = R.filter(Boolean).length; console.log('AUTOAPPROVE_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
